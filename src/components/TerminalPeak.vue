<script setup lang="ts">
import { ChevronDown, ChevronRight } from '@lucide/vue'
import type { TerminalEntryView } from '../composables/terminal-presentation'

defineProps<{
  entry?: TerminalEntryView
  path: string
  panelId: string
  description?: string
  collapsed: ReadonlySet<number>
  busy: boolean
}>()
const emit = defineEmits<{
  mousedown: [MouseEvent]
  toggle: [MouseEvent, TerminalEntryView?]
}>()
</script>

<template>
  <button
    type="button"
    class="terminal-link peak-toggle"
    :aria-label="'Peak ' + path"
    :aria-controls="panelId"
    :aria-describedby="description"
    :aria-expanded="Boolean(entry && !collapsed.has(entry.id))"
    :aria-disabled="busy || undefined"
    @mousedown="emit('mousedown', $event)"
    @click="emit('toggle', $event, entry)"
  >
    <ChevronDown v-if="entry && !collapsed.has(entry.id)" aria-hidden="true" />
    <ChevronRight v-else aria-hidden="true" />
    <span>Peak</span>
  </button>
  <div v-show="entry && !collapsed.has(entry.id)" :id="panelId" class="peak-panel">
    <slot v-if="entry" :entry="entry" />
  </div>
</template>

<style scoped>
.peak-toggle {
  --icon-size: 13px;
  display: inline-grid;
  grid-column: 4;
  grid-auto-flow: column;
  align-items: baseline;
  align-content: center;
  gap: 2px;
  margin-inline-start: 0;
  color: var(--accent);
  font-size: var(--transcript-meta-size, 12px);
  text-decoration: none;
  white-space: nowrap;
}
.peak-toggle svg {
  align-self: center;
}
.peak-toggle[aria-expanded='true'] {
  background: var(--raised);
}
.peak-panel {
  grid-column: 1 / -1;
  min-inline-size: 0;
  margin-block-end: var(--space-1);
  margin-inline-start: 6px;
  padding: var(--space-1) var(--space-2) 6px;
  border-inline-start: 1px solid var(--control);
  background: var(--inset);
}
</style>
