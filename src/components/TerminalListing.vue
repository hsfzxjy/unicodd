<script setup lang="ts">
import { useId } from 'vue'
import TerminalListingItems from './TerminalListingItems.vue'
import type { Action, Output, Session } from '../lib/runtime'

defineProps<{
  row: Extract<Output, { kind: 'listing' }>
  closeout?: 'mail' | 'case'
  activity: Pick<Session, 'updatedLevels' | 'visitedHosts' | 'readMail' | 'readResources'>
  prompt: string
  connected: boolean
  busy: boolean
}>()
const emit = defineEmits<{ action: [Action] }>()
const listId = useId()
</script>

<template>
  <div class="terminal-list" :data-closeout="closeout" tabindex="-1">
    <p :id="listId" class="transcript-label">
      <code v-if="row.path"
        ><bdi>{{ row.path }}</bdi></code
      >
      <bdi v-else>{{ row.title ?? 'Known hosts' }}</bdi>
    </p>
    <p v-if="!row.links.length" class="transcript-detail">{{ row.empty ?? 'Empty directory.' }}</p>
    <TerminalListingItems
      v-else
      :links="row.links"
      :labelled-by="listId"
      :tree="row.path !== undefined"
      :closeout="closeout"
      :activity="activity"
      :prompt="prompt"
      :connected="connected"
      :busy="busy"
      @action="emit('action', $event)"
    >
      <template #peak="binding">
        <slot name="peak" v-bind="binding" />
      </template>
    </TerminalListingItems>
  </div>
</template>

<style scoped>
.terminal-list {
  margin-top: 3px;
}
.terminal-list[data-closeout] {
  max-inline-size: 48rem;
  margin-block-start: 0;
  padding-inline-start: calc(4px + var(--space-3));
}
.terminal-list[data-closeout='mail'] {
  border-block-start: 1px solid #62584a;
  padding-block-start: var(--space-1);
}
.terminal-list[data-closeout='case'] {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 var(--space-2);
}
[data-closeout='case'] > .transcript-label {
  flex: none;
}
@media (max-width: 830px) {
  .terminal-list[data-closeout] {
    padding-inline-start: calc(4px + var(--space-2));
  }
}
</style>
