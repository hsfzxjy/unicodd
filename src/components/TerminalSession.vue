<script setup lang="ts">
import { ArrowRight, Check, CircleDashed } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import LevelUpdates from './LevelUpdates.vue'
import {
  maximumTranscriptFontSize,
  minimumTranscriptFontSize,
} from '../composables/useTranscriptFontSize'
import type { CampaignProgress } from '../lib/campaign'
import type { ScenarioEntry } from '../lib/content'
import type { CaseProgress, createRuntime, Session } from '../lib/runtime'
import type { TerminalPanel } from '../lib/workspace'

const props = defineProps<{
  openPanel?: TerminalPanel
  fontSize: number
  session: Session
  hostStatus?: ReturnType<typeof createRuntime>['hostStatus']
  permissionLabel: string
  objective: string
  updatedDestinations: readonly ScenarioEntry[]
  goalStatus: string
  caseComplete: boolean
  caseProgress: CaseProgress
  caseProgressLabel: string
  campaignProgress: CampaignProgress
  campaignProgressLabel: string
  busy: boolean
}>()
const emit = defineEmits<{ restart: []; fontSize: [number]; scenario: [string] }>()
const casesRemaining = computed(
  () => props.campaignProgress.total - props.campaignProgress.completed,
)
const nextStep = computed(() => props.caseProgress.steps[props.caseProgress.nextIndex])
const lastStep = computed(
  () => props.caseProgress.nextIndex === props.caseProgress.steps.length - 1,
)
const progressPanel = ref<HTMLElement>()
watch(
  () => props.openPanel,
  (panel) => {
    if (panel === 'progress') progressPanel.value?.scrollTo(0, 0)
  },
  { flush: 'post' },
)
</script>

