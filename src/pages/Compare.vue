<script setup lang="ts">
import { computed, ref } from 'vue'
import { controls } from '../domain/controls'
import { geometryFields } from '../domain/records'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace } from '../store'
import SectionHead from '../components/SectionHead.vue'
import type { Parameters, Snapshot } from '../core/types'

const app = useWorkspace()
const baselineId = ref(app.state.runs[1]?.id ?? '')
const candidateId = ref(app.state.runs[0]?.id ?? '')
const changesOnly = ref(false)
const baseline = computed(() => app.state.runs.find(run => run.id === baselineId.value))
const candidate = computed(() => app.state.runs.find(run => run.id === candidateId.value))

function runOptionLabel(run: Snapshot, index: number) {
  const order = app.state.runs.length - index
  const stateText = run.status === 'voided' ? ' · 已作废' : ''
  const direction = run.direction ? ` · ${run.direction.code}` : ''
  return `第 ${order} 次 · ${run.scenario}${direction} · ${run.lineVersionId ?? 'LV-001'}${stateText} · ${rowTime(run.at)}`
}

const groups = computed(() => {
  const left = baseline.value
  const right = candidate.value
  if (!left || !right) return []

  function rows(first: Map<string, string>, second: Map<string, string>, labels = new Map<string, string>()) {
    return [...new Set([...first.keys(), ...second.keys()])].map(key => ({
      key, label: labels.get(key) ?? key, before: first.get(key), after: second.get(key),
      changed: first.get(key) !== second.get(key),
    })).filter(row => !changesOnly.value || row.changed)
  }

  const fieldLabels = new Map(controls.map(field => [field.key, field.label]))
  const parameters = (values: Parameters) => new Map(Object.entries(values).map(([key, value]) => [key, String(value)]))
  const metrics = (run: Snapshot) => new Map(run.result.metrics.map(metric => [metric.label, metric.value]))
  const findings = (run: Snapshot) => new Map(run.result.findings.map(finding => [
    finding.id, [finding.value, finding.detail, { good: '通过', warn: '需复核', neutral: '记录' }[finding.tone]].join(' · '),
  ]))
  const titles = new Map([...left.result.findings, ...right.result.findings].map(finding => [finding.id, finding.title]))

  const versionRows = (run: Snapshot) => new Map<string, string>([
    ['线位版本', run.lineVersionId ?? 'LV-001'],
    ['线位指纹', run.lineHash ?? '—'],
    ['收束方向', run.direction ? `${run.direction.code} · ${run.direction.label}（均角 ${run.direction.angle}°）` : '未分组'],
    ['演算状态', run.status === 'voided' ? '已作废（线位更新后未重算）' : '有效'],
    ['输入线组', `${run.inputIds?.length ?? run.inputs.length} 条`],
  ])

  function coordinateRows(run: Snapshot): Map<string, string> {
    const map = new Map<string, string>()
    for (const line of run.inputLines ?? []) {
      for (const field of geometryFields) {
        map.set(`${line.name}（${line.id}）· ${field.label}`, String(line.values[field.key] ?? ''))
      }
    }
    return map
  }

  const inputNames = (run: Snapshot) => new Map(run.inputs.map(name => [name, '已选']))

  return [
    { title: '校稿版本与方向', rows: rows(versionRows(left), versionRows(right)) },
    { title: '方案参数', rows: rows(parameters(left.parameters), parameters(right.parameters), fieldLabels) },
    { title: '线位坐标对照（演算冻结输入）', rows: rows(coordinateRows(left), coordinateRows(right)) },
    { title: '结果指标', rows: rows(metrics(left), metrics(right)) },
    { title: '逐项发现与回稿线', rows: rows(findings(left), findings(right), titles) },
    { title: '参与演算的记录', rows: rows(inputNames(left), inputNames(right)) },
  ]
})
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[4]" hint="选择同一收束方向下的两份线组演算，核对线位版本、改过的坐标、参数、指标与回稿发现。" />
    <section v-if="!baseline || !candidate" class="empty">
      至少保存两份演算才能对照。<RouterLink class="app-link" to="/workbench">返回{{ meta.modules[2] }}</RouterLink>
    </section>
    <template v-else>
      <section class="panel comparison-controls">
        <div class="form-grid">
          <label class="field"><span>基准演算（通常为旧线位版本）</span><select v-model="baselineId">
            <option v-for="(run, index) in app.state.runs" :key="run.id" :value="run.id" :disabled="run.id === candidateId">
              {{ runOptionLabel(run, index) }}
            </option>
          </select></label>
          <label class="field"><span>比较演算（通常为新线位版本）</span><select v-model="candidateId">
            <option v-for="(run, index) in app.state.runs" :key="run.id" :value="run.id" :disabled="run.id === baselineId">
              {{ runOptionLabel(run, index) }}
            </option>
          </select></label>
        </div>
        <div class="actions">
          <AppButton @click="[baselineId, candidateId] = [candidateId, baselineId]">交换演算</AppButton>
          <label><input v-model="changesOnly" type="checkbox" /> 仅显示差异</label>
        </div>
      </section>
      <div class="form-grid comparison-summaries">
        <section class="panel" data-testid="baseline-result"><small>基准结论 · {{ baseline.lineVersionId }}</small><h2>{{ baseline.result.headline }}</h2></section>
        <section class="panel" data-testid="candidate-result"><small>比较结论 · {{ candidate.lineVersionId }}</small><h2>{{ candidate.result.headline }}</h2></section>
      </div>
      <section v-for="group in groups" :key="group.title" class="panel comparison-group">
        <h2>{{ group.title }}</h2>
        <p v-if="!group.rows.length">{{ changesOnly ? '此处没有差异。' : '此处没有数据。' }}</p>
        <table v-else>
          <thead><tr><th scope="col">项目</th><th scope="col">基准</th><th scope="col">比较</th></tr></thead>
          <tbody>
            <tr v-for="row in group.rows" :key="row.key">
              <th scope="row">{{ row.label }} <StatusPill v-if="row.changed" tone="warn">有差异</StatusPill></th>
              <td>{{ row.before ?? '未记录' }}</td><td>{{ row.after ?? '未记录' }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </main>
</template>
