<script setup lang="ts">
import { computed } from 'vue'
import { numberLabel as format, rowTime } from '../core/workspace'
import { analyzeSelection, groupCheckedIds, type DirectionGroup, type DirectionReport } from '../domain/directions'
import { useWorkspace } from '../store'
import type { Handoff, Parameters, Result, Snapshot } from '../core/types'
import PlotPanel from './PlotPanel.vue'

const props = defineProps<{
  report: DirectionReport
  parameters: Parameters
  checks: Record<string, string[]>
  activeCode: string
  runs: Snapshot[]
  handoffs: Handoff[]
  viewRunId: string
}>()

const emit = defineEmits<{
  'toggle-member': [code: string, id: string]
  activate: [code: string]
  'run-group': [code: string]
  'view-run': [id: string]
}>()

const app = useWorkspace()
const signedRunIds = computed(() => new Set(props.handoffs.map(handoff => handoff.runId)))

function checkedIds(group: DirectionGroup): string[] {
  return groupCheckedIds(group, props.checks)
}
function checkedCount(group: DirectionGroup): number {
  return checkedIds(group).length
}
function isChecked(group: DirectionGroup, id: string): boolean {
  return checkedIds(group).includes(id)
}
function toggle(group: DirectionGroup, id: string) {
  emit('toggle-member', group.code, id)
}
function preview(group: DirectionGroup) {
  return analyzeSelection(group, checkedIds(group), props.parameters)
}
const previews = computed(() => {
  const map: Record<string, Result> = {}
  for (const group of props.report.groups) map[group.code] = preview(group)
  return map
})
/** 顶部回稿计数跟随各方向卡当前勾选线组的实时拟合结果，与卡片清单保持一致。 */
const visibleReturnCount = computed(() =>
  props.report.groups.reduce((sum, group) => sum + (previews.value[group.code]?.returnLines?.length ?? 0), 0))
function runsOf(group: DirectionGroup): Snapshot[] {
  return props.runs.filter(run => run.direction && (run.direction.code === group.code || run.direction.label === group.label))
}
function vpText(result: Result): string {
  return result.metrics.find(metric => metric.label === '消失点')?.value ?? '—'
}
function lengthText(value: number) {
  return format(value)
}
</script>

