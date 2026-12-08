export interface LunarDayInfo {
  lunarYearText: string // e.g. 丙午年 (马)
  lunarDateText: string // e.g. 十月廿九
  lunarDayShort: string // e.g. 廿九 or 十一月
  festival: string
  yi: string[]
  ji: string[]
  dayOfYear: number
  daysInYear: number
  yearProgressPercent: number
  weekOfYear: number
  daysToWeekend: number
  daysToNewYear: number
}

const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']
const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']
const ZODIACS = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪']

const LUNAR_DAYS = [
  '',
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
]

const LUNAR_MONTHS = [
  '',
  '正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月',
]

// Traditional 12 Jian-Chu (建除十二神) almanac duty cycle
const JIAN_CHU_DUTIES: Array<{ name: string; yi: string[]; ji: string[] }> = [
  { name: '建', yi: ['出行', '立约', '规划', '会友'], ji: ['动土', '开仓', '远航'] },
  { name: '除', yi: ['大扫除', '断舍离', '求医', '理发'], ji: ['嫁娶', '远行', '赴任'] },
  { name: '满', yi: ['祈福', '签约', '收纳', '聚会'], ji: ['动土', '安葬', '栽种'] },
  { name: '平', yi: ['修整', '整理笔记', '复盘', '涂饰'], ji: ['开市', '动土', '嫁娶'] },
  { name: '定', yi: ['定计划', '签约', '读书', '会客'], ji: ['诉讼', '远行', '争执'] },
  { name: '执', yi: ['执行任务', '立约', '整理', '创作'], ji: ['移徙', '出货', '开仓'] },
  { name: '破', yi: ['除旧', '重构代码', '清理缓存', '求医'], ji: ['签约', '开市', '嫁娶'] },
  { name: '危', yi: ['静心', '备份数据', '复核', '安床'], ji: ['登高', '冒险', '行船'] },
  { name: '成', yi: ['发布上线', '开市', '立约', '入学'], ji: ['诉讼', '争执'] },
  { name: '收', yi: ['归纳总结', '理财', '纳财', '归档'], ji: ['放债', '开市', '安葬'] },
  { name: '开', yi: ['启动新项目', '学习', '出行', '会友'], ji: ['安葬', '动土'] },
  { name: '闭', yi: ['休养', '冥想', '早睡', '整理'], ji: ['开市', '远行', '求医'] },
]

const SOLAR_FESTIVALS: Record<string, string> = {
  '1-1': '元旦',
  '2-14': '情人节',
  '3-8': '妇女节',
  '4-1': '愚人节',
  '5-1': '劳动节',
  '5-4': '青年节',
  '6-1': '儿童节',
  '9-10': '教师节',
  '10-1': '国庆节',
  '10-31': '万圣夜',
  '12-24': '平安夜',
  '12-25': '圣诞节',
}

const LUNAR_FESTIVALS: Record<string, string> = {
  '1-1': '春节',
  '1-15': '元宵节',
  '2-2': '龙抬头',
  '5-5': '端午节',
  '7-7': '七夕',
  '7-15': '中元节',
  '8-15': '中秋节',
  '9-9': '重阳节',
  '12-8': '腊八节',
  '12-23': '小年',
  '12-30': '除夕',
}

// Approximate solar terms (month-day)
const SOLAR_TERMS: Array<[number, number, string]> = [
  [1, 5, '小寒'], [1, 20, '大寒'], [2, 4, '立春'], [2, 19, '雨水'],
  [3, 5, '惊蛰'], [3, 20, '春分'], [4, 4, '清明'], [4, 20, '谷雨'],
  [5, 5, '立夏'], [5, 21, '小满'], [6, 5, '芒种'], [6, 21, '夏至'],
  [7, 7, '小暑'], [7, 22, '大暑'], [8, 7, '立秋'], [8, 23, '处暑'],
  [9, 7, '白露'], [9, 23, '秋分'], [10, 8, '寒露'], [10, 23, '霜降'],
  [11, 7, '立冬'], [11, 22, '小雪'], [12, 7, '大雪'], [12, 21, '冬至'],
]

