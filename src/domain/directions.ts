import type { DirectionRef, Item, Parameters, Result } from '../core/types'
import { numberLabel as format } from '../core/workspace'
import { evaluate } from './analysis'

/** 一条已解析的延线几何：方向角取无向直线角，归一到 (-90, 90]。 */
export type LineGeo = {
  item: Item
  dx: number
  dy: number
  length: number
  angle: number
  a: number
  b: number
  c: number
  weight: number
}

export type ShortLineInfo = {
  item: Item
  length: number
  angle: number | null
  nearestCode: string | null
  nearestLabel: string | null
}

export type DirectionStatus = 'fitted' | 'insufficient' | 'parallel'

export type DirectionGroup = {
  code: string
  ref: DirectionRef
  label: string
  angle: number
  angleSpread: number
  members: LineGeo[]
  status: DirectionStatus
  reason?: string
  /** 对组内全部达标线按当前参数拟合的结果（工作台卡片默认预览）。 */
  result?: Result
  /** 全组拟合出的回稿线。 */
  returnLines: NonNullable<Result['returnLines']>
}

export type DirectionReport = {
  groups: DirectionGroup[]
  shortLines: ShortLineInfo[]
  totalInput: number
  minimum: number
  limit: number
  angleTolerance: number
  returnCount: number
}

export function parseParam(parameters: Parameters, key: string, fallback: number): number {
  const value = Number(parameters[key])
  return Number.isFinite(value) ? value : fallback
}

export function lineGeometry(item: Item): LineGeo | null {
  const [x, y, x2, y2, weight] = ['x1', 'y1', 'x2', 'y2', 'weight'].map(key => Number(item.values[key]))
  const dx = x2 - x
  const dy = y2 - y
  const length = Math.hypot(dx, dy)
  if (!Number.isFinite(length)) return null
  let angle = Math.atan2(dy, dx) * 180 / Math.PI
  while (angle > 90) angle -= 180
  while (angle <= -90) angle += 180
  if (length === 0) {
    return { item, dx, dy, length: 0, angle, a: 0, b: 0, c: 0, weight: Number.isFinite(weight) ? weight : 1 }
  }
  const a = -dy / length
  const b = dx / length
  return { item, dx, dy, length, angle, a, b, c: a*x + b*y, weight: Number.isFinite(weight) && weight > 0 ? weight : 1 }
}

/** 无向直线在 180° 周期上的夹角距离。 */
export function angleDistance(a: number, b: number): number {
  const d = Math.abs(a - b)
  return Math.min(d, 180 - d)
}

/**
 * 按走向做平均连接层次聚类，在 angleTolerance 处切分。
 * 数据量很小（单批录入），直接穷举合并对，结果确定、可解释。
 */
export function clusterAngles(lines: LineGeo[], toleranceDeg: number): LineGeo[][] {
  let clusters: LineGeo[][] = lines.map(line => [line])
  for (;;) {
    let best: { i: number; j: number; distance: number } | null = null
    for (let i = 0; i < clusters.length; i += 1) {
      for (let j = i + 1; j < clusters.length; j += 1) {
        const left = clusters[i]
        const right = clusters[j]
        let sum = 0
        for (const a of left) for (const b of right) sum += angleDistance(a.angle, b.angle)
        const distance = sum / (left.length * right.length)
        if (distance <= toleranceDeg && (!best || distance < best.distance)) best = { i, j, distance }
      }
    }
    if (!best) return clusters
    const merged = [...clusters[best.i], ...clusters[best.j]]
    clusters = clusters.filter((_, index) => index !== best.i && index !== best.j).concat([merged])
  }
}

/** 从线名/备注推断这一组对应的外景构件，便于讲师按屋檐、窗框、石栏认领方向。 */
export function directionLabel(members: LineGeo[]): string {
  const text = members.map(line => `${line.item.name}${line.item.note ?? ''}`).join(' ')
  const tags: string[] = []
  if (/檐|瓦当|瓦口/.test(text)) tags.push('屋檐')
  // 「窗台」属于檐下墙面，不算窗框方向；其余窗/棂/框字样归入窗框。
  if (/窗框|窗线|窗格|窗棂|窗(?!台)|棂/.test(text)) tags.push('窗框')
  if (/石栏|栏板|压顶|望柱|石材/.test(text)) tags.push('石栏')
  if (/台阶|踏面|踏步/.test(text)) tags.push('台阶')
  if (!tags.length) tags.push('结构边')
  return `${[...new Set(tags)].join('·')}方向`
}

