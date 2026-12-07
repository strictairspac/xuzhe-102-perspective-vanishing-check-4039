import { fields, geometryKeys } from '../domain/records'
import type {
  Handoff,
  Item,
  LineChange,
  LineVersion,
  ProofSheet,
  SheetLine,
  SheetLineage,
  Snapshot,
  State,
} from './types'

const fieldLabels = new Map(fields.map(field => [field.key, field.label]))

export function fieldLabel(key: string): string {
  return fieldLabels.get(key) ?? key
}

/** 32 位 FNV-1a，输出 8 位十六进制线位指纹。 */
export function fingerprintText(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/** 线位指纹只覆盖四个坐标字段与线 id，与录入顺序无关。 */
export function geometryFingerprint(items: Item[]): string {
  const basis = items
    .map(item => `${item.id}|${geometryKeys.map(key => String(item.values[key] ?? '')).join(',')}`)
    .sort()
    .join('~')
  return fingerprintText(basis)
}

export function versionId(seq: number): string {
  return `LV-${String(seq).padStart(3, '0')}`
}

export function createBaselineVersion(items: Item[], at = new Date().toISOString()): LineVersion {
  return {
    seq: 1,
    id: versionId(1),
    at,
    hash: geometryFingerprint(items),
    parentSeq: null,
    changes: [],
    summary: '初始线位版本：装载预置外景样例。',
  }
}

function coordinateChanges(before: Item | undefined, after: Item, kind: LineChange['kind']): LineChange[] {
  if (!before) {
    return geometryKeys.map(key => ({
      itemId: after.id,
      name: after.name,
      field: key,
      fieldLabel: fieldLabel(key),
      before: null,
      after: after.values[key] ?? null,
      kind: 'add',
    }))
  }
  const changes: LineChange[] = []
  for (const key of geometryKeys) {
    const beforeValue = before.values[key] ?? null
    const afterValue = after.values[key] ?? null
    if (String(beforeValue) !== String(afterValue)) {
      changes.push({ itemId: after.id, name: after.name, field: key, fieldLabel: fieldLabel(key), before: beforeValue, after: afterValue, kind })
    }
  }
  return changes
}

export function diffUpdate(before: Item, after: Item): LineChange[] {
  return coordinateChanges(before, after, 'geometry')
}

export function diffAdd(item: Item): LineChange[] {
  return coordinateChanges(undefined, item, 'add')
}

export function diffRemove(item: Item): LineChange[] {
  return geometryKeys.map(key => ({
    itemId: item.id,
    name: item.name,
    field: key,
    fieldLabel: fieldLabel(key),
    before: item.values[key] ?? null,
    after: null,
    kind: 'remove',
  }))
}

export function summarizeChanges(changes: LineChange[]): string {
  const names = [...new Set(changes.map(change => change.name))]
  const fieldCount = changes.length
  if (!changes.length) return '线位字段无变化。'
  const verb = changes.some(change => change.kind === 'add') ? '新增线位'
    : changes.some(change => change.kind === 'remove') ? '删除线位' : '更新线位坐标'
  return `${verb}：${names.join('、')}（${fieldCount} 个坐标字段）。`
}

export function appendVersion(versions: LineVersion[], items: Item[], changes: LineChange[]): LineVersion {
  const seq = versions.length + 1
  const previous = versions[versions.length - 1]
  return {
    seq,
    id: versionId(seq),
    at: new Date().toISOString(),
    hash: geometryFingerprint(items),
    parentSeq: previous?.seq ?? null,
    changes,
    summary: summarizeChanges(changes),
  }
}

/** 合并两个版本序号之间的全部字段改动，得到跨版本的累计旧值→新值。 */
export function collectChangesAcrossVersions(versions: LineVersion[], fromSeq: number | null, toSeq: number): LineChange[] {
  const merged = new Map<string, LineChange>()
  const ordered = versions
    .filter(version => version.seq <= toSeq && (fromSeq === null || version.seq > fromSeq))
    .sort((a, b) => a.seq - b.seq)
  for (const version of ordered) {
    for (const change of version.changes) {
      const key = `${change.itemId}::${change.field}`
      const existing = merged.get(key)
      if (!existing) {
        merged.set(key, { ...change })
      } else {
        existing.after = change.after
        existing.kind = change.kind === 'remove' || existing.kind === 'remove' ? 'remove' : existing.kind
        if (change.kind === 'add') existing.kind = 'add'
      }
    }
  }
  return [...merged.values()]
}

export function toSheetLines(items: Item[], ids: string[]): SheetLine[] {
  const wanted = new Set(ids)
  return items.filter(item => wanted.has(item.id)).map(item => ({
    id: item.id,
    name: item.name,
    group: item.group,
    note: item.note,
    values: { ...item.values },
  }))
}

export function parseInputIds(run: Snapshot): string[] {
  if (run.inputIds?.length) return run.inputIds
  return run.inputs.map(name => name.slice(name.indexOf(' · ') + 3)).filter(Boolean)
}

export function buildLineage(args: {
  versions: LineVersion[]
  run: Snapshot
  previous: Handoff | undefined
}): SheetLineage {
  const { versions, run, previous } = args
  const currentSeq = run.lineVersionSeq ?? 1
  const currentVersion = versions.find(version => version.seq === currentSeq) ?? versions[versions.length - 1]
  const previousSheet = previous?.sheet
  const previousSeq = previousSheet?.lineVersionSeq ?? null
  const changes = collectChangesAcrossVersions(versions, previousSeq, currentSeq)
  const changedNames = [...new Set(changes.map(change => change.name))]
  const versionStatement = previousSheet
    ? `本单沿用线位版本 ${currentVersion?.id ?? versionId(currentSeq)}（指纹 ${run.lineHash ?? currentVersion?.hash ?? '—'}，第 ${currentSeq} 版），由前单 ${previousSheet.id} 所用的 ${previousSheet.lineVersionId} 修订接续。`
    : `本单沿用线位版本 ${currentVersion?.id ?? versionId(currentSeq)}（指纹 ${run.lineHash ?? currentVersion?.hash ?? '—'}，第 ${currentSeq} 版）；本批为首张校稿单。`

  let reason: string
  if (previousSheet && changes.length) {
    const dirText = run.direction ? `「${run.direction.label}」` : '该批'
    reason = `旧单 ${previousSheet.id} 是签发时刻的冻结快照，固定使用线位版本 ${previousSheet.lineVersionId} 及其演算结论；此后${changedNames.join('、')} 的线位坐标发生更新（累计 ${changes.length} 个字段），${dirText}的消失点与回稿线可能随之改变，旧版本上未签发的演算已作废重算。因此旧单只能留档对照，不能用于本次复核；本次复核以本单所载 ${currentVersion?.id ?? versionId(currentSeq)} 为准。`
  } else if (previousSheet) {
    reason = `前序校稿单 ${previousSheet.id} 与本单同属线位版本 ${currentVersion?.id ?? versionId(currentSeq)}，线位坐标没有变更；两份单对应同一收束方向下不同勾选线组的演算，各自冻结当时的线组与结论，互为对照而非替代。`
  } else {
    reason = '本单为该线位版本下的首张校稿单，暂无旧单需要说明。'
  }

  return {
    previousSheetNo: previousSheet?.no ?? null,
    previousSheetId: previousSheet?.id ?? null,
    previousVersionSeq: previousSeq,
    currentVersionSeq: currentSeq,
    changes,
    changedNames,
    versionStatement,
    reason,
  }
}

function synthesizeSheet(handoff: Handoff, run: Snapshot, items: Item[], baseline: LineVersion, no: number): ProofSheet {
  const ids = parseInputIds(run)
  return {
    id: handoff.id || `JG-LEGACY-${String(no).padStart(3, '0')}`,
    no,
    runId: handoff.runId,
    at: handoff.at,
    signer: 'reviewer',
    note: handoff.note,
    lineVersionSeq: run.lineVersionSeq ?? 1,
    lineVersionId: run.lineVersionId ?? baseline.id,
    lineHash: run.lineHash ?? baseline.hash,
    direction: run.direction ?? null,
    lines: run.inputLines ?? toSheetLines(items, ids),
    run: structuredClone(run),
    lineage: {
      previousSheetNo: null,
      previousSheetId: null,
      previousVersionSeq: null,
      currentVersionSeq: run.lineVersionSeq ?? 1,
      changes: [],
      changedNames: [],
      versionStatement: `历史签发记录，按线位版本 ${run.lineVersionId ?? baseline.id} 补建快照。`,
      reason: '该凭证来自版本化功能上线前的本地存档，线位以演算快照与导出记录为准。',
    },
  }
}

/** 读取旧版（v1 键）存档并迁移到带线位版本与校稿单快照的 v2 结构。 */
export function migrateState(raw: unknown): State | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const data = raw as Partial<State> & { role?: State['role'] }
  if (!Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return undefined
  const role = data.role
  if (!role || !['operator', 'reviewer', 'reader'].includes(role)) return undefined

  const items = data.items as Item[]
  const baseline = createBaselineVersion(items)
  const versions = Array.isArray(data.lineVersions) && data.lineVersions.length ? data.lineVersions : [baseline]
  const runMap = new Map<string, Snapshot>((data.runs as Snapshot[]).map(run => [run.id, run]))

  const runs = (data.runs as Snapshot[]).map(run => ({
    ...run,
    inputIds: run.inputIds ?? parseInputIds(run),
    inputLines: run.inputLines ?? toSheetLines(items, parseInputIds(run)),
    lineVersionSeq: run.lineVersionSeq ?? 1,
    lineVersionId: run.lineVersionId ?? baseline.id,
    lineHash: run.lineHash ?? baseline.hash,
    direction: run.direction ?? null,
    status: run.status ?? 'active' as const,
  }))

  const handoffs: Handoff[] = (data.handoffs as Handoff[]).map((handoff, index) => {
    if (handoff.sheet) return handoff
    const run = runMap.get(handoff.runId)
    const sheet = run
      ? synthesizeSheet(handoff, run, items, baseline, index + 1)
      : undefined
    return { ...handoff, id: handoff.id || sheet?.id || `handoff-${index + 1}`, sheet }
  })

  return {
    schema: 2,
    items,
    lineVersions: versions,
    runs,
    handoffs,
    role,
    sheetSeq: typeof data.sheetSeq === 'number' ? data.sheetSeq : handoffs.length,
  }
}
