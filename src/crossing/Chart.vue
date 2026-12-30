<script setup lang="ts">
import { computed, ref } from 'vue'
import { Anchor, Check, ChevronLeft, ChevronRight, Lock, MapPin, X } from '@lucide/vue'
import type { Port } from './voyage'

const props = defineProps<{ ports: Port[]; current: number; ending: boolean; preview?: boolean }>()
const emit = defineEmits<{ visit: [index: number]; close: [] }>()
const inspected = ref('')
const expertView = ref(
  props.ports.some(
    (item) =>
      !!item.expertOf &&
      props.current >= item.start &&
      props.current < item.start + item.stops.length,
  ),
)
const visiblePorts = computed(() =>
  props.ports.filter((item) => !!item.expertOf === expertView.value),
)
function toggleExpert() {
  expertView.value = !expertView.value
  inspected.value = ''
}
const currentStop = computed(() => {
  const chapter = visiblePorts.value.find(
    (item) => props.current >= item.start && props.current < item.start + item.stops.length,
  )
  return chapter ? stopLabel(chapter, props.current - chapter.start) : ''
})
const readout = computed(() => inspected.value || currentStop.value || 'Choose a stop')
// The chart uses the same eight ports in both layouts, with a mobile-specific route.
const positions: Record<string, [number, number, number, number]> = {
  Lights: [16.7, 18, 35.5, 10],
  Radio: [50, 18, 35.5, 26],
  Bunting: [83.3, 18, 35.5, 42],
  Signs: [83.3, 82, 35.5, 58],
  Print: [50, 82, 35.5, 74],
  Fleet: [16.7, 82, 35.5, 90],
  Narrows: [50, 50, 82, 26],
  Registry: [16.7, 50, 82, 82],
}
const branches = [
  {
    from: 'Lights',
    to: 'Narrows',
    desktop: 'M167 95 Q240 190 500 250',
    mobile: 'M625 50 Q645 50 820 130',
  },
  { from: 'Radio', to: 'Narrows', desktop: 'M500 95 V250', mobile: 'M625 130 H820' },
  {
    from: 'Bunting',
    to: 'Narrows',
    desktop: 'M833 95 Q760 190 500 250',
    mobile: 'M625 210 Q645 210 820 130',
  },
  {
    from: 'Print',
    to: 'Registry',
    desktop: 'M500 405 Q320 320 167 250',
    mobile: 'M625 370 Q645 370 820 410',
  },
  { from: 'Fleet', to: 'Registry', desktop: 'M167 405 V250', mobile: 'M625 450 Q645 450 820 410' },
]
const mainPorts = computed(() => props.ports.filter((item) => !item.requires))
function placement(name: string) {
  const [x, y, mx, my] = positions[name]
  return { '--x': x + '%', '--y': y + '%', '--mobile-x': mx + '%', '--mobile-y': my + '%' }
}
function connected(from: string, to: string) {
  if (props.preview) return true
  const source = props.ports.find((item) => item.name === from)!
  const target = props.ports.find((item) => item.name === to)!
  return source.completed >= target.requires![from]
}
const total = computed(() => props.ports.reduce((n, item) => n + item.stops.length, 0))
const completed = computed(() => visiblePorts.value.reduce((n, item) => n + item.completed, 0))
const visibleTotal = computed(() =>
  visiblePorts.value.reduce((n, item) => n + item.stops.length, 0),
)
const active = (item: Port) =>
  props.current >= item.start && props.current < item.start + item.stops.length
const complete = (item: Port) => item.unlocked && item.completed === item.stops.length
function stopLabel(item: Port, index: number) {
  return `${item.name} ${index + 1} · ${item.stops[index].name}`
}
function stopStatus(item: Port, index: number) {
  const stop = item.stops[index]
  return item.completedStops.includes(stop)
    ? 'Completed'
    : item.available.includes(stop)
      ? 'Available'
      : 'Locked'
}
function requirements(item: Port) {
  return Object.entries(item.requires ?? {}).map(([name, count]) => {
    const progress = props.ports.find((candidate) => candidate.name === name)!.completed
    return { name, count, progress: Math.min(progress, count), met: progress >= count }
  })
}
</script>