<template>
  <section
    :hidden="openPanel !== 'goal'"
    id="goal-details"
    class="title-panel"
    aria-labelledby="goal-heading"
    tabindex="0"
  >
    <div class="panel-heading">
      <h2 id="goal-heading">Goal</h2>
      <span class="panel-status" :class="{ reached: caseComplete }">{{ goalStatus }}</span>
    </div>
    <p class="objective" dir="auto">{{ objective }}</p>
    <p v-if="caseComplete && !session.completed" class="panel-note">
      You’ve finished this case. You can still run it again.
    </p>
    <LevelUpdates :levels="updatedDestinations" :busy="busy" @enter="emit('scenario', $event)" />
  </section>

  <section
    :hidden="openPanel !== 'session'"
    id="session-details"
    class="title-panel"
    aria-labelledby="session-heading"
    tabindex="0"
  >
    <div class="panel-heading">
      <h2 id="session-heading">Session</h2>
      <button
        type="button"
        class="restart-session"
        title="Clears this session’s transcript and drafts. Campaign progress and mail stay saved."
        :disabled="busy"
        @click="emit('restart')"
      >
        Restart session
      </button>
    </div>
    <dl class="session-details">
      <div>
        <dt>Location</dt>
        <dd>
          <bdi>{{ session.host?.id ?? 'Local console' }}</bdi>
        </dd>
      </div>
      <div>
        <dt>Signed in as</dt>
        <dd>
          <bdi>{{ session.identity.user }}</bdi>
        </dd>
      </div>
      <div>
        <dt>Permissions</dt>
        <dd>
          <bdi>{{ permissionLabel }}</bdi>
        </dd>
      </div>
    </dl>
  </section>

  <section
    :hidden="openPanel !== 'progress'"
    id="progress-details"
    ref="progressPanel"
    class="title-panel"
    aria-labelledby="progress-heading"
    tabindex="0"
  >
    <div class="panel-heading">
      <h2 id="progress-heading">Progress</h2>
      <p class="progress-count">{{ caseProgressLabel }}</p>
    </div>
    <progress
      class="progress-meter"
      :value="caseProgress.completed"
      :max="caseProgress.steps.length"
      aria-label="Case steps complete"
      :aria-valuetext="caseProgressLabel"
    ></progress>
    <p v-if="nextStep" class="case-next">
      <span class="panel-status">{{ lastStep ? 'Last step' : 'Next step' }}</span>
      <bdi>{{ nextStep.label }}</bdi>
      <span v-if="nextStep.detail" class="panel-note">{{ nextStep.detail }}</span>
    </p>
    <p v-else class="case-next reached">{{ goalStatus }}</p>
    <LevelUpdates :levels="updatedDestinations" :busy="busy" @enter="emit('scenario', $event)" />
    <ol class="case-steps" role="list" aria-label="Case steps">
      <li
        v-for="({ label, complete }, index) in caseProgress.steps"
        :key="index"
        :class="{ reached: complete }"
        :aria-current="index === caseProgress.nextIndex ? 'step' : undefined"
      >
        <Check v-if="complete" aria-hidden="true" />
        <ArrowRight v-else-if="index === caseProgress.nextIndex" aria-hidden="true" />
        <CircleDashed v-else aria-hidden="true" />
        <span class="step-status">{{ complete ? 'Complete' : 'Pending' }}</span>
        <bdi>{{ label }}</bdi>
      </li>
    </ol>
    <section class="campaign-progress" aria-labelledby="campaign-heading">
      <div class="panel-heading">
        <h3 id="campaign-heading">Campaign</h3>
        <p class="progress-count">{{ campaignProgressLabel }}</p>
      </div>
      <div class="campaign-track">
        <progress
          class="progress-meter"
          :value="campaignProgress.completed"
          :max="campaignProgress.total"
          aria-label="Campaign cases complete"
          :aria-valuetext="campaignProgressLabel"
        ></progress>
        <p class="panel-note" :class="{ reached: casesRemaining === 0 }">
          {{ casesRemaining ? `${casesRemaining} remaining` : 'Campaign complete' }}
        </p>
      </div>
    </section>
    <details v-if="hostStatus?.length" class="host-checks">
      <summary>Host checks</summary>
      <dl class="progress-details" aria-label="Host checks">
        <div
          v-for="({ label, value, description, reached }, index) in hostStatus"
          :key="index"
          :class="{ 'host-detail': reached === undefined }"
        >
          <dt>
            <bdi>{{ label }}</bdi>
          </dt>
          <dd>
            <div class="check-result" :class="{ reached }">
              <Check v-if="reached" aria-hidden="true" />
              <CircleDashed v-else-if="reached === false" aria-hidden="true" />
              <bdi>{{ value }}</bdi>
            </div>
            <p v-if="description" class="panel-note" dir="auto">{{ description }}</p>
          </dd>
        </div>
      </dl>
    </details>
  </section>

  <section
    :hidden="openPanel !== 'ui'"
    id="ui-details"
    class="title-panel"
    aria-label="UI"
    tabindex="0"
  >
    <div class="font-size-setting" role="group" aria-labelledby="font-size-label">
      <span id="font-size-label">Font size</span>
      <div class="font-size-stepper">
        <button
          type="button"
          class="icon-button"
          aria-label="Decrease font size"
          :aria-disabled="fontSize === minimumTranscriptFontSize || undefined"
          @click="emit('fontSize', fontSize - 1)"
        >
          -
        </button>
        <output aria-atomic="true">{{ fontSize }} px</output>
        <button
          type="button"
          class="icon-button"
          aria-label="Increase font size"
          :aria-disabled="fontSize === maximumTranscriptFontSize || undefined"
          @click="emit('fontSize', fontSize + 1)"
        >
          +
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.title-panel {
  --panel-surface: var(--raised);
  width: calc(100% - 2 * var(--space-2));
  max-height: min(calc(var(--app-height, 100dvh) * 0.34), 250px);
  margin-inline: auto var(--space-2);
  padding: var(--space-2) var(--space-3);
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--control);
  border-block-start-color: var(--accent);
  background: var(--panel-surface);
  box-shadow: 0 3px 0 var(--bg);
  overflow-wrap: anywhere;
  font: 14px/1.4 var(--sans);
}
.title-panel:focus-visible {
  outline-offset: -3px;
}
.font-size-setting,
.font-size-stepper {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.font-size-setting {
  justify-content: space-between;
}
.font-size-stepper button {
  background: var(--surface);
  font: 650 16px/1 var(--mono);
}
.font-size-stepper button:hover:not([aria-disabled='true']) {
  background: var(--inset);
}
.font-size-stepper output {
  min-inline-size: 5ch;
  font: 13px/1.4 var(--mono);
  text-align: center;
  white-space: nowrap;
}
.panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-block-end: var(--space-1);
}
.panel-heading h2,
.panel-status,
.title-panel dt {
  font: 12px/1.3 var(--mono);
}
.panel-heading h2 {
  font-weight: 700;
  text-transform: uppercase;
}
.panel-status,
.title-panel dt,
.panel-note {
  color: var(--muted);
}
.panel-note {
  font-size: 13px;
}
.objective + .panel-note {
  margin-block-start: var(--space-1);
}
.title-panel .reached {
  color: var(--accent);
}
.check-result {
  font-weight: 600;
}
.session-details,
.progress-details {
  margin: 0;
}
.title-panel dd {
  margin: 0;
}
.session-details {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-3);
}
.session-details dd {
  font: 13px/1.4 var(--mono);
}
.progress-details > div + div {
  margin-block-start: var(--space-1);
  padding-block-start: var(--space-1);
  border-block-start: 1px solid var(--line);
}
.progress-details .host-detail {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
}
.progress-count,
.campaign-progress h3 {
  font: 600 13px/1.25 var(--sans);
}
.case-next {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 var(--space-2);
  margin-block-start: var(--space-1);
  font-size: 13px;
  font-weight: 600;
}
.case-next .panel-note {
  font-weight: 400;
}
.case-steps {
  display: grid;
  gap: 2px;
  list-style: none;
  margin: var(--space-2) 0 0;
  padding: 0;
  font-size: 13px;
}
.case-steps li {
  display: flex;
  align-items: baseline;
  gap: var(--space-1);
  color: var(--muted);
}
.case-steps [aria-current='step'] {
  color: var(--text);
  font-weight: 600;
}
.case-steps .lucide {
  --icon-size: 13px;
  align-self: center;
  flex: none;
}
.step-status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.campaign-track {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.progress-meter {
  display: block;
  inline-size: 100%;
  min-inline-size: 0;
  block-size: 8px;
  appearance: none;
  border: 1px solid var(--control);
  background: var(--inset);
  color: var(--accent);
}
.campaign-track .progress-meter {
  flex: 1;
}
.progress-meter::-webkit-progress-bar {
  background: var(--inset);
}
.progress-meter::-webkit-progress-value {
  background: var(--accent);
}
.progress-meter::-moz-progress-bar {
  background: var(--accent);
}
.campaign-progress,
.host-checks {
  margin-block-start: var(--space-2);
  padding-block-start: var(--space-2);
  border-block-start: 1px solid var(--line);
}
.host-checks summary {
  cursor: pointer;
  color: var(--muted);
  font-size: 13px;
}
.host-checks[open] summary {
  margin-block-end: var(--space-1);
}
@media (forced-colors: active) {
  .progress-meter {
    forced-color-adjust: none;
    border-color: CanvasText;
    background: Canvas;
  }
  .progress-meter::-webkit-progress-bar {
    background: Canvas;
  }
  .progress-meter::-webkit-progress-value {
    background: Highlight;
  }
  .progress-meter::-moz-progress-bar {
    background: Highlight;
  }
}
@media (min-width: 601px) {
  .progress-details > div {
    display: grid;
    grid-template-columns: 10.5rem minmax(0, 1fr);
    align-items: baseline;
    column-gap: var(--space-2);
  }
}
.check-result {
  display: flex;
  align-items: baseline;
  gap: var(--space-1);
}
.check-result .lucide {
  --icon-size: 13px;
  align-self: center;
}
.restart-session {
  flex: none;
  min-height: var(--control-height);
  padding: 0 var(--space-2);
  background: transparent;
  color: var(--text);
  font-size: 12px;
}
@media (max-width: 600px) {
  .title-panel {
    width: calc(100% - 2 * var(--space-1));
    margin-inline-end: var(--space-1);
    padding-inline: var(--space-2);
    max-height: min(calc(var(--app-height, 100dvh) * 0.28), 186px);
  }
  .short-viewport .progress-details > div:not(.host-detail) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    align-items: baseline;
    column-gap: var(--space-2);
  }
}
.short-viewport .title-panel {
  max-height: min(calc(var(--app-height, 100dvh) * 0.24), 108px);
  padding-block: var(--space-1);
}
@media (max-width: 830px) {
  .short-viewport .title-panel {
    max-height: min(
      calc(var(--app-height, 100dvh) * 0.24),
      108px,
      var(--title-detail-budget, 108px)
    );
  }
}
@media (max-width: 830px) and (pointer: coarse) {
  .title-panel {
    scrollbar-width: thin;
    scrollbar-color: var(--muted) transparent;
    scrollbar-gutter: stable;
    /* Keep a cue at an overflow edge when the touch scrollbar fades out. */
    background:
      linear-gradient(var(--panel-surface), var(--panel-surface)) right top / 4px 12px no-repeat
        local,
      linear-gradient(var(--panel-surface), var(--panel-surface)) right bottom / 4px 12px no-repeat
        local,
      linear-gradient(to bottom, var(--muted), transparent) right top / 4px 10px no-repeat scroll,
      linear-gradient(to top, var(--muted), transparent) right bottom / 4px 10px no-repeat scroll
        var(--panel-surface);
  }
}
@media (min-width: 831px) {
  .title-panel {
    position: absolute;
    z-index: 2;
    inset-block-start: 100%;
    inset-inline-end: var(--space-2);
    width: 480px;
    margin: 0;
    box-shadow: 0 4px 12px rgb(0 0 0 / 45%);
  }
  #ui-details {
    width: 240px;
  }
}
</style>
