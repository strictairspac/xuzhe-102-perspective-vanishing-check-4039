<script setup lang="ts">
import { computed, ref } from 'vue'
import { rowTime } from '../core/workspace'
import { fieldLabel } from '../core/versioning'
import type { LineVersion } from '../core/types'

const props = defineProps<{ versions: LineVersion[] }>()
const open = ref(false)
const currentVersion = computed<LineVersion | undefined>(() => props.versions[props.versions.length - 1])
function valueText(value: string | number | null | undefined) {
  return value === null || value === undefined || value === '' ? '—' : String(value)
}
function changeKindLabel(kind: string) {
  return kind === 'add' ? '新增' : kind === 'remove' ? '删除' : '修改'
}
</script>

<template>
  <section class="version-bar panel" data-testid="line-version-bar" aria-label="线位版本">
    <div class="version-current">
      <span class="version-badge">线位版本</span>
      <strong class="version-id" data-testid="current-version-id">{{ currentVersion?.id ?? 'LV-001' }}</strong>
      <code class="version-hash" data-testid="current-version-hash">{{ currentVersion?.hash ?? '--------' }}</code>
      <small>{{ currentVersion ? rowTime(currentVersion.at) : '' }} · {{ currentVersion?.changes.length ? `${currentVersion.changes.length} 处坐标改动` : '初始基线' }}</small>
    </div>
    <div class="version-actions">
      <AppButton class="small-button" @click="open = true" data-testid="open-version-ledger">查看线位改动（{{ versions.length }} 版）</AppButton>
      <RouterLink class="app-link" to="/records">去录入/改线</RouterLink>
    </div>

    <div v-if="open" class="edit-layer" @keydown.esc="open = false">
      <section class="edit-sheet version-sheet" role="dialog" aria-modal="true" aria-labelledby="version-ledger-title">
        <div class="editor-title">
          <h2 id="version-ledger-title">线位版本台账</h2>
          <AppButton @click="open = false">关闭</AppButton>
        </div>
        <p class="version-ledger-hint">坐标字段 x1 / y1 / x2 / y2 每次保存都会追加一个新版本；旧版本与已签发校稿单永久保留。</p>
        <div class="version-list">
          <article v-for="version in [...versions].reverse()" :key="version.seq" class="version-entry"
            :class="{ current: version.seq === currentVersion?.seq }" :data-testid="`version-${version.seq}`">
            <header>
              <strong>{{ version.id }}</strong>
              <code>{{ version.hash }}</code>
              <small>{{ rowTime(version.at) }}</small>
              <StatusPill v-if="version.seq === currentVersion?.seq" tone="good">当前版本</StatusPill>
              <StatusPill v-else tone="neutral">历史版本</StatusPill>
            </header>
            <p>{{ version.summary }}</p>
            <table v-if="version.changes.length" class="change-table" data-testid="version-change-table">
              <thead><tr><th>延线</th><th>字段</th><th>原值</th><th></th><th>新值</th></tr></thead>
              <tbody>
                <tr v-for="(change, index) in version.changes" :key="`${change.itemId}-${change.field}-${index}`">
                  <th scope="row">{{ change.name }} <code>{{ change.itemId }}</code></th>
                  <td>{{ change.fieldLabel || fieldLabel(change.field) }}<StatusPill class="change-kind" :tone="change.kind === 'geometry' ? 'warn' : 'neutral'">{{ changeKindLabel(change.kind) }}</StatusPill></td>
                  <td class="num old">{{ valueText(change.before) }}</td>
                  <td aria-hidden="true">→</td>
                  <td class="num new">{{ valueText(change.after) }}</td>
                </tr>
              </tbody>
            </table>
            <p v-else class="muted">初始装载的样例线位，尚无字段改动。</p>
          </article>
        </div>
      </section>
    </div>
  </section>
</template>
