import { useEffect, useState, useSyncExternalStore } from 'react'
import { useStore, usePersist } from '../store'
import { getStatus, onLive, onStatus, sendLive } from '../sync'
import { Img, Ava, Coin, plural, useName, useG, usePartnerHere } from '../ui'
import { DAILY_COINS, type DailyDoc, type Who } from '../data'
import type { Photos } from '../photos'
import { TODAY_KEY, diffDays } from '../dates'
import { nextEvent } from '../days'
import { CH_KINDS, REWARD, type Challenge, type ChKind, type Thanks } from './TogetherSections'

// «Скоро»: день рождения, годовщина или круглая дата в ближайшую неделю. В остальные дни карточки нет.
export function SoonCard() {
  const s = useStore()
  const name = useName()
  const bdays = (['me', 'him'] as Who[]).map(w => ({ who: w, date: s.profile[w].bday, name: name(w) }))
  const nx = nextEvent(TODAY_KEY, s.settings.since, bdays, 7)
  if (!nx) return null
  const e = nx.ev[0]
  const when = nx.inDays === 0 ? 'Сегодня' : nx.inDays === 1 ? 'Завтра' : `Через ${nx.inDays} ${plural(nx.inDays, 'день', 'дня', 'дней')}`
  return (
    <button className={'card row soon-card' + (nx.inDays === 0 ? ' today' : '')} onClick={() => s.go('calendar')}>
      <Img src={e.icon} size={54} />
      <span className="grow">
        <small>{when}</small>
        <b>{e.name}</b>
        {nx.ev.length > 1 && <small>и {nx.ev.slice(1).map(x => x.name.toLowerCase()).join(', ')}</small>}
      </span>
    </button>
  )
}

// Идущий челлендж: прогресс обоих и отметка за сегодня прямо с главной
export function ChallengeCard() {
  const s = useStore()
  const g = useG()
  const name = useName()
  const [list, setList] = usePersist<Challenge[]>('challenges', [])
  const [kinds] = usePersist<ChKind[]>('ch_kinds', CH_KINDS)
  const live = list.filter(c => !c.claimed && diffDays(TODAY_KEY, c.start) < c.days)
  if (!live.length) return null
  const kindOf = (id: string) => kinds.find(k => k.id === id) ?? CH_KINDS.find(k => k.id === id)

  return (
    <>
      {live.slice(0, 2).map(c => {
        const nm = c.name ?? kindOf(c.kind)?.name ?? 'Челлендж'
        const ic = c.icon ?? kindOf(c.kind)?.icon ?? 'challenges/challenge'
        const day = Math.min(c.days, diffDays(TODAY_KEY, c.start) + 1)
        const meToday = c.me.includes(TODAY_KEY)
        const finished = c.me.length >= c.days && c.him.length >= c.days
        const toggle = () => setList(xs => xs.map(x => (x.id === c.id ? { ...x, me: meToday ? x.me.filter(k => k !== TODAY_KEY) : [...x.me, TODAY_KEY] } : x)))
        return (
          <div key={c.id} className="card ch-card">
            <button className="row ch-head" onClick={() => s.go('together', 'challenges')}>
              <Img src={ic} size={46} />
              <span className="grow">
                <b>{nm}</b>
                <small>день {day} из {c.days} · награда {REWARD(c.days)} {plural(REWARD(c.days), 'монета', 'монеты', 'монет')}</small>
              </span>
            </button>
            {(['me', 'him'] as Who[]).map(w => (
              <div key={w} className="ch-prog">
                <Ava who={w} size={22} />
                <i><b style={{ width: `${Math.min(100, (c[w].length / c.days) * 100)}%` }} /></i>
                <span>{c[w].length}/{c.days}{c[w].includes(TODAY_KEY) ? ' ✓' : ''}</span>
              </div>
            ))}
            {finished
              ? <button className="btn wide" onClick={() => s.go('together', 'challenges')}>Забрать {REWARD(c.days)} монет</button>
              : <button className={'btn wide ' + (meToday ? 'soft' : 'sage')} onClick={toggle}>{meToday ? 'Сегодня сделано ✓' : `Я сегодня ${g.m('сделал', 'сделала')}`}</button>}
            {!finished && !c.him.includes(TODAY_KEY) && meToday && <small className="ch-note">{name('him')} сегодня ещё не {g.p('отметился', 'отметилась')}</small>}
          </div>
        )
      })}
    </>
  )
}

/* «Вместе прямо сейчас»: когда оба в приложении, в комнате можно держаться за руки.
   Каждый зажимает сердечко; держитесь оба полторы секунды — получилось. */