<template>
  <section class="direction-board panel" data-testid="direction-board" aria-label="按收束方向整理线位">
    <header class="board-head">
      <div>
        <h2>按收束方向整理线位</h2>
        <p>先剔除短于「最短有效描线」的混入短线，再按走向把屋檐、窗框、石栏延线归入各自收束方向；每组独立拟合消失点，超差笔列为回稿线。</p>
      </div>
      <dl class="board-summary" data-testid="board-summary">
        <div><dt>录入</dt><dd><strong>{{ report.totalInput }}</strong> 条</dd></div>
        <div class="sum-short"><dt>短线排除</dt><dd><strong data-testid="short-count">{{ report.shortLines.length }}</strong> 条</dd></div>
        <div><dt>收束方向</dt><dd><strong>{{ report.groups.length }}</strong> 组</dd></div>
        <div class="sum-return"><dt>回稿线</dt><dd><strong data-testid="return-count">{{ visibleReturnCount }}</strong> 条</dd></div>
      </dl>
    </header>

    <section v-if="report.shortLines.length" class="short-box" data-testid="short-lines" aria-label="已排除短线">
      <h3>已排除的短线（长度 &lt; {{ format(report.minimum) }} px，不参与拟合）</h3>
      <ul class="short-list">
        <li v-for="short in report.shortLines" :key="short.item.id" class="short-row" data-testid="short-line">
          <StatusPill tone="warn">短线排除</StatusPill>
          <div class="short-main"><strong>{{ short.item.name }}</strong> <code>{{ short.item.id }}</code>
            <small>{{ lengthText(short.length) }} px<span v-if="short.angle !== null"> · 走向 {{ format(short.angle) }}°</span></small>
          </div>
          <small v-if="short.nearestLabel" class="short-nearest">若纳入将归入 {{ short.nearestCode }} · {{ short.nearestLabel }}</small>
        </li>
      </ul>
    </section>

    <div class="direction-grid">
      <article
        v-for="group in report.groups"
        :key="`${group.code}:${group.members.map(member => member.item.id).join('-')}`"
        class="direction-card"
        :class="{ active: activeCode === group.code, 'has-return': group.returnLines.length > 0, stopped: group.status !== 'fitted' }"
        :data-testid="`direction-card-${group.code}`"
        :data-direction="group.label"
      >
        <header class="dir-head">
          <button type="button" class="dir-select" :aria-pressed="activeCode === group.code" @click="emit('activate', group.code)">
            <span class="dir-code">{{ group.code }}</span>
            <span class="dir-title">
              <strong>{{ group.label }}</strong>
              <small>均角 {{ format(group.angle) }}° · 角散差 {{ format(group.angleSpread) }}° · {{ group.members.length }} 条达标线</small>
            </span>
          </button>
          <StatusPill v-if="group.status !== 'fitted'" tone="neutral">停止拟合</StatusPill>
          <StatusPill v-else-if="group.returnLines.length" tone="warn" :data-testid="`group-return-pill-${group.code}`">{{ group.returnLines.length }} 条回稿线</StatusPill>
          <StatusPill v-else tone="good">容差内</StatusPill>
        </header>

        <ul class="member-list" aria-label="该方向参与线组">
          <li v-for="member in group.members" :key="member.item.id">
            <label class="member-row">
              <input type="checkbox" :checked="isChecked(group, member.item.id)"
                :aria-label="`${member.item.name} 参与线组`"
                @change="toggle(group, member.item.id)" />
              <span class="member-name">{{ member.item.name }} <code>{{ member.item.id }}</code></span>
              <span class="member-meta">{{ format(member.length) }}px · {{ format(member.angle) }}° · w{{ format(member.weight) }}</span>
            </label>
          </li>
        </ul>

        <template v-if="previews[group.code]">
          <div v-if="previews[group.code].returnLines !== undefined" class="dir-body">
            <div v-if="previews[group.code].headline.includes('无法可靠拟合')" class="dir-stop" data-testid="dir-stop">
              <StatusPill tone="neutral">停止拟合</StatusPill>
              <p>{{ group.reason ?? '勾选线组不足两条或走向近乎平行。' }}</p>
            </div>
            <template v-else>
              <div class="dir-vp" data-testid="dir-vp">
                <span>消失点</span>
                <strong>{{ vpText(previews[group.code]) }}</strong>
                <small>容差 {{ format(report.limit) }} px</small>
              </div>
              <PlotPanel :plot="previews[group.code].plot" />
              <div class="return-box" :data-testid="`return-lines-${group.code}`">
                <h4>回稿线（偏离超过容差，需回原稿复核）</h4>
                <p v-if="!previews[group.code].returnLines?.length" class="muted">当前勾选线组没有超差线。</p>
                <ul v-else class="return-list">
                  <li v-for="line in previews[group.code].returnLines" :key="line.id" class="return-row"
                    :data-testid="`return-line-${line.id}`">
                    <StatusPill tone="warn">回稿</StatusPill>
                    <div class="return-main">
                      <strong>{{ line.name }} <code>{{ line.id }}</code></strong>
                      <p>{{ line.reason }}<template v-if="line.note"> 原稿备注：{{ line.note }}</template></p>
                    </div>
                    <output>{{ format(line.distance) }}<small>px</small></output>
                  </li>
                </ul>
              </div>
            </template>
          </div>

          <footer class="dir-actions">
            <AppButton class="small-button" type="button" primary
              :disabled="app.state.role === 'reader' || checkedCount(group) < 2"
              :data-testid="`run-group-${group.code}`"
              @click="emit('run-group', group.code)">保存勾选线组演算</AppButton>
            <small v-if="checkedCount(group) < 2" class="warn-text">至少勾选两条线</small>
            <small v-else-if="app.state.role === 'reader'" class="muted">访客不能保存演算</small>
          </footer>

          <div v-if="runsOf(group).length" class="dir-runs" aria-label="同方向已有演算">
            <span class="dir-runs-label">同方向线组演算（{{ runsOf(group).length }}）：</span>
            <button v-for="run in runsOf(group).slice(0, 6)" :key="run.id" type="button" class="run-chip"
              :class="{ current: viewRunId === run.id }" :data-testid="`dir-run-${run.id}`"
              @click="emit('view-run', run.id)">
              <strong>{{ run.scenario }}</strong>
              <small>{{ run.lineVersionId ?? 'LV-001' }} · {{ rowTime(run.at) }}</small>
              <StatusPill v-if="run.status === 'voided'" tone="warn">作废</StatusPill>
              <StatusPill v-else-if="signedRunIds.has(run.id)" tone="good">已签发</StatusPill>
            </button>
          </div>
        </template>
      </article>
    </div>
  </section>
</template>
