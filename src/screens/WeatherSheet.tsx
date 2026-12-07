import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Img, Sheet, Ava, useName } from '../ui'
import type { Who } from '../data'
import { WX_ICON, WX_LIST, WX_NAME, searchCity, tempText, type CityHit, type Wx, type WxNow } from '../weather'

// Поиск своего города: пишешь название — под полем до пяти вариантов с областью и страной
function CityPick({ onPick, onCancel }: { onPick: (c: CityHit) => void; onCancel?: () => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<CityHit[] | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => {
    const t = q.trim()
    if (t.length < 2) { setHits(null); return }
    let alive = true
    const id = setTimeout(() => {
      searchCity(t).then(h => { if (alive) { setHits(h); setErr(false) } }).catch(() => { if (alive) setErr(true) })
    }, 350)
    return () => { alive = false; clearTimeout(id) }
  }, [q])
  return (
    <div className="col" style={{ gap: 8 }}>
      <input className="input" placeholder="Твой город" value={q} onChange={e => setQ(e.target.value)} autoFocus={!!onCancel} />
      {err && <span className="small muted b">Поиск сейчас не отвечает, попробуй чуть позже</span>}
      {hits && !hits.length && !err && <span className="small muted b">Ничего не нашлось</span>}
      {hits?.map(h => (
        <button key={`${h.lat},${h.lon}`} className="wx-hit" onClick={() => onPick(h)}>
          <b>{h.name}</b><span>{h.region}</span>
        </button>
      ))}
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="small muted b">Город будет виден вам обоим</span>
        {onCancel && <button className="linkish" onClick={onCancel}>Отмена</button>}
      </div>
    </div>
  )
}

export function WeatherSheet({ open, onClose, mine, his, manual, onManual }: {
  open: boolean; onClose: () => void
  mine: WxNow | null; his: WxNow | null
  manual: Wx | null; onManual: (w: Wx | null) => void
}) {
  const s = useStore()
  const name = useName()
  const [edit, setEdit] = useState(false)
  const me = s.profile.me
  const src: Who = me.wsrc === 'him' && s.profile.him.city ? 'him' : 'me'
  const pick = (h: CityHit) => {
    s.setProfile(p => ({ ...p, me: { ...p.me, city: { name: h.name, lat: h.lat, lon: h.lon } } }))
    setEdit(false)
  }
  const close = () => { setEdit(false); onClose() }

  return (
    <Sheet open={open} onClose={close} title="Погода за окном" icon="common/weather">
      <div className="col" style={{ gap: 8 }}>
        {(['me', 'him'] as Who[]).map(w => {
          const c = s.profile[w].city
          const now = w === 'me' ? mine : his
          return (
            <button key={w} className={'wx-row' + (c && src === w && !manual ? ' on' : '')} disabled={!c}
              onClick={() => { s.setProfile(p => ({ ...p, me: { ...p.me, wsrc: w === 'him' ? 'him' : undefined } })); onManual(null) }}>
              <Ava who={w} size={36} />
              <span className="grow col" style={{ gap: 1 }}>
                <b>{name(w)}</b>
                <span className="small muted b">{c ? c.name : 'город пока не указан'}</span>
              </span>
              {c && now && <span className="wx-now"><Img src={WX_ICON[now.kind]} />{tempText(now.temp)}</span>}
            </button>
          )
        })}
      </div>

      {edit || !me.city
        ? <CityPick onPick={pick} onCancel={me.city ? () => setEdit(false) : undefined} />
        : <button className="linkish" style={{ alignSelf: 'flex-start' }} onClick={() => setEdit(true)}>Сменить свой город</button>}

      <div className="wx-pick">
        <button className={manual ? '' : 'on'} onClick={() => onManual(null)}>
          <Img src="common/weather" />Как на улице
        </button>
        {WX_LIST.map(w => (
          <button key={w} className={manual === w ? 'on' : ''} onClick={() => onManual(w)}>
            <Img src={WX_ICON[w]} />{WX_NAME[w][0].toUpperCase() + WX_NAME[w].slice(1)}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
