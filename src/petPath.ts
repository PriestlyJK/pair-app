// Путь кота по полу комнаты в обход мебели.
// Координаты комнаты: x — доля ширины, y — доля высоты; комната в 1.5 раза выше, чем шире,
// поэтому для расстояний y умножаем на 1.5 (так считается и скорость ходьбы).

export type Pt = { x: number; y: number }
// Пятно предмета на полу — эллипс. cx, cy — центр; rx, ry — полуоси в «честных» единицах (y уже ×1.5).
export type Obstacle = { id: string; cx: number; cy: number; rx: number; ry: number }

const K = 1.5
// Сколько места занимают лапы кота вокруг точки, где он стоит
const PAD_X = 0.045, PAD_Y = 0.03

/** Пятно предмета на полу: x, y — низ видимой части (передний край), w — ширина, h — высота картинки (доли комнаты). */
export function footprint(id: string, x: number, y: number, w: number, h: number): Obstacle {
  // В три четверти глубина предмета на полу — примерно треть ширины, но не больше его видимой высоты
  const depth = Math.min(w * 0.5, h * K * 0.8)
  return { id, cx: x, cy: y * K - depth / 2, rx: w * 0.45 + PAD_X, ry: depth / 2 + PAD_Y }
}

const inside = (p: Pt, o: Obstacle, grow = 1) => {
  const dx = (p.x - o.cx) / (o.rx * grow), dy = (p.y * K - o.cy) / (o.ry * grow)
  return dx * dx + dy * dy < 1
}

/** Пересекает ли отрезок a→b эллипс предмета */
function crosses(a: Pt, b: Pt, o: Obstacle) {
  const ax = (a.x - o.cx) / o.rx, ay = (a.y * K - o.cy) / o.ry
  const bx = (b.x - o.cx) / o.rx, by = (b.y * K - o.cy) / o.ry
  const dx = bx - ax, dy = by - ay
  const A = dx * dx + dy * dy
  if (A < 1e-9) return ax * ax + ay * ay < 1
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / A))
  const px = ax + dx * t, py = ay + dy * t
  return px * px + py * py < 0.98
}

const len = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, (b.y - a.y) * K)

export type Bounds = { x: [number, number]; y: [number, number] }
const within = (p: Pt, b: Bounds) => p.x >= b.x[0] && p.x <= b.x[1] && p.y >= b.y[0] && p.y <= b.y[1]

/** Ближайшая к p точка пола, где кот никому не мешает (если p внутри предмета — выводим к его краю) */
export function freeSpot(p: Pt, obs: Obstacle[], b: Bounds): Pt {
  let q = { x: clamp(p.x, ...b.x), y: clamp(p.y, ...b.y) }
  for (let i = 0; i < 4; i++) {
    const o = obs.find(o => inside(q, o))
    if (!o) return q
    // Выходим по лучу от центра пятна; если упёрлись в край комнаты — пробуем вперёд (к зрителю)
    let dx = q.x - o.cx, dy = q.y * K - o.cy
    if (Math.hypot(dx, dy) < 1e-4) dy = 1
    const r = 1.06 / Math.hypot(dx / o.rx, dy / o.ry)
    let n = { x: o.cx + dx * r, y: (o.cy + dy * r) / K }
    if (!within(n, b)) n = { x: q.x, y: (o.cy + o.ry * 1.06) / K }
    q = { x: clamp(n.x, ...b.x), y: clamp(n.y, ...b.y) }
  }
  return q
}

/** Путь от a до b: список точек после a (последняя — b). Обходит пятна предметов; skip — куда можно зайти (цель). */
export function findPath(a: Pt, b: Pt, all: Obstacle[], bounds: Bounds, skip?: string): Pt[] {
  // Предмет, в котором кот сейчас стоит (сидел на кресле), и тот, куда идёт, — не препятствия
  const obs = all.filter(o => o.id !== skip && !inside(a, o) && !inside(b, o))
  const clear = (p: Pt, q: Pt) => obs.every(o => !crosses(p, q, o))
  if (clear(a, b)) return [b]
  // Точки обхода — по кругу чуть снаружи каждого пятна
  const nodes: Pt[] = [a, b]
  for (const o of obs) for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2
    const p = { x: o.cx + Math.cos(t) * o.rx * 1.12, y: (o.cy + Math.sin(t) * o.ry * 1.12) / K }
    if (within(p, bounds) && obs.every(o2 => !inside(p, o2))) nodes.push(p)
  }
  // Дейкстра по видимости
  const dist = nodes.map(() => Infinity), from = nodes.map(() => -1), done = nodes.map(() => false)
  dist[0] = 0
  for (;;) {
    let u = -1
    for (let i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i
    if (u < 0 || u === 1) break
    done[u] = true
    for (let v = 0; v < nodes.length; v++) {
      if (done[v] || v === u) continue
      const d = dist[u] + len(nodes[u], nodes[v])
      if (d < dist[v] && clear(nodes[u], nodes[v])) { dist[v] = d; from[v] = u }
    }
  }
  if (from[1] < 0) return [b] // обойти не вышло — идём напрямую, как раньше
  const path: Pt[] = []
  for (let v = 1; v > 0; v = from[v]) path.unshift(nodes[v])
  return path
}

export const pathLength = (a: Pt, path: Pt[]) => path.reduce((s, p, i) => s + len(i ? path[i - 1] : a, p), 0)
export const segLength = len

function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)) }
