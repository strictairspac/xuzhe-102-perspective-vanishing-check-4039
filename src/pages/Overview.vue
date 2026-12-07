<script setup lang="ts">
import { computed } from 'vue'
import { meta } from '../core/workspace'
import { organizeDirections } from '../domain/directions'
import { scenarios } from '../domain/controls'
import { useWorkspace } from '../store'
import PlotPanel from '../components/PlotPanel.vue'

const app = useWorkspace()
const board = computed(() => organizeDirections(app.state.items, scenarios[0].values))
const heroGroup = computed(() =>
  board.value.groups.find(group => group.returnLines.length > 0)
  ?? board.value.groups.find(group => group.result)
  ?? board.value.groups[0])
const heroPlot = computed(() => heroGroup.value?.result?.plot ?? board.value.groups[0]?.result?.plot)
const voidCount = computed(() => app.state.runs.filter(run => run.status === 'voided').length)
</script>

<template>
  <main>
    <section class="hero">
      <div class="hero-copy">
        <span class="hero-kicker">{{ meta.direction }}</span>
        <h1>{{ meta.title.split('·').at(-1) }}</h1><p>{{ meta.intro }}</p>
        <div class="actions"><RouterLink class="app-link" to="/workbench">{{ meta.modules[2] }} →</RouterLink><RouterLink to="/records">{{ meta.modules[1] }}</RouterLink></div>
      </div>
      <div class="hero-figure"><PlotPanel v-if="heroPlot" :plot="heroPlot" /><p v-else class="muted">暂无足够线位绘制延线图。</p></div>
    </section>
    <div class="overview-grid">
      <section class="panel"><h2>本次外景复核要点</h2><p>{{ meta.scenario }}</p>
        <ol class="inline-list">
          <li>把屋檐、窗框、石栏的同向延线按统一画框录入，短线混入时由工作台按长度门槛排除。</li>
          <li>按收束方向聚类，逐组拟合消失点；超过正交容差的笔列为「回稿线」，回到原稿复核。</li>
          <li>同一方向可保留多份不同线组演算，在演算对照中核对参数、坐标与结论差异。</li>
          <li>线位坐标更新即发布新版本，未签发演算作废重算；讲师签发的校稿单冻结线位与结论，重试签发不重复开单。</li>
        </ol>
      </section>
      <section class="panel"><h2>工作区进度</h2>
        <p>{{ app.state.items.length }} 条延线 · {{ app.state.lineVersions.length }} 个线位版本 · {{ app.state.runs.length }} 份演算<template v-if="voidCount">（{{ voidCount }} 份已作废）</template> · {{ app.state.handoffs.length }} 份校稿单</p>
        <div class="actions">
          <RouterLink class="app-link" to="/workbench">打开{{ meta.modules[2] }}</RouterLink>
          <RouterLink class="app-link" to="/handoff">查看{{ meta.modules[3] }}</RouterLink>
        </div>
      </section>
    </div>
  </main>
</template>