function parseChineseCalendarParts(date: Date): {
  cycleYear: number
  monthNum: number
  isLeap: boolean
  dayNum: number
  relatedYear: number
} {
  try {
    const fmt = new Intl.DateTimeFormat('en-US-u-ca-chinese', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    })
    const parts = fmt.formatToParts(date)
    const relYearStr =
      parts.find((p) => (p.type as string) === 'relatedYear')?.value || String(date.getFullYear())
    const monthRaw = parts.find((p) => p.type === 'month')?.value || '1'
    const dayRaw = parts.find((p) => p.type === 'day')?.value || '1'

    const relatedYear = parseInt(relYearStr, 10) || date.getFullYear()
    const isLeap = /bis/i.test(monthRaw)
    const monthNum = Math.min(12, Math.max(1, parseInt(monthRaw.replace(/\D/g, ''), 10) || 1))
    const dayNum = Math.min(30, Math.max(1, parseInt(dayRaw.replace(/\D/g, ''), 10) || 1))
    return { cycleYear: relatedYear, monthNum, isLeap, dayNum, relatedYear }
  } catch {
    return {
      cycleYear: date.getFullYear(),
      monthNum: date.getMonth() + 1,
      isLeap: false,
      dayNum: date.getDate(),
      relatedYear: date.getFullYear(),
    }
  }
}

function getIsoWeekNumber(date: Date): number {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = tmp.getUTCDay() || 7
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1))
  return Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)
}

export function getLunarAlmanacInfo(date: Date): LunarDayInfo {
  const { relatedYear, monthNum, isLeap, dayNum } = parseChineseCalendarParts(date)
  const stem = HEAVENLY_STEMS[((relatedYear - 4) % 10 + 10) % 10]!
  const branch = EARTHLY_BRANCHES[((relatedYear - 4) % 12 + 12) % 12]!
  const zodiac = ZODIACS[((relatedYear - 4) % 12 + 12) % 12]!

  const monthText = `${isLeap ? '闰' : ''}${LUNAR_MONTHS[monthNum] || `${monthNum}月`}`
  const dayText = LUNAR_DAYS[dayNum] || `${dayNum}日`
  const lunarYearText = `${stem}${branch}年 (${zodiac})`
  const lunarDateText = `${monthText}${dayText}`

  const solarKey = `${date.getMonth() + 1}-${date.getDate()}`
  const lunarKey = `${monthNum}-${dayNum}`
  const termMatch = SOLAR_TERMS.find(([m, d]) => m === date.getMonth() + 1 && d === date.getDate())
  const festival =
    (!isLeap && LUNAR_FESTIVALS[lunarKey]) ||
    SOLAR_FESTIVALS[solarKey] ||
    termMatch?.[2] ||
    ''

  const lunarDayShort = festival || (dayNum === 1 ? monthText : dayText)

  // Deterministic traditional 12 Jian-Chu index based on Julian day number + lunar month
  const utcDay = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000)
  const dutyIdx = ((utcDay + monthNum * 3) % 12 + 12) % 12
  const duty = JIAN_CHU_DUTIES[dutyIdx]!

  const year = date.getFullYear()
  const isLeapSolar = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
  const daysInYear = isLeapSolar ? 366 : 365
  const startOfYear = new Date(year, 0, 1)
  const dayOfYear = Math.floor((new Date(year, date.getMonth(), date.getDate()).getTime() - startOfYear.getTime()) / 86400000) + 1
  const yearProgressPercent = Math.round((dayOfYear / daysInYear) * 1000) / 10
  const weekOfYear = getIsoWeekNumber(date)

  const dow = date.getDay()
  const daysToWeekend = dow === 0 || dow === 6 ? 0 : 6 - dow
  const daysToNewYear = Math.max(0, daysInYear - dayOfYear)

  return {
    lunarYearText,
    lunarDateText,
    lunarDayShort,
    festival,
    yi: duty.yi,
    ji: duty.ji,
    dayOfYear,
    daysInYear,
    yearProgressPercent,
    weekOfYear,
    daysToWeekend,
    daysToNewYear,
  }
}
