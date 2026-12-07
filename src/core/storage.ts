import { meta } from './workspace'
import { migrateState } from './versioning'
import type { State } from './types'

const key = meta.slug + ':workspace:v2'
const legacyKey = meta.slug + ':workspace:v1'

function parse(raw: string | null): State | undefined {
  if (!raw) return undefined
  try {
    return migrateState(JSON.parse(raw))
  } catch {
    return undefined
  }
}

export function readState(): State | undefined {
  try {
    const current = parse(localStorage.getItem(key))
    if (current) return current
    // 兼容版本化之前的本地存档：迁移一次，下次写入即落到 v2 键。
    return parse(localStorage.getItem(legacyKey))
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