<template>
  <div class="chart-toolbar">
    <h2 id="voyage-heading">Voyage</h2>
    <span v-if="preview" class="preview-badge">DEV</span>
    <button
      class="expert-tab"
      :aria-pressed="expertView"
      title="Expert challenges"
      @click="toggleExpert"
    >
      Expert
    </button>
    <span class="summary">{{ completed }} / {{ visibleTotal }}</span>
    <button aria-label="Close voyage" @click="emit('close')"><X :size="21" /></button>
  </div>
  <div class="overview" aria-label="Voyage overview">
    <button
      class="cover-return"
      :aria-current="current === -1 ? 'page' : undefined"
      @click="emit('visit', -1)"
    >
      <ChevronLeft :size="17" /> Cover
    </button>
    <div
      class="route-map"
      :class="{ 'expert-map': expertView }"
      :aria-label="expertView ? 'Expert challenges' : 'Harbour route map'"
    >
      <svg
        v-if="!expertView"
        class="route-lines desktop-route"
        viewBox="0 0 1000 500"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path class="main-line" d="M167 90 H833 V410 H167" />
        <g class="direction-marks">
          <path
            d="M322 80 L337 90 L322 100 M655 80 L670 90 L655 100 M823 236 L833 250 L843 236 M678 400 L663 410 L678 420 M345 400 L330 410 L345 420"
          />
        </g>
        <path
          v-for="link in branches"
          :key="link.from"
          class="branch-line"
          :class="{ connected: connected(link.from, link.to) }"
          :d="link.desktop"
        />
      </svg>
      <svg
        v-if="!expertView"
        class="route-lines mobile-route"
        viewBox="0 0 1000 500"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          class="main-line"
          d="M42 50 V450 M42 50 H100 M42 130 H100 M42 210 H100 M42 290 H100 M42 370 H100 M42 450 H100"
        />
        <g class="direction-marks">
          <path
            d="M28 84 L42 92 L56 84 M28 164 L42 172 L56 164 M28 244 L42 252 L56 244 M28 324 L42 332 L56 324 M28 404 L42 412 L56 404"
          />
        </g>
        <path
          v-for="link in branches"
          :key="link.from"
          class="branch-line"
          :class="{ connected: connected(link.from, link.to) }"
          :d="link.mobile"
        />
      </svg>
      <section
        v-for="item in visiblePorts"
        :key="item.name"
        class="port"
        :data-port="item.name"
        :data-route="item.expertOf ? 'expert' : item.requires ? 'side' : 'main'"
        :style="!item.expertOf ? placement(item.name) : undefined"
        :class="{
          active: active(item),
          locked: !item.unlocked,
          complete: complete(item),
          side: item.requires && !item.expertOf,
        }"
        :aria-current="active(item) ? 'location' : undefined"
        :aria-label="item.name"
      >
        <div class="port-heading">
          <span v-if="!item.requires" class="chapter-number">{{
            String(mainPorts.indexOf(item) + 1).padStart(2, '0')
          }}</span>
          <Anchor
            v-else-if="!item.expertOf"
            class="chapter-number side-icon"
            :size="13"
            aria-hidden="true"
          />
          <strong>{{ item.expertOf ?? item.name }}</strong>
          <span class="count">{{ item.completed }} / {{ item.stops.length }}</span>
        </div>
        <div class="stop-grid">
          <button
            v-for="(stop, i) in item.stops"
            :key="stop.name"
            class="stop-node"
            :class="{ solved: item.completedStops.includes(stop) }"
            :disabled="!item.available.includes(stop)"
            :aria-current="current === item.start + i ? 'step' : undefined"
            :aria-label="stopLabel(item, i) + ' · ' + stopStatus(item, i)"
            :title="stopLabel(item, i) + ' · ' + stopStatus(item, i)"
            @pointerenter="inspected = stopLabel(item, i)"
            @pointerleave="inspected = ''"
            @focus="inspected = stopLabel(item, i)"
            @blur="inspected = ''"
            @click="emit('visit', item.start + i)"
          >
            <span>{{ i + 1 }}</span>
            <Check
              v-if="item.completedStops.includes(stop)"
              class="node-mark"
              :size="11"
              aria-hidden="true"
            />
            <Lock
              v-else-if="!item.available.includes(stop)"
              class="node-mark"
              :size="10"
              aria-hidden="true"
            />
          </button>
        </div>
        <div
          v-if="item.requires && !item.unlocked"
          class="requirements"
          aria-label="Unlock requirements"
        >
          <span v-for="req in requirements(item)" :key="req.name" :class="{ met: req.met }">
            <Check v-if="req.met" :size="10" aria-hidden="true" /><Lock
              v-else
              :size="10"
              aria-hidden="true"
            />
            {{ req.name }} {{ req.progress }} / {{ req.count }}
          </span>
        </div>
      </section>
    </div>
    <div class="readout"><MapPin :size="15" aria-hidden="true" />{{ readout }}</div>
    <button v-if="ending && !expertView" class="daybreak" @click="emit('visit', total)">
      Daybreak <ChevronRight :size="17" />
    </button>
  </div>
  <div class="legend" aria-hidden="true">
    <span v-if="!expertView"><i class="main-key"></i>Main voyage</span>
    <span v-if="!expertView"><i class="side-key"></i>Side passage</span>
    <span><i class="current-key"></i>Current</span>
    <span><Check :size="13" class="met" />Completed</span>
    <span><Lock :size="12" />Locked</span>
  </div>