function meanAngle(members: LineGeo[]): number {
  return members.reduce((sum, line) => sum + line.angle, 0) / members.length
}

/**
 * 工作台主入口：把当前录入按收束方向整理。
 * 1) 先按「最短有效描线」排除短线；2) 剩余线按走向聚类；
 * 3) 每个方向组独立拟合消失点并给出回稿线。
 */
export function organizeDirections(items: Item[], parameters: Parameters): DirectionReport {
  const limit = parseParam(parameters, 'limit', 12)
  const minimum = parseParam(parameters, 'minimum', 56)
  const angleTolerance = parseParam(parameters, 'angle', 8)

  const parsed = items.map(item => ({ item, geo: lineGeometry(item) }))
  const shortLines: ShortLineInfo[] = []
  const longLines: LineGeo[] = []
  for (const { item, geo } of parsed) {
    if (!geo || geo.length < minimum) {
      shortLines.push({ item, length: geo?.length ?? 0, angle: geo?.angle ?? null, nearestCode: null, nearestLabel: null })
    } else {
      longLines.push(geo)
    }
  }

  const rawClusters = clusterAngles(longLines, angleTolerance)
  // 按均角从大到小编号，保证同一批数据在相同参数下方向编号稳定。
  const ordered = rawClusters
    .map(members => ({ members, angle: meanAngle(members) }))
    .sort((a, b) => b.angle - a.angle)

  const groups: DirectionGroup[] = ordered.map(({ members, angle }, index) => {
    const code = `D${index + 1}`
    const label = directionLabel(members)
    const ref: DirectionRef = { code, label, angle: Number(angle.toFixed(1)) }
    const spread = Math.max(...members.map(line => line.angle)) - Math.min(...members.map(line => line.angle))
    const memberItems = members.map(line => line.item)
    const result = evaluate(memberItems, parameters, ref)
    const parallelStopped = result.headline.includes('无法可靠拟合')

    let status: DirectionStatus = 'fitted'
    let reason: string | undefined
    if (members.length < 2) {
      status = 'insufficient'
      reason = '该方向只有一条达标延线，至少需要两条才能拟合消失点。'
    } else if (parallelStopped) {
      status = 'parallel'
      reason = '组内延线走向几乎平行，交点散布过大，已按课堂规则停止拟合；请补录有收束差的同方向线。'
    }
    return {
      code,
      ref,
      label,
      angle: Number(angle.toFixed(1)),
      angleSpread: Number(spread.toFixed(2)),
      members,
      status,
      reason,
      result: status === 'fitted' ? result : result,
      returnLines: result.returnLines ?? [],
    }
  })

  // 给被排除的短线标注它若参与会最接近哪个方向组。
  for (const short of shortLines) {
    if (short.angle === null || !groups.length) continue
    let nearest = groups[0]
    let nearestDistance = Infinity
    for (const group of groups) {
      const distance = angleDistance(short.angle, group.angle)
      if (distance < nearestDistance) {
        nearestDistance = distance
        nearest = group
      }
    }
    short.nearestCode = nearest.code
    short.nearestLabel = `${nearest.label}（均角 ${format(nearest.angle)}°，角距 ${format(nearestDistance)}°）`
  }

  return {
    groups,
    shortLines,
    totalInput: items.length,
    minimum,
    limit,
    angleTolerance,
    returnCount: groups.reduce((sum, group) => sum + group.returnLines.length, 0),
  }
}

/** 对某个方向卡内勾选的线组做实时拟合（允许同一方向保存多份不同线组演算）。 */
export function analyzeSelection(group: DirectionGroup, selectedIds: string[], parameters: Parameters): Result {
  const ids = new Set(selectedIds)
  const items = group.members.filter(member => ids.has(member.item.id)).map(member => member.item)
  return evaluate(items, parameters, group.ref)
}

export function groupCheckedIds(group: DirectionGroup, checks: Record<string, string[]>): string[] {
  const allIds = group.members.map(member => member.item.id)
  const saved = checks[group.code]
  if (!saved) return allIds
  const valid = saved.filter(id => allIds.includes(id))
  return valid.length ? valid : allIds
}
