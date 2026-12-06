/**
 * Pure-JS minimal ZIP appender (zero dependencies).
 * Appends a single uncompressed (STORE, method 0) UTF-8 file into an existing
 * standard ZIP archive so the browser can inject `sync-bootstrap.json` into
 * the pre-built `astroscope-navi-extension.zip` on the fly before downloading.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function dosDateTime(date = new Date()): { time: number; dosDate: number } {
  const sec = Math.floor(date.getSeconds() / 2)
  const min = date.getMinutes()
  const hour = date.getHours()
  const day = date.getDate()
  const month = date.getMonth() + 1
  const year = Math.max(1980, date.getFullYear()) - 1980
  return {
    time: (hour << 11) | (min << 5) | sec,
    dosDate: (year << 9) | (month << 5) | day,
  }
}

export function appendFileToZip(
  zipBuffer: ArrayBuffer,
  filename: string,
  contentBytes: Uint8Array,
): Blob {
  const src = new Uint8Array(zipBuffer)
  const view = new DataView(zipBuffer)

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the end
  let eocdOffset = -1
  const minOffset = Math.max(0, src.length - 65557)
  for (let i = src.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP archive: EOCD record not found')
  }

  const totalEntriesOnDisk = view.getUint16(eocdOffset + 8, true)
  const totalEntries = view.getUint16(eocdOffset + 10, true)
  const cdSize = view.getUint32(eocdOffset + 12, true)
  const cdOffset = view.getUint32(eocdOffset + 16, true)

  const nameBytes = new TextEncoder().encode(filename)
  const checksum = crc32(contentBytes)
  const { time, dosDate } = dosDateTime()
  const size = contentBytes.length

  // Build Local File Header (30 + nameBytes.length)
  const localHeader = new Uint8Array(30 + nameBytes.length)
  const lhView = new DataView(localHeader.buffer)
  lhView.setUint32(0, 0x04034b50, true) // Local file header signature
  lhView.setUint16(4, 20, true) // Version needed to extract (2.0)
  lhView.setUint16(6, 0x0800, true) // UTF-8 flag
  lhView.setUint16(8, 0, true) // Compression method: 0 (STORE)
  lhView.setUint16(10, time, true)
  lhView.setUint16(12, dosDate, true)
  lhView.setUint32(14, checksum, true)
  lhView.setUint32(18, size, true) // Compressed size
  lhView.setUint32(22, size, true) // Uncompressed size
  lhView.setUint16(26, nameBytes.length, true)
  lhView.setUint16(28, 0, true) // Extra field length
  localHeader.set(nameBytes, 30)

  // Build Central Directory File Header (46 + nameBytes.length)
  const cdHeader = new Uint8Array(46 + nameBytes.length)
  const cdView = new DataView(cdHeader.buffer)
  cdView.setUint32(0, 0x02014b50, true) // Central directory header signature
  cdView.setUint16(4, 20, true) // Version made by
  cdView.setUint16(6, 20, true) // Version needed
  cdView.setUint16(8, 0x0800, true) // UTF-8 flag
  cdView.setUint16(10, 0, true) // Compression method: 0 (STORE)
  cdView.setUint16(12, time, true)
  cdView.setUint16(14, dosDate, true)
  cdView.setUint32(16, checksum, true)
  cdView.setUint32(20, size, true)
  cdView.setUint32(24, size, true)
  cdView.setUint16(28, nameBytes.length, true)
  cdView.setUint16(30, 0, true) // Extra field length
  cdView.setUint16(32, 0, true) // File comment length
  cdView.setUint16(34, 0, true) // Disk number start
  cdView.setUint16(36, 0, true) // Internal file attributes
  cdView.setUint32(38, 0, true) // External file attributes
  cdView.setUint32(42, cdOffset, true) // Relative offset of new local header
  cdHeader.set(nameBytes, 46)

  // Copy existing EOCD and update counts, CD size, and CD offset
  const eocdLength = src.length - eocdOffset
  const newEocd = new Uint8Array(eocdLength)
  newEocd.set(src.subarray(eocdOffset))
  const eocdView = new DataView(newEocd.buffer)
  const addedLocalBytes = localHeader.length + contentBytes.length
  eocdView.setUint16(8, totalEntriesOnDisk + 1, true)
  eocdView.setUint16(10, totalEntries + 1, true)
  eocdView.setUint32(12, cdSize + cdHeader.length, true)
  eocdView.setUint32(16, cdOffset + addedLocalBytes, true)

  // Assemble: [original entries] + [new local header + data] + [original CD] + [new CD header] + [updated EOCD]
  const originalEntries = src.subarray(0, cdOffset)
  const originalCd = src.subarray(cdOffset, cdOffset + cdSize)

  return new Blob(
    [originalEntries, localHeader, contentBytes as unknown as BlobPart, originalCd, cdHeader, newEocd],
    { type: 'application/zip' },
  )
}
