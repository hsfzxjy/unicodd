<script setup lang="ts">
import { ChevronRight, FileText, Folder, Mail, MailOpen, Server } from '@lucide/vue'
import { computed, useId } from 'vue'
import { linkStatus, type Action, type Link, type Session } from '../lib/runtime'

const props = defineProps<{
  links: Link[]
  labelledBy: string
  closeout?: 'mail' | 'case'
  tree?: boolean
  branch?: boolean
  activity: Pick<Session, 'updatedLevels' | 'visitedHosts' | 'readMail' | 'readResources'>
  prompt: string
  connected: boolean
  busy: boolean
}>()
defineSlots<{
  peak(props: {
    action: Extract<Action, { type: 'cat' }>
    panelId: string
    description?: string
  }): unknown
}>()
const emit = defineEmits<{ action: [Action] }>()
const listId = useId()
const links = computed(() =>
  props.links.map((link) => {
    const level =
      link.action.type === 'scenario'
        ? link.action.id
        : link.tracking?.kind === 'host'
          ? link.tracking.key.split('/')[0]
          : undefined
    const updated = level !== undefined && props.activity.updatedLevels.includes(level)
    const status =
      (updated ? 'Update' : linkStatus(link, props.activity)) ??
      (link.tracking?.kind === 'host' ? 'Visited' : undefined)
    const mail = link.tracking?.kind === 'mail' || link.resourceType === 'mail'
    const icon = mail ? (status === 'Unread' ? Mail : MailOpen) : listingIcon(link.action)
    const highlight = status === 'New' || (mail && status === 'Unread')
    return { ...link, status, icon, highlight }
  }),
)

function listingIcon(action: Action) {
  switch (action.type) {
    case 'connect':
      return Server
    case 'ls':
    case 'scenario':
      return Folder
    case 'cat':
      return FileText
    default:
      return ChevronRight
  }
}
</script>

<template>
  <ul
    class="transcript-list"
    role="list"
    :aria-labelledby="labelledBy"
    :data-closeout="closeout"
    :data-tree="tree || undefined"
    :data-branch="branch || undefined"
  >
    <li
      v-for="(link, index) in links"
      :key="index"
      class="transcript-list-row"
      :class="{ 'listing-unseen': link.highlight }"
      :data-status="link.status"
      :data-tracking="link.tracking?.kind"
    >
      <button
        :id="listId + '-' + index"
        type="button"
        class="terminal-link listing-link"
        :class="{
          'listing-title': link.tracking?.kind === 'mail' || link.action.type === 'scenario',
        }"
        :aria-describedby="
          [
            link.detail && listId + '-' + index + '-detail',
            link.status && listId + '-' + index + '-status',
          ]
            .filter(Boolean)
            .join(' ') || undefined
        "
        :aria-disabled="busy || undefined"
        :disabled="link.action.type === 'connect' && connected && link.action.host === prompt"
        @click="emit('action', link.action)"
      >
        <span class="listing-icon" aria-hidden="true"><component :is="link.icon" /></span>
        <bdi>{{ link.label }}</bdi>
      </button>
      <span
        v-if="link.detail || link.status"
        :id="listId + '-' + index + '-detail'"
        class="listing-detail"
      >
        <bdi v-if="link.detail">{{ link.detail }}</bdi>
      </span>
      <span
        :id="listId + '-' + index + '-status'"
        class="listing-status"
        :class="{ 'update-sign': link.status === 'Update' }"
        >{{ link.status }}</span
      >
      <slot
        v-if="tree && link.action.type === 'cat'"
        name="peak"
        :action="link.action"
        :panel-id="listId + '-' + index + '-peak'"
        :description="link.status ? listId + '-' + index + '-status' : undefined"
      />
      <TerminalListingItems
        v-if="link.children?.length"
        v-bind="props"
        :links="link.children"
        :labelled-by="listId + '-' + index"
        branch
        @action="emit('action', $event)"
      >
        <template #peak="binding">
          <slot name="peak" v-bind="binding" />
        </template>
      </TerminalListingItems>
    </li>
  </ul>