</template>

<style scoped>
.chart-toolbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 18px 8px;
  border-bottom: 1px solid #345564;
  background: #102f40;
}
.chart-toolbar h2 {
  flex: 1;
  min-width: 0;
}
.chart-toolbar > button {
  flex: none;
  padding-inline: 4px;
}
.preview-badge {
  font: 700 10px/1 system-ui;
  color: #ffda92;
  border: 1px solid #a57942;
  border-radius: 4px;
  padding: 3px 5px;
}
.summary {
  font: 600 13px/1.2 system-ui;
  font-variant-numeric: tabular-nums;
  color: var(--text-secondary);
  white-space: nowrap;
}
.overview {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  display: grid;
  gap: 9px;
  padding: 12px 18px 14px;
}
.route-map {
  position: relative;
  width: 100%;
  height: clamp(420px, 56dvh, 490px);
  border: 1px solid #3b636c;
  border-radius: 8px;
  background-color: #112e3e;
  background-image: radial-gradient(circle, #82b8b50b 1px, transparent 1px);
  background-size: 24px 24px;
}
.route-lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.mobile-route {
  display: none;
}
.route-lines path {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}
.main-line {
  stroke: #77aead;
  stroke-width: 2;
}
.direction-marks {
  stroke: #a4d5cc;
  stroke-width: 1.8;
}
.branch-line {
  stroke: #63878b;
  stroke-width: 1.5;
  stroke-dasharray: 4 5;
}
.branch-line.connected {
  stroke: #d7b674;
}
.port {
  position: absolute;
  left: var(--x);
  top: var(--y);
  transform: translate(-50%, -50%);
  display: grid;
  width: min(29%, 222px);
  min-width: 0;
  gap: 8px;
  padding: 10px;
  background: #183641;
  border: 1px solid #456b76;
  border-radius: 7px;
  color: #f3e7cc;
  box-shadow: 0 2px 4px #06182640;
}
.port.side {
  border-color: #967f59;
  background: #183541;
}
.port.active {
  border-color: #ecc27d;
  background: #20434f;
}
.port.locked {
  border-style: dashed;
  background: #112d3d;
  color: #b1c3c1;
}
.port-heading {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.port-heading strong {
  flex: 1;
  min-width: 0;
  font: 500 18px/1.15 var(--font-display);
}
.chapter-number {
  color: #86aaad;
  font: 650 11px/1 system-ui;
  font-variant-numeric: tabular-nums;
  flex: none;
}
.side-icon {
  color: #bb985d;
}
.count {
  flex: none;
  color: #aed0d0;
  font: 600 11px/1 system-ui;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.port.active .port-heading strong {
  color: #ffda92;
}
.stop-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.stop-node {
  position: relative;
  min-height: 31px;
  padding: 0;
  border: 1px solid #527e84;
  border-radius: 5px;
  background: #20424d;
  color: #e2f1e8;
  font: var(--weight-label) var(--ui-label)/1 var(--font-ui);
  font-variant-numeric: tabular-nums;
  transition:
    background 120ms,
    border-color 120ms;
}
.stop-node:not(:disabled):hover,
.stop-node:focus-visible {
  background: #32626a;
  border-color: #a5e0d0;
  color: #fff4d4;
}
.stop-node.solved {
  background: #1d514d;
  border-color: #7ec8b4;
  color: #bde8d8;
}
.stop-node[aria-current='step'] {
  background: #f4c77d;
  border-color: #ffdd9a;
  color: #172c38;
  box-shadow: 0 0 9px #ffd28b35;
}
.stop-node:disabled {
  opacity: 1;
  background: #122e3c;
  border: 1px dashed #45646a;
  color: #819da1;
}
.node-mark {
  position: absolute;
  right: 2px;
  top: 2px;
  opacity: 0.85;
}
.stop-node:disabled .node-mark {
  opacity: 0.75;
}
.requirements {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 8px;
  border-top: 1px solid #526052;
  padding-top: 5px;
  color: #b5c0b7;
  font: 600 10px/1.2 system-ui;
}
.requirements span {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}
.met {
  color: #90dbc4;
}
.readout {
  min-height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: #e2d0ad;
  font-size: 12px;
  text-align: center;
}
.readout svg {
  color: #f1c77d;
  flex: none;
}
.legend {
  flex: none;
  padding: 9px 12px 11px;
  border-top: 1px solid #345564;
  background: #102f40;
  display: flex;
  flex-wrap: wrap;
  gap: 7px 17px;
  justify-content: center;
  color: var(--text-muted);
  font-size: var(--ui-caption);
}
.legend span {
  display: flex;
  align-items: center;
  gap: 5px;
}
.legend i {
  display: inline-block;
  width: 18px;
  border-top: 2px solid #77aead;
}
.legend .side-key {
  border-top: 2px dashed #82949a;
}
.legend .current-key {
  width: 11px;
  height: 11px;
  border: 0;
  border-radius: 3px;
  background: #f4c77d;
}
.cover-return {
  justify-content: flex-start;
  width: 100%;
  min-height: 36px;
  padding-inline: 0;
  border-bottom: 1px solid #345564;
  color: #ffda92;
}
.daybreak {
  justify-content: space-between;
  width: 100%;
  border-top: 1px solid #345564;
  color: #ffda92;
}
@media (max-width: 680px) {
  .route-map {
    height: 610px;
    background-size: 20px 20px;
  }
  .desktop-route {
    display: none;
  }
  .mobile-route {
    display: block;
  }
  .port {
    left: var(--mobile-x);
    top: var(--mobile-y);
    width: 54%;
    padding: 5px;
    gap: 4px;
  }
  .port.side {
    width: 34%;
  }
  .port-heading {
    gap: 4px;
  }
  .port-heading strong {
    font-size: 15px;
  }
  .stop-grid {
    gap: 3px;
  }
  .stop-node {
    min-height: 28px;
    font-size: 12px;
  }
  .port.side .stop-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .port.side .port-heading {
    flex-wrap: wrap;
    justify-content: space-between;
  }
  .port.side .port-heading strong {
    flex: 1 0 100%;
    font-size: 15px;
  }
  .port.side .side-icon {
    display: none;
  }
  .port.side .count {
    order: 2;
  }
  .requirements {
    gap: 3px;
    font-size: 9px;
  }
  .requirements span {
    flex: 1 0 100%;
  }
  .overview {
    gap: 5px;
    padding: 8px 10px 10px;
  }
  .chart-toolbar {
    gap: 5px;
    padding: 10px 10px 4px;
  }
  .chart-toolbar h2 {
    font-size: 24px;
  }
  .legend {
    gap: 4px 12px;
    padding: 7px 10px 9px;
  }
}
@media (max-width: 355px) {
  .port {
    padding: 5px;
  }
  .port-heading strong {
    font-size: 14px;
  }
  .port.side .port-heading strong {
    font-size: 14px;
  }
  .chapter-number {
    font-size: 10px;
  }
  .count {
    font-size: 10px;
  }
  .stop-grid {
    gap: 3px;
  }
  .stop-node {
    min-height: 28px;
  }
  .node-mark {
    right: 1px;
    top: 1px;
  }
  .summary {
    font-size: 11px;
  }
}
.expert-tab {
  flex: none;
  min-height: 32px;
  font-size: 12px;
  padding-inline: 9px;
  border: 1px solid #53727c;
  color: #c5dbde;
}
.expert-tab[aria-pressed='true'] {
  background: #eaca8d;
  border-color: #ffdd9a;
  color: #15323e;
}
.expert-map {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-content: start;
  gap: 10px;
  padding: 12px;
  height: auto;
  background-image: none;
}
.expert-map .port {
  position: relative;
  inset: auto;
  transform: none;
  width: 100%;
  align-content: start;
}
.expert-map .stop-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
@media (max-width: 680px) {
  .expert-map {
    gap: 7px;
    padding: 8px;
  }
  .expert-map .port {
    padding: 7px;
  }
  .expert-map .port-heading strong {
    font-size: 15px;
  }
}
</style>