export function HoldHands({ onJoined }: { onJoined: () => void }) {
  const here = usePartnerHere()
  const name = useName()
  const [mine, setMine] = useState(false)
  const [his, setHis] = useState(false)
  useEffect(() => onLive(p => { if (typeof p.hold === 'boolean') setHis(p.hold) }), [])
  useEffect(() => { if (!here) setHis(false) }, [here])
  useEffect(() => {
    if (!mine || !his) return
    const t = setTimeout(onJoined, 1500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, his])
  // Свернули приложение, держа палец, — отпускаем
  useEffect(() => {
    const off = () => { if (document.visibilityState === 'hidden') { setMine(false); sendLive({ hold: false }) } }
    document.addEventListener('visibilitychange', off)
    return () => document.removeEventListener('visibilitychange', off)
  }, [])
  // Подсказка — только первые секунды после того, как партнёр зашёл, и пока кто-то держит
  const [hint, setHint] = useState(false)
  useEffect(() => {
    if (!here) return
    setHint(true)
    const t = setTimeout(() => setHint(false), 6000)
    return () => clearTimeout(t)
  }, [here])
  if (!here) return null
  const press = (v: boolean) => { if (v === mine) return; setMine(v); sendLive({ hold: v }) }
  const both = mine && his
  const text = both ? 'Держитесь за руки' : his ? `${name('him')} держит тебя за руку` : mine ? `Ждём, когда ${name('him')} возьмёт` : hint ? `${name('him')} здесь — зажми` : ''
  return (
    <div className={'hands' + (both ? ' both' : his ? ' his' : mine ? ' mine' : '')}>
      <button
        className="hands-btn" aria-label="Держаться за руки"
        onPointerDown={e => { e.stopPropagation(); try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* палец уже убрали */ } press(true) }}
        onPointerUp={() => press(false)} onPointerCancel={() => press(false)}
        onContextMenu={e => e.preventDefault()}
      >
        <Img src="common/two_hearts" />
      </button>
      {text && <span key={text}>{text}</span>}
    </div>
  )
}

// «Сегодня»: дела дня в одном месте, чтобы ничего не забыть. Нажатие ведёт туда, где это делается.
// Всё сделано — +10 монет, один раз за день. Напоминаний нет: карточка просто видна на главной.
const paidDays = new Set<string>()
export function TodayCard({ onTouch }: { onTouch: () => void }) {
  const s = useStore()
  const status = useSyncExternalStore(onStatus, getStatus)
  const [photos] = usePersist<Photos>('photos', {})
  const [moods] = usePersist<Partial<Record<Who, Record<string, unknown>>>>('moods', {})
  const [thanks] = usePersist<Thanks[]>('thanks', [])
  const [daily, setDaily] = usePersist<DailyDoc>('daily', {})
  const ph = photos[TODAY_KEY]?.me
  const items = [
    { id: 'photo', name: 'Фото дня', icon: 'common/camera', done: !!ph && !ph.late, open: () => s.go('together', 'photos') },
    { id: 'mood', name: 'Настроение', icon: 'calendar/mood/mood_good', done: !!moods.me?.[TODAY_KEY], open: () => s.go('calendar', 'mood') },
    { id: 'thanks', name: 'Спасибо', icon: 'talk/gratitude', done: thanks.some(t => t.who === 'me' && t.date === TODAY_KEY), open: () => s.go('together', 'gratitude') },
    { id: 'touch', name: 'Касание', icon: 'touches/touch_button', done: daily.me?.touch === TODAY_KEY, open: onTouch },
  ]
  const n = items.filter(x => x.done).length
  const all = n === items.length
  const paid = daily.me?.paid === TODAY_KEY
  useEffect(() => {
    if (!all || paid || paidDays.has(TODAY_KEY) || (status !== 'online' && status !== 'local')) return
    paidDays.add(TODAY_KEY)
    setDaily(d => ({ ...d, me: { ...d.me, paid: TODAY_KEY } }))
    s.earn(DAILY_COINS, `Всё на сегодня: +${DAILY_COINS}`, 'common/today')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, paid, status])
  return (
    <div className={'card today' + (all ? ' all' : '')}>
      <div className="row today-head">
        <Img src="common/today" size={30} />
        <h3 className="grow">Сегодня</h3>
        {paid ? <span className="today-got">+{DAILY_COINS} получено</span> : <span className="today-n">{n} из {items.length}<Coin n={`+${DAILY_COINS}`} size={16} /></span>}
      </div>
      <div className="today-row">
        {items.map(x => (
          <button key={x.id} className={x.done ? 'done' : ''} onClick={x.open} aria-label={x.name + (x.done ? ': сделано' : '')}>
            <span className="today-ic"><Img src={x.icon} />{x.done && <Img src="common/check_cookie" className="today-ok" />}</span>
            <small>{x.name}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
