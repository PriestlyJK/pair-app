import { useEffect, useRef, useState } from 'react'

export type CatMotion = 'idle' | 'walk' | 'run' | 'eat' | 'play' | 'petted' | 'celebrate' | 'sleep' | 'wake'
  | 'lifted' | 'lifted_land' | 'meow' | 'beg' | 'yawn' | 'groom' | 'loaf' | 'sad' | 'roll' | 'sniff' | 'jump_up' | 'dream' | 'sleep_touch' | 'window' | 'scratch'
// Позы боком (мордой вправо): из них кот не поворачивается заново, а сразу идёт дальше
export const SIDE_MOTIONS: CatMotion[] = ['walk', 'run', 'eat', 'play', 'sniff', 'jump_up']
// Сидел анфас → встал боком: sit → turn_2 → turn_3, дальше уже можно идти
export const TURN_MS = 270
type Frame = { file: string; duration: number; airborne: boolean }
type Clip = { frames: Frame[]; loop: boolean }
type Manifest = { clips: Record<string, Clip> }
// prev и fade — для плавной смены кадров: новый кадр проявляется поверх предыдущего
type Current = { src: string; prev: string | null; fade: number; n: number; airborne: boolean }
// Шаги ходьбы и бега меняются резко, иначе лапы двоятся
const NO_FADE = new Set(['walk', 'run'])

const root = 'assets/pet/domestic_ginger/anim/baby/'
let loading: Promise<Manifest> | undefined
function load() {
  if (!loading) loading = fetch(root + 'manifest.json')
    .then(r => { if (!r.ok) throw new Error('cat animation manifest'); return r.json() as Promise<Manifest> })
    .then(async manifest => {
      const files = new Set(Object.values(manifest.clips).flatMap(c => c.frames.map(f => f.file)))
      const starter = new Set(['idle','meow','beg','blink','tail','look_left','look_right','ear']
        .flatMap(name => manifest.clips[name]?.frames.map(f => f.file) ?? []))
      const preload = (file: string) => new Promise<void>(resolve => {
        const image = new Image()
        image.onload = image.onerror = () => resolve()
        image.src = root + file
      })
      await Promise.all([...starter].map(preload))
      void Promise.all([...files].filter(file => !starter.has(file)).map(preload))
      return manifest
    })
    .catch(error => { loading = undefined; throw error })
  return loading
}

export function useCatAnimation(enabled: boolean, motion: CatMotion, token = 0, evening = false): Current | null {
  const [manifest, setManifest] = useState<Manifest | null>(null)
  const [current, setCurrent] = useState<Current | null>(null)
  const previous = useRef<CatMotion>(motion)

  useEffect(() => {
    if (!enabled) return
    let live = true
    load().then(value => { if (live) setManifest(value) }).catch(() => {})
    return () => { live = false }
  }, [enabled])

  useEffect(() => {
    if (!enabled || !manifest) return
    let live = true
    let timer: number | undefined
    const show = (frame: Frame, clip = '') => {
      if (!live) return
      const src = root + frame.file
      setCurrent(c => ({
        src, airborne: frame.airborne, n: (c?.n ?? 0) + 1,
        prev: c && c.src !== src ? c.src : null,
        fade: NO_FADE.has(clip) ? 0 : Math.min(180, Math.round(frame.duration * 0.6)),
      }))
    }
    const play = (name: string, done?: () => void, repeat?: boolean) => {
      const clip = manifest.clips[name]
      if (!clip?.frames.length) { done?.(); return }
      let index = 0
      const step = () => {
        if (!live) return
        const frame = clip.frames[index]
        show(frame, name)
        timer = window.setTimeout(() => {
          index++
          if (index < clip.frames.length) step()
          else if (repeat ?? clip.loop) { index = 0; step() }
          else done?.()
        }, frame.duration)
      }
      step()
    }
    const idle = () => {
      show(manifest.clips.idle.frames[0])
      timer = window.setTimeout(() => {
        const r = Math.random()
        const small = evening
          ? r < .4 ? 'blink' : r < .58 ? 'tail' : r < .65 ? 'look_left' : r < .72 ? 'look_right'
            : r < .82 ? 'ear' : r < .94 ? 'yawn' : 'groom'
          : r < .45 ? 'blink' : r < .65 ? 'tail' : r < .725 ? 'look_left' : r < .8 ? 'look_right'
            : r < .9 ? 'ear' : r < .95 ? 'yawn' : 'groom'
        // Хвостом то машет в сторону, то обвивает лапы
        play(small === 'tail' && Math.random() < .3 ? 'tail_wrap' : small, idle)
      }, 3000 + Math.random() * 4000)
    }
    const sleep = () => {
      let cycles = 0
      const next = () => {
        cycles++
        if (cycles >= 8 + Math.floor(Math.random() * 6)) { cycles = 0; play('dream', next) }
        else play('sleep', next, false)
      }
      next()
    }
    const windowIdle = () => {
      show(manifest.clips.back.frames[0])
      timer = window.setTimeout(() => {
        play(Math.random() < .65 ? 'window_tail' : 'window_look', windowIdle)
      }, 4000 + Math.random() * 4000)
    }
    const turnToBack = (next: () => void) => {
      show({ ...manifest.clips.back.frames[0], airborne: true })
      timer = window.setTimeout(next, 140)
    }
    const before = previous.current
    previous.current = motion
    const sideMotions = SIDE_MOTIONS
    const backMotions: CatMotion[] = ['window', 'scratch']
    const fromSide = sideMotions.includes(before)
    const fromBack = backMotions.includes(before)
    const frontAfterTurn = (next: () => void) => {
      if (fromSide) play('turn_back', next)
      else if (fromBack) turnToBack(next)
      else next()
    }
    const sideAfterTurn = (next: () => void) => {
      if (!fromSide) play('turn', next)
      else next()
    }
    if (motion === 'idle') {
      if (fromSide) play('turn_back', idle)
      else if (before === 'lifted') play('lifted_land', idle)
      else if (before === 'loaf') play('loaf_exit', idle)
      else if (before === 'sleep' || before === 'sleep_touch') play('wake', idle) // не мелькать сидящим перед «проснулся»
      else if (fromBack) turnToBack(idle)
      else idle()
    } else if (motion === 'sleep') {
      if (before !== 'sleep' && before !== 'sleep_touch') frontAfterTurn(() => play('lie_down', sleep))
      else sleep()
    } else if (motion === 'walk' || motion === 'run') {
      sideAfterTurn(() => play(motion))
    } else if (motion === 'sleep_touch') play('sleep_touch', sleep)
    else if (motion === 'lifted_land') play('lifted_land', idle)
    else if (motion === 'loaf') frontAfterTurn(() => play('loaf', () => play('loaf_hold')))
    else if (motion === 'window') turnToBack(windowIdle)
    else if (motion === 'scratch') turnToBack(() => play('scratch'))
    else if (sideMotions.includes(motion)) {
      sideAfterTurn(() => play(motion, motion === 'jump_up' || motion === 'sniff' || motion === 'eat'
        ? () => show(manifest.clips.stand.frames[0]) : () => play('turn_back', idle)))
    } else frontAfterTurn(() => play(motion, idle))

    return () => { live = false; clearTimeout(timer) }
  }, [enabled, manifest, motion, token, evening])

  return enabled ? current : null
}
