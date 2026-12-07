<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'
import SheetCertificate from '../components/SheetCertificate.vue'
import type { Handoff, Snapshot } from '../core/types'

const app = useWorkspace()
const selectedRunId = ref('')
const note = ref('')
const error = ref('')
const info = ref('')
const signing = ref(false)

const run = computed<Snapshot | undefined>(() => app.state.runs.find(row => row.id === selectedRunId.value) ?? app.state.runs[0])
const handoffByRun = computed(() => new Map(app.state.handoffs.map(item => [item.runId, item])))
const handoff = computed<Handoff | undefined>(() => run.value ? handoffByRun.value.get(run.value.id) : undefined)

function chooseRun(id: string) {
  selectedRunId.value = id
  note.value = ''
  error.value = ''
  info.value = ''
}
function chooseSheet(item: Handoff) {
  chooseRun(item.runId)
}
function sign() {
  if (!run.value || signing.value) return
  signing.value = true
  error.value = ''
  info.value = ''
  // 同步提交；signing 守卫防止双击并发开具第二份单。
  const receipt = workspace.issueSheet(run.value.id, note.value)
  signing.value = false
  if (receipt.error) {
    error.value = receipt.error
    return
  }
  note.value = ''
  if (receipt.duplicated && receipt.handoff) {
    info.value = `校稿单 ${receipt.handoff.id} 已存在，讲师重试签发未新增第二份校稿单。`
  }
}
function exportCurrent() {
  if (run.value && handoff.value) exportHandoff(run.value, handoff.value)
}
function runLabel(row: Snapshot, index: number) {
  const order = app.state.runs.length - index
  return `第 ${order} 次 · ${row.scenario}${row.direction ? ` · ${row.direction.code} ${row.direction.label}` : ''} · ${row.lineVersionId ?? 'LV-001'}`
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="复核员检查线位版本与演算结论后签发；校稿单冻结签发时的线位和结论，线位更新后旧演算作废重算，重试签发不重复开单。" />
    <div v-if="run" class="work-grid handoff-grid">
      <div class="result-stack handoff-stack">
        <section class="panel">
          <h2>演算历史（按方向与线位版本）</h2>
          <div class="run-list" data-testid="run-history">
            <button v-for="(row, index) in app.state.runs" :key="row.id" class="run-choice"
              :aria-pressed="run.id === row.id" :data-testid="`run-choice-${row.id}`" @click="chooseRun(row.id)">
              <strong>{{ runLabel(row, index) }}</strong>
              <small>{{ rowTime(row.at) }} · {{ row.inputIds?.length ?? row.inputs.length }} 条输入线</small>
              <span class="run-badges">
                <StatusPill v-if="handoffByRun.get(row.id)" tone="good">校稿单 {{ handoffByRun.get(row.id)?.id }}</StatusPill>
                <StatusPill v-else-if="row.status === 'voided'" tone="warn">未签发 · 已作废</StatusPill>
                <StatusPill v-else tone="neutral">待签发 · {{ row.lineVersionId ?? 'LV-001' }}</StatusPill>
              </span>
            </button>
          </div>
          <p v-if="!app.state.runs.length" class="muted">还没有演算，先到工作台拟合消失点。</p>
          <RouterLink v-if="!app.state.runs.length" class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink>
        </section>

        <section class="panel" data-testid="sheet-ledger">
          <div class="actions"><h2>校稿单台账</h2><StatusPill :tone="app.state.handoffs.length ? 'good' : 'neutral'">{{ app.state.handoffs.length }} 份</StatusPill></div>
          <p v-if="!app.state.handoffs.length" class="muted">尚无签发记录。签发后的校稿单会永久保留签发时的线位版本与结论。</p>
          <div v-else class="sheet-ledger-list">
            <button v-for="item in app.state.handoffs" :key="item.id" type="button" class="ledger-row"
              :class="{ current: handoff?.id === item.id }" :data-testid="`ledger-${item.id}`" @click="chooseSheet(item)">
              <strong>{{ item.id }}</strong>
              <small>{{ item.sheet?.lineVersionId ?? 'LV-001' }} · {{ rowTime(item.at) }}</small>
              <span class="run-badges">
                <StatusPill v-if="item.supersededBy" tone="warn">已被 {{ item.supersededBy }} 接续</StatusPill>
                <StatusPill v-else tone="good">有效留档</StatusPill>
              </span>
            </button>
          </div>
        </section>

        <section class="panel sign-panel">
          <div class="actions">
            <h2>交接签发</h2>
            <StatusPill :tone="handoff ? 'good' : (run.status === 'voided' ? 'warn' : 'neutral')">
              {{ handoff ? '已签发' : run.status === 'voided' ? '演算已作废' : '待签发' }}
            </StatusPill>
          </div>

          <SheetCertificate v-if="handoff && handoff.sheet" :handoff="handoff" />

          <template v-else>
            <div v-if="run.status === 'voided'" class="void-banner" data-testid="handoff-void-banner" role="alert">
              <strong>不能签发作废演算。</strong>{{ run.voidReason }}
              <RouterLink class="app-link" to="/workbench">回工作台按当前线位重算 →</RouterLink>
            </div>
            <label class="field"><span>交接说明（写入校稿单）</span>
              <textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer' || run.status === 'voided'"
                placeholder="例如：D4 窗框·石栏方向，石栏压顶 102-5 偏差超差，已回原稿复核修正。" /></label>
            <div class="actions action-row">
              <AppButton primary data-testid="sign-button" :disabled="app.state.role !== 'reviewer' || run.status === 'voided' || signing"
                @click="sign">{{ meta.handoff }}</AppButton>
            </div>
            <p v-if="app.state.role !== 'reviewer'" class="hint">请切换到复核员（讲师）后签发；录入员与访客不能签发。</p>
          </template>

          <div v-if="handoff" class="actions action-row certificate-actions">
            <AppButton data-testid="retry-sign-button" :disabled="app.state.role !== 'reviewer' || signing" @click="sign">重试签发（不新开单）</AppButton>
            <AppButton :disabled="app.state.role === 'reader'" data-testid="export-button" @click="exportCurrent">导出签发凭证 JSON</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert" data-testid="sign-error">{{ error }}</p>
          <p v-if="info" class="sign-info" role="status" data-testid="sign-info">{{ info }}</p>
        </section>
      </div>

      <div class="handoff-result">
        <div v-if="handoff" class="frozen-note" data-testid="frozen-banner">
          右侧为该演算保存的结论快照；校稿单 {{ handoff.id }} 已冻结签发时的线位与结果，之后的线位更新不会改写本单。
        </div>
        <ResultPanel :result="run.result" />
        <p v-if="handoff?.sheet" class="muted export-hint">导出的 JSON 含完整校稿单、线位改动明细与版本血缘，可作为交接凭证。</p>
      </div>
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
