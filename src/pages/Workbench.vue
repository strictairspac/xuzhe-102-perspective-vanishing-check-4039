<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, rowTime } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import { organizeDirections, groupCheckedIds, type DirectionGroup } from '../domain/directions'
import { useWorkspace, workspace } from '../store'
import FieldInput from '../components/FieldInput.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'
import LineVersionBar from '../components/LineVersionBar.vue'
import DirectionBoard from '../components/DirectionBoard.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const error = ref('')
const viewRunId = ref('')
const activeCode = ref('')
/** 每个方向卡内勾选的线组；缺省表示该方向全部达标线。 */
const checks = ref<Record<string, string[]>>({})

const board = computed(() => organizeDirections(app.state.items, values.value))
const viewRun = computed(() => app.state.runs.find(run => run.id === viewRunId.value) ?? app.state.runs[0])
const activeGroup = computed<DirectionGroup | undefined>(() =>
  board.value.groups.find(group => group.code === activeCode.value)
  ?? board.value.groups.find(group => group.returnLines.length > 0)
  ?? board.value.groups[0])

function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
}
function onToggleMember(code: string, id: string) {
  const group = board.value.groups.find(item => item.code === code)
  if (!group) return
  const current = groupCheckedIds(group, checks.value)
  const next = current.includes(id) ? current.filter(value => value !== id) : [...current, id]
  checks.value = { ...checks.value, [code]: next }
}
function runCode(code: string) {
  activeCode.value = code
  const group = board.value.groups.find(item => item.code === code)
  if (!group) return
  error.value = ''
  const ids = groupCheckedIds(group, checks.value)
  if (ids.length < 2) {
    error.value = `「${group.label}」勾选的有效线少于两条，无法拟合消失点。`
    return
  }
  const resultError = workspace.run(values.value, scenarios[scenarioIndex.value].name, ids, group.ref)
  if (resultError) {
    error.value = resultError
    return
  }
  viewRunId.value = app.state.runs[0].id
}
function submitActive() {
  if (activeGroup.value) runCode(activeGroup.value.code)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="外景复核：按收束方向整理屋檐、窗框与石栏延线，排除短线后逐组给出消失点与回稿线；同一方向可保存多份不同线组演算。">
      <div class="actions">
        <RouterLink v-if="app.state.runs.length >= 2" class="app-link" to="/compare">{{ meta.modules[4] }}</RouterLink>
        <RouterLink v-if="viewRun" class="app-link" to="/handoff">{{ meta.modules[3] }} →</RouterLink>
      </div>
    </SectionHead>

    <LineVersionBar :versions="app.state.lineVersions" />

    <div class="work-grid work-grid-board">
      <form class="panel fit-form" novalidate @submit.prevent="submitActive" data-testid="fit-form">
        <h2>演算方案</h2>
        <ScenarioPicker :active="scenarioIndex" @choose="choose" />
        <div class="form-grid compact">
          <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <p class="form-note">参数实时作用于右侧方向整理。点击方向卡可切换当前方向，勾选其中线构成「不同线组」；主按钮保存当前方向勾选线组的演算。</p>
        <div class="actions">
          <AppButton primary type="submit" data-testid="run-fit" :disabled="app.state.role === 'reader'">{{ meta.action }}</AppButton>
        </div>
        <p v-if="error" class="feedback" role="alert" data-testid="workbench-error">{{ error }}</p>
        <p v-if="app.state.role === 'reader'" class="hint">访客身份仅可查看整理结果，不能保存演算或签发。</p>
        <RouterLink class="app-link records-link" to="/records">维护延线坐标与线位版本 →</RouterLink>
      </form>

      <div class="board-column">
        <DirectionBoard
          :report="board"
          :parameters="values"
          :checks="checks"
          :active-code="activeGroup?.code ?? ''"
          :runs="app.state.runs"
          :handoffs="app.state.handoffs"
          :view-run-id="viewRun?.id ?? ''"
          @toggle-member="onToggleMember"
          @activate="activeCode = $event"
          @run-group="runCode"
          @view-run="viewRunId = $event"
        />

        <section v-if="viewRun" class="panel run-inspector" data-testid="run-inspector">
          <header class="inspector-head">
            <h2>已保存演算 · {{ viewRun.scenario }}</h2>
            <div class="inspector-badges">
              <StatusPill :tone="viewRun.status === 'voided' ? 'warn' : 'good'" data-testid="run-status">
                {{ viewRun.status === 'voided' ? '已作废' : '有效' }}
              </StatusPill>
              <StatusPill v-if="viewRun.direction" tone="neutral">{{ viewRun.direction.code }} · {{ viewRun.direction.label }}</StatusPill>
              <StatusPill tone="neutral" data-testid="run-version">{{ viewRun.lineVersionId ?? 'LV-001' }}</StatusPill>
            </div>
          </header>
          <div v-if="viewRun.status === 'voided'" class="void-banner" data-testid="run-void-banner" role="alert">
            <strong>未签发演算已作废：</strong>{{ viewRun.voidReason }}
            <RouterLink class="app-link" to="/workbench">请在上方方向卡调整线组并重新拟合 →</RouterLink>
          </div>
          <p class="inspector-time">{{ rowTime(viewRun.at) }} · {{ viewRun.inputIds?.length ?? viewRun.inputs.length }} 条输入线 · 参数 {{ viewRun.parameters.limit }}px / 短线门槛 {{ viewRun.parameters.minimum }}px / 角容差 {{ viewRun.parameters.angle ?? '—' }}°</p>
          <ResultPanel :result="viewRun.result" />
          <div class="actions action-row">
            <RouterLink class="app-link" to="/handoff">前往{{ meta.modules[3] }}签发校稿单 →</RouterLink>
            <RouterLink v-if="app.state.runs.length >= 2" class="app-link" to="/compare">对照同方向多份线组演算 →</RouterLink>
          </div>
        </section>

        <section v-else class="panel">
          <h2>等待演算</h2>
          <p>右侧已按当前线位实时完成方向整理、短线排除与消失点拟合。选择一个收束方向、勾选线组后，点击「{{ meta.action }}」保存演算；同一方向可反复调整线组，留下多份演算供对照与签发。</p>
        </section>
      </div>
    </div>
  </main>
</template>
