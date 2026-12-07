import type { Handoff, Snapshot } from './types'
import { meta } from './workspace'

export function exportHandoff(run: Snapshot, handoff?: Handoff) {
  const sheet = handoff?.sheet
  const payload = sheet
    ? { workspace: meta.title, exportedAt: new Date().toISOString(), sheet, run: sheet.run }
    : { workspace: meta.title, exportedAt: new Date().toISOString(), run, handoff: handoff ?? null }
  const text = JSON.stringify(payload, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: `${meta.slug}-${sheet?.id ?? run.id.slice(0, 8)}.json`,
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
