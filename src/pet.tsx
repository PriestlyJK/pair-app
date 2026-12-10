import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { A, SHOP } from './data'
import { useStore } from './store'
import { useCatAnimation, type CatMotion } from './petAnimation'

export type Pose = 'idle' | 'happy' | 'eat' | 'sleep' | 'sad' | 'miss' | 'play' | 'celebrate'
export const POSES: Pose[] = ['idle', 'happy', 'eat', 'sleep', 'sad', 'miss', 'play', 'celebrate']
export const ACC_ICON: Record<string, string> = Object.fromEntries(SHOP.acc.map(a => [a.id, a.icon]))

// Аксессуары не накладываются поверх: Codex рисует кота уже в шапке/шарфе,
// на том же холсте 1024×1024 и в том же месте, что обычная поза.
// Путь: pet/<порода>/acc/<аксессуар>/<stage>_<pose>.webp
const accPath = (breed: string, acc: string, key: string) => `pet/${breed}/acc/${acc}/${key}`

// Какие картинки уже есть: проверяем один раз и запоминаем
const known = new Map<string, Promise<boolean>>()
function exists(path: string) {
  let p = known.get(path)
  if (!p) {
    p = new Promise(res => { const im = new Image(); im.onload = () => res(true); im.onerror = () => res(false); im.src = A(path) })
    known.set(path, p)
  }
  return p
}

export function useHasAccArt(breed: string, acc: string | null | undefined, key: string) {
  const path = acc ? accPath(breed, acc, key) : ''
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    if (!path) { setOk(false); return }
    setOk(null)
    exists(path).then(v => { if (live) setOk(v) })
    return () => { live = false }
  }, [path])
  return ok
}

export function PetView({ pose, className = '', breed, stage, acc, animate = false, motion = 'idle', motionToken = 0, evening = false }: {
  pose: Pose; className?: string; breed?: string; stage?: 'baby' | 'adult'; acc?: string | null
  animate?: boolean; motion?: CatMotion; motionToken?: number; evening?: boolean
}) {
  const { pet } = useStore()
  const b = breed ?? pet.breed
  const st = stage ?? pet.stage
  const a = acc === undefined ? pet.acc : acc
  const animated = useCatAnimation(animate && b === 'domestic_ginger' && st === 'baby' && !a, motion, motionToken, evening)
  const key = `${st}_${pose}`
  const has = useHasAccArt(b, a, key)
  const src = a && has ? accPath(b, a, key) : `pet/${b}/${key}`
  // Плавная смена кадров: под новым кадром на время его проявления остаётся предыдущий
  const top = useRef<HTMLImageElement>(null)
  const under = useRef<HTMLImageElement>(null)
  useLayoutEffect(() => {
    if (!animated?.prev || !animated.fade) return
    const opts = { duration: animated.fade, easing: 'ease-out' }
    const fadeIn = top.current?.animate([{ opacity: 0 }, { opacity: 1 }], opts)
    const hold = under.current?.animate([{ opacity: 1 }, { opacity: 1 }], opts)
    return () => { fadeIn?.cancel(); hold?.cancel() }
  }, [animated?.n]) // eslint-disable-line react-hooks/exhaustive-deps
  const lift = animated?.airborne ? { transform: 'translateY(-12%)' } : undefined
  return (
    <div className={'pet ' + (animated ? 'anim ' + (['idle', 'sleep', 'loaf', 'window'].includes(motion) ? 'breathe' : '') : className)}>
      {animated && <img ref={under} className="body under" src={animated.prev ?? animated.src} alt="" aria-hidden draggable={false} style={lift} />}
      <img ref={top} className="body" src={animated?.src ?? A(src)} alt="" draggable={false} style={lift} />
    </div>
  )
}
