import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { meta } from './workspace'
import {
  appendVersion,
  buildLineage,
  createBaselineVersion,
  diffAdd,
  diffRemove,
  diffUpdate,
  parseInputIds,
  toSheetLines,
} from './versioning'
import type {
  Handoff,
  Item,
  LineVersion,
  Parameters,
  ProofSheet,
  Snapshot,
  State,
} from './types'

export type SignReceipt = { error: string; duplicated: boolean; handoff?: Handoff }

export function createWorkspace() {
  function initialState(): State {
    const items = structuredClone(seedRecords)
    return {
      schema: 2,
      items,
      lineVersions: [createBaselineVersion(items)],
      runs: [],
      handoffs: [],
      role: 'operator',
      sheetSeq: 0,
    }
  }

  let current: State = readState() ?? initialState()
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  /** 线位版本发布后，所有未签发演算作废；已签发演算随校稿单冻结，不动。 */
  function voidUnsignedRuns(runs: Snapshot[], handoffs: Handoff[], version: LineVersion): Snapshot[] {
    const signedRunIds = new Set(handoffs.map(handoff => handoff.runId))
    const reason = `线位版本 ${version.id} 已发布（${version.summary}）。本演算基于更新前的线位且尚未签发，已作废，请按 ${version.id} 重新演算。`
    return runs.map(run => {
      if (signedRunIds.has(run.id)) return run
      return { ...run, status: 'voided' as const, voidedAt: version.at, voidReason: reason }
    })
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: State['role']) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item: Item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error

      if (!item.id) {
        const created: Item = { ...item, id: crypto.randomUUID() }
        const changes = diffAdd(created)
        const version = appendVersion(current.lineVersions, [...current.items, created], changes)
        const nextItems = [...current.items, created]
        const nextRuns = voidUnsignedRuns(current.runs, current.handoffs, version)
        return commit({ ...current, items: nextItems, lineVersions: [...current.lineVersions, version], runs: nextRuns })
      }

      const existing = current.items.find(record => record.id === item.id)
      const changes = existing ? diffUpdate(existing, item) : []
      const nextItems = current.items.map(existingItem => existingItem.id === item.id ? item : existingItem)
      // 只有坐标字段真正变化才发布线位版本并作废未签发演算；改名/备注/权重不触发。
      if (changes.length) {
        const version = appendVersion(current.lineVersions, nextItems, changes)
        const nextRuns = voidUnsignedRuns(current.runs, current.handoffs, version)
        return commit({ ...current, items: nextItems, lineVersions: [...current.lineVersions, version], runs: nextRuns })
      }
      return commit({ ...current, items: nextItems })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const removed = current.items.find(item => item.id === id)
      const nextItems = current.items.filter(item => item.id !== id)
      if (removed) {
        const version = appendVersion(current.lineVersions, nextItems, diffRemove(removed))
        const nextRuns = voidUnsignedRuns(current.runs, current.handoffs, version)
        return commit({ ...current, items: nextItems, lineVersions: [...current.lineVersions, version], runs: nextRuns })
      }
      return commit({ ...current, items: nextItems })
    },
    run(parameters: Parameters, scenario: string, selected: string[], direction?: Snapshot['direction']) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const version = current.lineVersions[current.lineVersions.length - 1] ?? createBaselineVersion(current.items)
        const at = new Date().toISOString()
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at,
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          inputIds: items.map(item => item.id),
          inputLines: items.map(item => ({ id: item.id, name: item.name, group: item.group, note: item.note, values: { ...item.values } })),
          result: evaluate(items, parameters, direction ?? null),
          lineVersionSeq: version.seq,
          lineVersionId: version.id,
          lineHash: version.hash,
          direction: direction ?? null,
          status: 'active',
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    /**
     * 签发校稿单。同一演算重复调用（讲师重试/双击）幂等返回已有校稿单，
     * 绝不新增第二份；线位版本已过期或演算已作废时拒绝签发。
     */
    issueSheet(runId: string, note: string): SignReceipt {
      return issueSheet(runId, note)
    },
    /** 兼容旧调用：返回错误字符串，空串表示成功（重复签发同样返回空串且不新开单）。 */
    sign(runId: string, note: string) {
      return issueSheet(runId, note).error
    },
  }

  function issueSheet(runId: string, note: string): SignReceipt {
      if (current.role !== 'reviewer') return { error: '请切换到复核员后签发。', duplicated: false }
      const run = current.runs.find(row => row.id === runId)
      if (!run) return { error: '这份演算记录已经不存在。', duplicated: false }
      // 幂等：同一演算重复签发（重试/双击）直接返回已有校稿单，不校验空说明、不新增单。
      const existing = current.handoffs.find(handoff => handoff.runId === runId)
      if (existing) return { error: '', duplicated: true, handoff: existing }
      if (!note.trim()) return { error: '请填写交接说明。', duplicated: false }
      if (run.status === 'voided') {
        return { error: '这份演算已随线位版本更新作废，请在工作台按当前线位重新演算后再签发。', duplicated: false }
      }
      const currentVersion = current.lineVersions[current.lineVersions.length - 1]
      if (run.lineVersionSeq && currentVersion && run.lineVersionSeq !== currentVersion.seq) {
        return { error: `该演算沿用 ${run.lineVersionId}，当前线位已到 ${currentVersion.id}；请重新演算后签发。`, duplicated: false }
      }

      const sheetSeq = current.sheetSeq ?? current.handoffs.length
      const no = sheetSeq + 1
      const sheetId = `${meta.number}-${String(no).padStart(4, '0')}`
      const at = new Date().toISOString()
      const runVersion = current.lineVersions.find(version => version.seq === (run.lineVersionSeq ?? 1)) ?? currentVersion

      // 优先接续同一收束方向的前单；否则接续线位版本更旧的最近一单。
      const previous = current.handoffs.find(handoff => handoff.sheet && run.direction && handoff.sheet.direction?.code === run.direction.code)
        ?? current.handoffs.find(handoff => handoff.sheet && (handoff.sheet.lineVersionSeq ?? 1) < (run.lineVersionSeq ?? 1))

      const lineage = buildLineage({ versions: current.lineVersions, run, previous })
      const sheet: ProofSheet = {
        id: `JG-${sheetId}`,
        no,
        runId,
        at,
        signer: 'reviewer',
        note: note.trim(),
        lineVersionSeq: run.lineVersionSeq ?? runVersion?.seq ?? 1,
        lineVersionId: run.lineVersionId ?? runVersion?.id ?? 'LV-001',
        lineHash: run.lineHash ?? runVersion?.hash ?? '',
        direction: run.direction ?? null,
        lines: run.inputLines?.length ? structuredClone(run.inputLines) : toSheetLines(current.items, parseInputIds(run)),
        run: structuredClone(run),
        lineage,
      }
      const handoff: Handoff = { id: sheet.id, runId, at, note: sheet.note, sheet }
      const handoffs = [
        handoff,
        ...current.handoffs.map(item => item.id === previous?.id && sheet.lineVersionSeq > (previous.sheet?.lineVersionSeq ?? 1)
          ? { ...item, supersededBy: sheet.id }
          : item),
      ]
      const error = commit({ ...current, handoffs, sheetSeq: no })
      if (error) return { error, duplicated: false }
      return { error: '', duplicated: false, handoff }
  }
}

export const workspace = createWorkspace()