</template>

<style scoped>
.listing-link {
  display: inline-flex;
  align-items: center;
  justify-self: start;
  gap: var(--space-2);
  min-width: 0;
  margin-inline-start: 0;
  color: var(--text);
  text-align: start;
  text-decoration: none;
}
.listing-link:only-child {
  grid-column: 1 / -1;
}
.listing-link bdi {
  min-width: 0;
  text-decoration: underline;
  text-decoration-color: var(--muted);
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
}
.listing-title {
  font-weight: 600;
}
.listing-icon {
  --icon-size: 13px;
  position: relative;
  flex: none;
  color: var(--muted);
}
.listing-detail {
  color: var(--muted);
  font-size: var(--transcript-meta-size, 12px);
}
.listing-status {
  display: block;
  padding-right: var(--space-2);
  font-size: var(--transcript-meta-size, 12px);
  font-family: var(--sans);
  white-space: nowrap;
}
.listing-unseen {
  --unseen-surface: #1d302b;
  background: var(--unseen-surface);
}
.listing-unseen :is(.listing-link, .listing-status, .listing-icon) {
  color: var(--accent);
  font-weight: 700;
}
.transcript-list-row[data-status='New'] .listing-icon::after {
  position: absolute;
  inset-block-start: 1px;
  inset-inline-end: -2px;
  width: 6px;
  height: 6px;
  border: 1px solid var(--unseen-surface);
  border-radius: 50%;
  background: var(--accent);
  content: '';
}
.transcript-list-row[data-tracking='resource'][data-status='Unread'] .listing-link {
  font-weight: 650;
}
.transcript-list[data-closeout='mail'] {
  --list-label-width: 60%;
}
[data-closeout='mail'] .listing-title {
  font-weight: 700;
}
.transcript-list[data-closeout='case'] {
  flex: 1 1 24ch;
}
.transcript-list[data-tree] {
  grid-template-columns: minmax(0, 1fr) max-content max-content max-content;
}
[data-tree] > .transcript-list-row > .listing-link {
  display: inline-grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: baseline;
  align-content: center;
}
[data-tree] > .transcript-list-row > .listing-link > .listing-icon {
  align-self: center;
}
[data-tree] > .transcript-list-row > .listing-status {
  grid-column: 3;
}
[data-tree] > .transcript-list-row + .transcript-list-row {
  box-shadow: none;
}
.transcript-list[data-branch] {
  --branch-indent: 12px;
  grid-column: 1 / -1;
  margin-inline-start: 8px;
  padding-inline-start: var(--branch-indent);
  border-inline-start: 1px solid var(--line);
}
[data-branch] > .transcript-list-row > .listing-link {
  position: relative;
}
[data-branch] > .transcript-list-row > .listing-link::before {
  position: absolute;
  inset-block-start: 50%;
  inset-inline-end: 100%;
  inline-size: var(--branch-indent);
  border-block-start: 1px solid var(--line);
  content: '';
}
@media (max-width: 600px) {
  .transcript-list:not([data-tree]) {
    grid-template-columns: minmax(0, 1fr);
  }
  .transcript-list:not([data-tree]) > .transcript-list-row {
    display: flex;
    flex-wrap: wrap;
    column-gap: var(--space-2);
  }
  .listing-detail {
    flex: 1 1 12ch;
  }
  .transcript-list[data-closeout='mail'],
  .transcript-list[data-closeout='mail'] > .transcript-list-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content;
  }
  [data-closeout='mail'] .listing-detail {
    grid-row: 2;
    padding-inline-start: calc(13px + var(--space-2));
    padding-block-end: 3px;
  }
  [data-closeout='mail'] .listing-status {
    grid-column: 2;
    grid-row: 1;
  }
}
</style>
