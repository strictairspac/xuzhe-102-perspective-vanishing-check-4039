<script setup lang="ts">
import { computed } from 'vue'
import { rowTime } from '../core/workspace'
import type { Handoff } from '../core/types'

const props = defineProps<{ handoff: Handoff }>()
const sheet = computed(() => props.handoff.sheet)

function valueText(value: string | number | null | undefined) {
  return value === null || value === undefined || value === '' ? '—' : String(value)
}
function kindLabel(kind: string) {
  return kind === 'add' ? '新增' : kind === 'remove' ? '删除' : '修改'
}
function versionCode(seq: number | null) {
  return seq === null ? '—' : `LV-${String(seq).padStart(3, '0')}`
}
</script>

<template>
  <article v-if="sheet" class="sheet-certificate" data-testid="sheet-certificate">
    <header class="sheet-head">
      <div>
        <span class="sheet-kicker">校稿单 · 签发快照</span>
        <h2 data-testid="sheet-id">{{ sheet.id }}</h2>
      </div>
      <StatusPill tone="good">已签发</StatusPill>
    </header>

    <div v-if="handoff.supersededBy" class="sheet-superseded" data-testid="sheet-superseded">
      本单的线位版本已被新校稿单 <strong>{{ handoff.supersededBy }}</strong> 接续；本单内容仍为签发时快照，仅供留档对照。
    </div>

    <dl class="sheet-meta">
      <div><dt>签发时间</dt><dd>{{ rowTime(sheet.at) }}</dd></div>
      <div><dt>签发身份</dt><dd>复核员（讲师）</dd></div>
      <div><dt>收束方向</dt><dd>{{ sheet.direction ? `${sheet.direction.code} · ${sheet.direction.label}（均角 ${sheet.direction.angle}°）` : '未分组线组' }}</dd></div>
      <div><dt>签发说明</dt><dd>{{ sheet.note || '—' }}</dd></div>
    </dl>

    <section class="sheet-version" data-testid="sheet-version">
      <h3>沿用的线位版本</h3>
      <p class="version-statement">{{ sheet.lineage.versionStatement }}</p>
      <div class="version-tags">
        <StatusPill tone="good" data-testid="sheet-version-id">{{ sheet.lineVersionId }}</StatusPill>
        <code>指纹 {{ sheet.lineHash }}</code>
        <small>签发时冻结 {{ sheet.lines.length }} 条线位与完整演算结论</small>
      </div>
    </section>

    <section class="sheet-conclusion" data-testid="sheet-conclusion">
      <h3>签发时结论（冻结）</h3>
      <strong class="conclusion-headline">{{ sheet.run.result.headline }}</strong>
      <p>{{ sheet.run.result.summary }}</p>
      <ul v-if="sheet.run.result.returnLines?.length" class="sheet-return-list">
        <li v-for="line in sheet.run.result.returnLines" :key="line.id">
          <StatusPill tone="warn">回稿</StatusPill>
          <span>{{ line.name }} <code>{{ line.id }}</code> · 偏差 {{ line.distance.toFixed(2) }} px（容差 {{ line.limit }} px）</span>
        </li>
      </ul>
    </section>

    <section class="sheet-changes" data-testid="sheet-changes">
      <h3>本次复核相对旧单改过的线</h3>
      <p v-if="!sheet.lineage.changes.length" class="muted">
        自前序校稿单以来线位坐标没有变更；本单对应同一线位版本下的不同线组演算。
      </p>
      <div v-else class="table-scroll">
        <table aria-label="线位改动明细">
          <thead><tr><th scope="col">延线</th><th scope="col">字段</th><th scope="col">旧值</th><th scope="col"></th><th scope="col">新值</th></tr></thead>
          <tbody>
            <tr v-for="(change, index) in sheet.lineage.changes" :key="`${change.itemId}-${change.field}-${index}`"
              :data-testid="`sheet-change-${change.itemId}-${change.field}`">
              <th scope="row">{{ change.name }} <code>{{ change.itemId }}</code></th>
              <td>{{ change.fieldLabel }} <StatusPill :tone="change.kind === 'geometry' ? 'warn' : 'neutral'">{{ kindLabel(change.kind) }}</StatusPill></td>
              <td class="num old">{{ valueText(change.before) }}</td>
              <td aria-hidden="true">→</td>
              <td class="num new">{{ valueText(change.after) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="changed-names">涉及延线：{{ sheet.lineage.changedNames.join('、') || '无' }}</p>
    </section>

    <section class="sheet-reason" data-testid="sheet-lineage-reason">
      <h3>旧单为何不能用于这次复核</h3>
      <p>{{ sheet.lineage.reason }}</p>
      <p v-if="sheet.lineage.previousSheetId" class="previous-ref">
        前序校稿单：{{ sheet.lineage.previousSheetId }}（线位版本 {{ versionCode(sheet.lineage.previousVersionSeq) }}）
      </p>
    </section>
  </article>
</template>
