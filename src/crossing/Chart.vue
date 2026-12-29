<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Anchor, ArrowLeft, Check, ChevronRight, Lock, MapPin, X } from '@lucide/vue'
import type { Port } from './voyage'

const props = defineProps<{ ports: Port[]; current: number; ending: boolean; preview?: boolean }>()
const emit = defineEmits<{ visit: [index: number]; close: [] }>()
const selected = ref('')
const port = computed(() => props.ports.find((item) => item.name === selected.value))
const overview = ref<HTMLElement>()
const back = ref<HTMLButtonElement>()
// The chart uses the same eight ports in both layouts, with a mobile-specific route.
const positions: Record<string, [number, number, number, number]> = {
  Lights: [16.7, 19, 25, 10],
  Radio: [50, 19, 25, 26],
  Bunting: [83.3, 19, 25, 42],
  Signs: [83.3, 81, 25, 58],
  Print: [50, 81, 25, 74],
  Fleet: [16.7, 81, 25, 90],
  Narrows: [50, 50, 75, 26],
  Registry: [16.7, 50, 75, 82],
}
const branches = [
  {
    from: 'Lights',
    to: 'Narrows',
    desktop: 'M167 95 Q240 190 500 250',
    mobile: 'M250 50 Q500 50 750 130',
  },
  { from: 'Radio', to: 'Narrows', desktop: 'M500 95 V250', mobile: 'M250 130 H750' },
  {
    from: 'Bunting',
    to: 'Narrows',
    desktop: 'M833 95 Q760 190 500 250',
    mobile: 'M250 210 Q500 210 750 130',
  },
  {
    from: 'Print',
    to: 'Registry',
    desktop: 'M500 405 Q320 320 167 250',
    mobile: 'M250 370 Q500 370 750 410',
  },
  { from: 'Fleet', to: 'Registry', desktop: 'M167 405 V250', mobile: 'M250 450 Q500 450 750 410' },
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
const completed = computed(() => props.ports.reduce((n, item) => n + item.completed, 0))
const active = (item: Port) =>
  props.current >= item.start && props.current < item.start + item.stops.length
const complete = (item: Port) => item.unlocked && item.completed === item.stops.length
function inspect(name: string) {
  selected.value = name
  nextTick(() => {
    back.value?.closest('dialog')?.scrollTo(0, 0)
    back.value?.focus({ preventScroll: true })
  })
}
function returnToMap() {
  const name = selected.value
  selected.value = ''
  nextTick(() =>
    overview.value?.querySelector<HTMLButtonElement>('[data-port="' + name + '"]')?.focus(),
  )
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
    <button v-if="port" ref="back" class="back" @click="returnToMap">
      <ArrowLeft :size="17" /> Chart
    </button>
    <h2 id="voyage-heading">{{ port?.name ?? 'Voyage' }}</h2>
    <span v-if="preview" class="preview-badge">DEV</span>
    <span class="summary" v-if="!port">{{ completed }} / {{ total }}</span>
    <span class="summary" v-else>{{ port.completed }} / {{ port.stops.length }}</span>
    <button aria-label="Close voyage" @click="emit('close')"><X :size="21" /></button>
  </div>
  <div v-if="!port" ref="overview" class="overview" aria-label="Voyage overview">
    <div class="route-map" aria-label="Harbour route map">
      <svg
        class="route-lines desktop-route"
        viewBox="0 0 1000 500"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path class="main-line" d="M167 95 H833 V405 H167" />
        <g class="direction-marks">
          <path
            d="M322 85 L337 95 L322 105 M655 85 L670 95 L655 105 M823 236 L833 250 L843 236 M678 395 L663 405 L678 415 M345 395 L330 405 L345 415"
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
        class="route-lines mobile-route"
        viewBox="0 0 1000 500"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path class="main-line" d="M250 50 V450" />
        <g class="direction-marks">
          <path
            d="M232 84 L250 92 L268 84 M232 164 L250 172 L268 164 M232 244 L250 252 L268 244 M232 324 L250 332 L268 324 M232 404 L250 412 L268 404"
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
      <button
        v-for="item in ports"
        :key="item.name"
        class="port"
        :data-port="item.name"
        :data-route="item.requires ? 'side' : 'main'"
        :style="placement(item.name)"
        :class="{
          active: active(item),
          locked: !item.unlocked,
          complete: complete(item),
          side: item.requires,
        }"
        :aria-current="active(item) ? 'location' : undefined"
        @click="inspect(item.name)"
      >
        <span class="port-heading">
          <span v-if="!item.requires" class="chapter-number">{{
            String(mainPorts.indexOf(item) + 1).padStart(2, '0')
          }}</span>
          <Anchor v-else class="chapter-number side-icon" :size="15" aria-hidden="true" />
          <strong>{{ item.name }}</strong>
          <MapPin v-if="active(item)" class="port-status" :size="17" aria-label="Current chapter" />
          <Lock v-else-if="!item.unlocked" class="port-status" :size="16" aria-label="Locked" />
          <Check v-else-if="complete(item)" class="port-status" :size="17" aria-label="Complete" />
        </span>
        <span class="port-progress">
          <span class="progress-track" aria-hidden="true">
            <i :style="{ width: (item.completed / item.stops.length) * 100 + '%' }"></i>
          </span>
          <span class="count">{{ item.completed }} / {{ item.stops.length }}</span>
        </span>
      </button>
    </div>
    <div class="legend" aria-hidden="true">
      <span><i class="main-key"></i>Main voyage</span>
      <span><i class="side-key"></i>Side passage</span>
    </div>
    <button v-if="ending" class="daybreak" @click="emit('visit', total)">
      Daybreak <ChevronRight :size="17" />
    </button>
  </div>
  <div v-else class="chapter-detail">
    <section
      v-if="port.requires && !port.unlocked"
      class="requirements"
      aria-label="Unlock requirements"
    >
      <h3>Unlock passage</h3>
      <button v-for="req in requirements(port)" :key="req.name" @click="inspect(req.name)">
        <Check v-if="req.met" :size="17" class="met" />
        <Lock v-else :size="16" />
        {{ req.name }}
        <span>{{ req.progress }} / {{ req.count }}</span>
        <ChevronRight :size="15" aria-hidden="true" />
      </button>
    </section>
    <ol class="trail" aria-label="Chapter stops">
      <li v-for="(stop, i) in port.stops" :key="stop.name">
        <button
          :disabled="!port.available.includes(stop)"
          :aria-current="current === port.start + i ? 'step' : undefined"
          :class="{ solved: port.completedStops.includes(stop) }"
          @click="emit('visit', port.start + i)"
        >
          <span class="number">{{ String(i + 1).padStart(2, '0') }}</span>
          <span class="stop-name">{{ stop.name }}</span>
          <MapPin
            v-if="current === port.start + i"
            class="current-stop"
            :size="16"
            aria-label="Current stop"
          />
          <Check
            v-if="port.completedStops.includes(stop)"
            class="met"
            :size="18"
            aria-label="Complete"
          />
          <Lock v-else-if="!port.available.includes(stop)" :size="16" aria-label="Locked" />
          <ChevronRight v-else :size="17" aria-hidden="true" />
        </button>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.chart-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid #345564;
  margin-bottom: 16px;
}
.chart-toolbar h2 {
  flex: 1;
  min-width: 0;
}
.chart-toolbar > button {
  flex: none;
  padding-inline: 4px;
}
.back {
  color: #bce1dc;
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
  color: #a9c9cd;
  white-space: nowrap;
}
.overview,
.chapter-detail {
  display: grid;
  gap: 24px;
}
.requirements h3 {
  margin: 0 0 9px;
  color: #b1cdd0;
  font: 650 13px/1.3 system-ui;
  letter-spacing: 0.04em;
}
.overview {
  gap: 10px;
}
.route-map {
  position: relative;
  width: 100%;
  height: clamp(330px, 51dvh, 380px);
  border: 1px solid #3b636c;
  border-radius: 8px;
  background-color: #112e3e;
  background-image: radial-gradient(circle, #82b8b51a 1px, transparent 1px);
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
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 24px;
  justify-content: center;
  color: #b4cdd0;
  font-size: 12px;
}
.legend span {
  display: flex;
  align-items: center;
  gap: 7px;
}
.legend i {
  display: inline-block;
  width: 22px;
  border-top: 2px solid #77aead;
}
.legend .side-key {
  border-top: 2px dashed #82949a;
}
.port {
  position: absolute;
  left: var(--x);
  top: var(--y);
  transform: translate(-50%, -50%);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  width: min(27%, 168px);
  gap: 9px;
  padding: 11px 10px 10px;
  text-align: left;
  background: #193d4a;
  border: 1px solid #547f83;
  border-radius: 7px;
  color: #f3e7cc;
  min-width: 0;
  min-height: 65px;
  box-shadow: 0 3px 8px #06182660;
}
.port.side {
  border-color: #967f59;
  background: #183541;
}
.port:hover {
  background: #1c4452;
  border-color: #75b4ae;
  color: #fff3d4;
}
.port.active {
  background: #214653;
  border-color: #ecc27d;
  color: #ffdc99;
}
.port.locked {
  background: #112d3d;
  border-style: dashed;
  color: #a8c0c3;
}
.port.locked:hover {
  background: #173849;
  border-color: #75b4ae;
}
.port-heading,
.port-progress {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.port-heading strong {
  flex: 1;
  min-width: 0;
  font:
    600 clamp(17px, 2.5vw, 20px)/1.15 Georgia,
    serif;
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
.port-status {
  flex: none;
  color: #83aeaf;
}
.port.active .port-status {
  color: #ffca76;
}
.port.complete:not(.active) .port-status,
.met {
  color: #90dbc4;
}
.count {
  flex: none;
  color: #aed0d0;
  font: 600 12px/1 system-ui;
  font-variant-numeric: tabular-nums;
}
.progress-track {
  height: 4px;
  border-radius: 3px;
  background: #294e59;
  flex: 1;
  overflow: hidden;
}
.progress-track i {
  display: block;
  height: 100%;
  background: #75c9b6;
  border-radius: inherit;
}
.port.active .progress-track i {
  background: #ffca76;
}
.port.locked .progress-track {
  background: #25434f;
}
.daybreak {
  justify-content: space-between;
  width: 100%;
  border-top: 1px solid #345564;
  color: #ffda92;
}
.chapter-detail {
  gap: 16px;
}
.requirements {
  border: 1px solid #3c5e68;
  border-radius: 7px;
  padding: 12px;
  background: #153646;
}
.requirements h3 {
  color: #ffd28b;
}
.requirements button {
  width: 100%;
  justify-content: flex-start;
  min-height: 40px;
  padding: 5px 4px;
  color: #c5e1df;
  text-align: left;
}
.requirements button + button {
  border-top: 1px solid #335563;
  border-radius: 0;
}
.requirements button span {
  margin-left: auto;
  color: #b1d5d5;
  font-variant-numeric: tabular-nums;
}
.trail {
  margin: 0;
  padding: 0;
  list-style: none;
}
.trail li {
  border: 0;
}
.trail li + li {
  border-top: 1px solid #335563;
}
.trail li button {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto auto;
  align-items: center;
  width: 100%;
  min-height: 51px;
  gap: 9px;
  padding: 8px 9px;
  text-align: left;
  border-radius: 4px;
  color: #e7efea;
}
.trail li button:not(:disabled):hover {
  background: #1b4350;
}
.trail li button:disabled {
  color: #89a7ad;
  opacity: 0.76;
}
.trail li button[aria-current] {
  background: #214653;
  color: #ffda92;
}
.trail .number {
  color: #91b0b3;
  font-variant-numeric: tabular-nums;
  font-size: 12px;
}
.trail .stop-name {
  color: inherit;
  font-size: 15px;
}
.trail .current-stop {
  color: #ffca76;
}
.trail li button svg {
  margin: 0;
  justify-self: end;
  color: #9ab9bb;
}
.trail li button svg:last-child {
  grid-column: 4;
}
.trail li button svg.met {
  color: #90dbc4;
}
.trail li button svg.current-stop {
  color: #ffca76;
}
@media (max-width: 580px) {
  .route-map {
    height: 510px;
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
    width: min(44%, 148px);
    padding: 9px 7px;
    gap: 8px;
    min-height: 60px;
  }
  .port-heading {
    gap: 5px;
  }
  .overview {
    gap: 8px;
  }
  .chart-toolbar {
    gap: 6px;
  }
  .chart-toolbar h2 {
    font-size: 27px;
  }
}
@media (max-width: 355px) {
  .port {
    width: 46%;
  }
  .port-heading {
    gap: 4px;
  }
  .port-heading strong {
    font-size: 15px;
  }
  .port.side .side-icon {
    display: none;
  }
  .chapter-number {
    font-size: 10px;
  }
  .port-status {
    width: 13px;
  }
  .preview-badge {
    font: 700 10px/1 system-ui;
    color: #ffda92;
    border: 1px solid #a57942;
    border-radius: 4px;
    padding: 3px 5px;
  }
  .summary {
    font-size: 11px;
  }
}
</style>
