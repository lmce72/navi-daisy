export type WeatherIconKind = 'sun' | 'partly-cloudy' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm'

export interface WeatherForecastDay {
  date: string
  minC: number
  maxC: number
  icon: WeatherIconKind
  labelZh: string
  labelEn: string
}

export interface WeatherSnapshot {
  city: string
  tempC: number
  feelsLikeC: number
  humidity: number
  windKmh: number
  code: number
  icon: WeatherIconKind
  labelZh: string
  labelEn: string
  daily: WeatherForecastDay[]
  fetchedAt: number
}

const WEATHER_CACHE_KEY = 'navi_daisy_weather_cache_v1'
const CACHE_TTL_MS = 20 * 60 * 1000 // 20 minutes

export function describeWmoCode(code: number): { icon: WeatherIconKind; zh: string; en: string } {
  if (code === 0) return { icon: 'sun', zh: '晴朗', en: 'Clear' }
  if (code === 1 || code === 2) return { icon: 'partly-cloudy', zh: '多云', en: 'Partly Cloudy' }
  if (code === 3) return { icon: 'cloud', zh: '阴天', en: 'Overcast' }
  if (code === 45 || code === 48) return { icon: 'fog', zh: '雾霾', en: 'Foggy' }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { icon: 'rain', zh: code >= 63 ? '中大雨' : '小雨', en: 'Rain' }
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { icon: 'snow', zh: '降雪', en: 'Snow' }
  }
  if (code >= 95) return { icon: 'storm', zh: '雷暴', en: 'Thunderstorm' }
  return { icon: 'partly-cloudy', zh: '多云', en: 'Cloudy' }
}

export function formatTemp(tempC: number, unit: 'c' | 'f'): string {
  if (unit === 'f') {
    return `${Math.round(tempC * 1.8 + 32)}°F`
  }
  return `${Math.round(tempC)}°C`
}

function loadWeatherCache(cacheKey: string): WeatherSnapshot | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY)
    if (!raw) return null
    const map = JSON.parse(raw) as Record<string, WeatherSnapshot>
    const hit = map[cacheKey]
    if (!hit) return null
    if (Date.now() - hit.fetchedAt > CACHE_TTL_MS) return null
    return hit
  } catch {
    return null
  }
}

function saveWeatherCache(cacheKey: string, snap: WeatherSnapshot) {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, WeatherSnapshot>) : {}
    map[cacheKey] = snap
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(map))
  } catch {
    // ignore storage errors
  }
}

export async function fetchWeatherForCity(
  cityQuery: string,
  forceRefresh = false,
): Promise<WeatherSnapshot | null> {
  const cleanCity = cityQuery.trim()
  const cacheKey = cleanCity.toLowerCase() || '__auto__'
  if (!forceRefresh) {
    const cached = loadWeatherCache(cacheKey)
    if (cached) return cached
  }

  try {
    let lat = 31.2304
    let lon = 121.4737
    let resolvedCity = cleanCity || 'Shanghai'

    if (cleanCity) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=zh&format=json`
      const geoRes = await fetch(geoUrl)
      if (geoRes.ok) {
        const geoData = (await geoRes.json()) as {
          results?: Array<{ name: string; latitude: number; longitude: number }>
        }
        const first = geoData.results?.[0]
        if (first) {
          lat = first.latitude
          lon = first.longitude
          resolvedCity = first.name
        }
      }
    } else if (typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3500 })
        })
        lat = pos.coords.latitude
        lon = pos.coords.longitude
        resolvedCity = '当前位置'
      } catch {
        resolvedCity = '上海'
      }
    }

    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3`
    const res = await fetch(forecastUrl)
    if (!res.ok) return null
    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number
        apparent_temperature?: number
        relative_humidity_2m?: number
        weather_code?: number
        wind_speed_10m?: number
      }
      daily?: {
        time?: string[]
        weather_code?: number[]
        temperature_2m_max?: number[]
        temperature_2m_min?: number[]
      }
    }
    const cur = data.current
    if (!cur || typeof cur.temperature_2m !== 'number') return null

    const wmo = describeWmoCode(cur.weather_code ?? 0)
    const daily: WeatherForecastDay[] = (data.daily?.time || []).slice(0, 3).map((d, idx) => {
      const dWmo = describeWmoCode(data.daily?.weather_code?.[idx] ?? 0)
      return {
        date: d,
        minC: Math.round(data.daily?.temperature_2m_min?.[idx] ?? cur.temperature_2m!),
        maxC: Math.round(data.daily?.temperature_2m_max?.[idx] ?? cur.temperature_2m!),
        icon: dWmo.icon,
        labelZh: dWmo.zh,
        labelEn: dWmo.en,
      }
    })

    const snap: WeatherSnapshot = {
      city: resolvedCity,
      tempC: cur.temperature_2m,
      feelsLikeC: cur.apparent_temperature ?? cur.temperature_2m,
      humidity: Math.round(cur.relative_humidity_2m ?? 50),
      windKmh: Math.round(cur.wind_speed_10m ?? 0),
      code: cur.weather_code ?? 0,
      icon: wmo.icon,
      labelZh: wmo.zh,
      labelEn: wmo.en,
      daily,
      fetchedAt: Date.now(),
    }
    saveWeatherCache(cacheKey, snap)
    return snap
  } catch {
    return null
  }
}
