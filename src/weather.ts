import { useEffect, useState } from 'react'

// Погода за окном комнаты. Данные — Open-Meteo: бесплатно, без ключа, прямо из браузера.
// Город каждый выбирает себе сам (поиск по названию), координаты округлены до города.

export type Wx = 'clear' | 'cloudy' | 'rain' | 'snow'
export interface City { name: string; lat: number; lon: number }
export interface WxNow { kind: Wx; heavy: boolean; temp: number; at: number }
export interface CityHit extends City { region: string }

export const WX_LIST: Wx[] = ['clear', 'cloudy', 'rain', 'snow']
export const WX_ICON: Record<Wx, string> = { clear: 'common/sun', cloudy: 'common/overcast', rain: 'common/raincloud', snow: 'common/snow' }
export const WX_NAME: Record<Wx, string> = { clear: 'ясно', cloudy: 'пасмурно', rain: 'дождь', snow: 'снег' }

// Коды погоды WMO → что показать в окне. 0–2 — ясно и переменная облачность (как нынешняя комната).
const HEAVY = new Set([63, 65, 67, 73, 75, 81, 82, 86, 95, 96, 99])
export function kindOf(code: number): { kind: Wx; heavy: boolean } {
  const heavy = HEAVY.has(code)
  if (code <= 2) return { kind: 'clear', heavy }
  if (code === 3 || code === 45 || code === 48) return { kind: 'cloudy', heavy }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { kind: 'snow', heavy }
  return { kind: 'rain', heavy }
}

export const tempText = (t: number) => {
  const r = Math.round(t) || 0 // без «−0°»
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}°`
}

const round = (x: number) => Math.round(x * 100) / 100

export async function searchCity(q: string): Promise<CityHit[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?count=5&language=ru&format=json&name=${encodeURIComponent(q)}`
  const r = await fetch(url)
  if (!r.ok) throw new Error('geo ' + r.status)
  const j = await r.json() as { results?: { name: string; latitude: number; longitude: number; country?: string; admin1?: string }[] }
  return (j.results ?? []).map(x => ({
    name: x.name, lat: round(x.latitude), lon: round(x.longitude),
    region: [x.admin1 !== x.name ? x.admin1 : '', x.country].filter(Boolean).join(', '),
  }))
}

const FRESH = 30 * 60_000
const keyOf = (c: City) => `wx.${c.lat},${c.lon}`
function cached(c: City | null | undefined): WxNow | null {
  if (!c) return null
  try { return JSON.parse(localStorage.getItem(keyOf(c)) || 'null') } catch { return null }
}

async function load(c: City): Promise<WxNow> {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code`)
  if (!r.ok) throw new Error('wx ' + r.status)
  const j = await r.json() as { current: { temperature_2m: number; weather_code: number } }
  const w: WxNow = { ...kindOf(j.current.weather_code), temp: j.current.temperature_2m, at: Date.now() }
  localStorage.setItem(keyOf(c), JSON.stringify(w))
  return w
}

// Погода в городе: сразу из кеша, обновляется раз в 30 минут и при возвращении в приложение.
// Нет сети — остаётся последняя известная; совсем нет данных — null (комната как обычно).
export function useWeather(city: City | null | undefined): WxNow | null {
  const [w, setW] = useState<WxNow | null>(() => cached(city))
  const key = city ? keyOf(city) : ''
  useEffect(() => {
    if (!city) { setW(null); return }
    let alive = true
    setW(cached(city))
    const check = () => {
      const c = cached(city)
      if (c && Date.now() - c.at < FRESH) return
      load(city).then(x => { if (alive) setW(x) }).catch(() => {})
    }
    check()
    const onVis = () => { if (document.visibilityState === 'visible') check() }
    const id = setInterval(check, 5 * 60_000)
    document.addEventListener('visibilitychange', onVis)
    return () => { alive = false; clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return w
}
