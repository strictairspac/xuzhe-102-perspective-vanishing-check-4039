import type { DirectionRef, Item, Parameters, PlotPath, Result, ReturnLine } from '../core/types'
import { numberLabel as format } from '../core/workspace'

type NormalLine = {
  item: Item
  a: number
  b: number
  c: number
  weight: number
  start: [number, number]
  end: [number, number]
}

type FitRow = NormalLine & { signed: number; distance: number; foot: [number, number] }

/**
 * 单组同方向延线的加权消失点拟合。
 * 端点与交点共用像素坐标系：按置信权重最小化正交距离平方，
 * 再按容差标记离群线（回稿线）。近乎平行或有效线条少于两条时停止拟合。
 */
export function evaluate(items: Item[], parameters: Parameters, direction?: DirectionRef | null): Result {
  const limit = Number(parameters.limit)
  const minimum = Number(parameters.minimum)
  const lines: NormalLine[] = items.flatMap(item => {
    const [x, y, x2, y2, weight] = ['x1', 'y1', 'x2', 'y2', 'weight'].map(key => Number(item.values[key]))
    const dx = x2 - x
    const dy = y2 - y
    const length = Math.hypot(dx, dy)
    if (!Number.isFinite(length) || length < minimum || length === 0) return []
    const a = -dy / length
    const b = dx / length
    return [{ item, a, b, c: a*x + b*y, weight, start: [x, y], end: [x2, y2] }]
  })
  const fittedIds = new Set(lines.map(line => line.item.id))
  const skipped = items.filter(item => !fittedIds.has(item.id))
  const [aa, ab, bb, ac, bc] = lines.reduce(([aa, ab, bb, ac, bc], { a, b, c, weight }) => [
    aa + weight*a*a, ab + weight*a*b, bb + weight*b*b, ac + weight*a*c, bc + weight*b*c,
  ], [0, 0, 0, 0, 0])
  const determinant = aa*bb - ab**2
  const excluded = skipped.map(item => ({
    id: item.id, title: item.name, tone: 'warn' as const, value: '未纳入', detail: '描线过短或坐标无效，已在方向整理阶段排除。',
  }))
  const counts = { label: '有效延线', value: String(lines.length), detail: `排除 ${skipped.length} 条短线` }
  const directionMeta = direction ?? null
  if (lines.length < 2 || determinant <= (aa + bb)**2 * 1e-6) {
    return {
      headline: direction ? `「${direction.label}」当前线组无法可靠拟合` : '当前线组无法可靠拟合',
      summary: '至少需要两条非平行且长度达到门槛的延线。请核对原稿、补录同方向结构边，或放宽方向角容差。',
      metrics: [counts, { label: '拟合点', value: '—', detail: '需补充同方向结构边' }],
      findings: excluded,
      plot: { title: '正交偏差', unit: 'px', variant: 'bars', marks: [] },
      direction: directionMeta,
      returnLines: [],
    }
  }

  const x = (ac*bb - bc*ab) / determinant
  const y = (bc*aa - ac*ab) / determinant
  const rows: FitRow[] = lines.map(line => {
    const signed = line.a*x + line.b*y - line.c
    return { ...line, signed, distance: Math.abs(signed), foot: [x - signed*line.a, y - signed*line.b] }
  })
  const points = [[x, y], ...rows.flatMap(line => [line.start, line.end, line.foot])]
  const minX = Math.min(...points.map(point => point[0]))
  const minY = Math.min(...points.map(point => point[1]))
  const spanX = Math.max(...points.map(point => point[0])) - minX
  const spanY = Math.max(...points.map(point => point[1])) - minY
  const scale = Math.min(352 / Math.max(spanX, 1), 184 / Math.max(spanY, 1))
  const project = ([px, py]: number[]): [number, number] => [24 + (px - minX)*scale, 24 + (py - minY)*scale]
  const marker = project([x, y])
  const paths: PlotPath[] = rows.flatMap(line => {
    const along = ([px, py]: number[]) => line.b*px - line.a*py
    const extent = [line.start, line.end, line.foot].sort((p, q) => along(p) - along(q))
    return [
      { points: [project(extent[0]), project(extent[2])], tone: line.distance > limit ? 'warn' : 'good' },
      { points: [project(line.foot), marker], tone: 'neutral' },
    ]
  })
  paths.push({ points: [[marker[0] - 4, marker[1]], [marker[0] + 4, marker[1]]], tone: 'warn' },
    { points: [[marker[0], marker[1] - 4], [marker[0], marker[1] + 4]], tone: 'warn' })
  const overRows = rows.filter(line => line.distance > limit)
  const over = overRows.length
  const returnLines: ReturnLine[] = overRows.map(line => ({
    id: line.item.id,
    name: line.item.name,
    distance: line.distance,
    limit,
    reason: `正交偏差 ${format(line.distance)} px，超过容差 ${format(limit)} px，该笔未收束到本组消失点，需回到原稿复核。`,
    note: line.item.note?.trim() || undefined,
  }))
  const groupName = direction ? `「${direction.label}」` : ''
  return {
    headline: over ? `${groupName}发现超差回稿线` : `${groupName}消失点符合当前容差`,
    summary: `拟合点为（${format(x)}，${format(y)}）px。${over ? `共 ${over} 条回稿线，请核对原稿和空间方向。` : '当前勾选线组全部落在容差内。'}`,
    metrics: [counts,
      { label: '消失点', value: `(${format(x)}, ${format(y)})`, detail: '统一像素坐标系' },
      { label: '最大正交偏差', value: `${format(Math.max(...rows.map(line => line.distance)))} px`, detail: '拟合点到各延线的垂距' },
      { label: '回稿延线', value: `${over} / ${lines.length}`, detail: `偏差超过 ${format(limit)} px` },
    ],
    findings: [...rows.map(({ item, distance, weight }) => ({
      id: item.id, title: item.name, value: `${format(distance)} px`, detail: `拟合权重 ${format(weight)}。`,
      tone: distance > limit ? 'warn' as const : 'good' as const,
    })), ...excluded],
    plot: { title: direction ? `${direction.label}·消失点与延线偏差` : '消失点与延线偏差', unit: 'px', variant: 'bars',
      marks: rows.map(line => ({ label: line.item.name, value: line.distance, limit })),
      layout: { width: 400, height: 232, paths } },
    direction: directionMeta,
    returnLines,
  }
}
