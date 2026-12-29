<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Anchor, ArrowLeft, Check, ChevronRight, Lock, MapPin, X } from '@lucide/vue'
import type { Port } from './voyage'

const props = defineProps<{ ports: Port[]; current: number; ending: boolean }>()
const emit = defineEmits<{ visit: [index: number]; close: [] }>()
const selected = ref('')
const port = computed(() => props.ports.find((item) => item.name === selected.value))
const overview = ref<HTMLElement>()
const back = ref<HTMLButtonElement>()
const groups = computed(() => [
  { name: 'Main voyage', ports: props.ports.filter((item) => !item.requires) },
  { name: 'Side passages', ports: props.ports.filter((item) => item.requires) },
])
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
    <span class="summary" v-if="!port">{{ completed }} / {{ total }}</span>
    <span class="summary" v-else>{{ port.completed }} / {{ port.stops.length }}</span>
    <button aria-label="Close voyage" @click="emit('close')"><X :size="21" /></button>
  </div>
  <div v-if="!port" ref="overview" class="overview" aria-label="Voyage overview">
    <section v-for="group in groups" :key="group.name" class="route-section">
      <h3>{{ group.name }}</h3>
      <div class="port-grid" :class="{ side: group.name === 'Side passages' }">
        <button
          v-for="(item, index) in group.ports"
          :key="item.name"
          class="port"
          :data-port="item.name"
          :class="{ active: active(item), locked: !item.unlocked, complete: complete(item) }"
          :aria-current="active(item) ? 'location' : undefined"
          @click="inspect(item.name)"
        >
          <span class="port-heading">
            <span v-if="!item.requires" class="chapter-number">{{
              String(index + 1).padStart(2, '0')
            }}</span>
            <Anchor v-else class="chapter-number side-icon" :size="15" aria-hidden="true" />
            <strong>{{ item.name }}</strong>
            <MapPin
              v-if="active(item)"
              class="port-status"
              :size="17"
              aria-label="Current chapter"
            />
            <Lock v-else-if="!item.unlocked" class="port-status" :size="16" aria-label="Locked" />
            <Check
              v-else-if="complete(item)"
              class="port-status"
              :size="17"
              aria-label="Complete"
            />
            <ChevronRight v-else class="port-status" :size="16" aria-hidden="true" />
          </span>
          <span class="port-progress">
            <span class="progress-track" aria-hidden="true">
              <i :style="{ width: (item.completed / item.stops.length) * 100 + '%' }"></i>
            </span>
            <span class="count">{{ item.completed }} / {{ item.stops.length }}</span>
          </span>
        </button>
      </div>
    </section>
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
          :class="{ solved: i < port.completed }"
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
          <Check v-if="i < port.completed" class="met" :size="18" aria-label="Complete" />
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
.route-section h3,
.requirements h3 {
  margin: 0 0 9px;
  color: #b1cdd0;
  font: 650 13px/1.3 system-ui;
  letter-spacing: 0.04em;
}
.port-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.port-grid.side {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.port {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 11px;
  padding: 13px 12px 11px;
  text-align: left;
  background: #143646;
  border: 1px solid #355963;
  border-radius: 7px;
  color: #f3e7cc;
  min-width: 0;
  min-height: 76px;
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
  .port-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .port {
    padding: 10px 8px;
    gap: 10px;
    min-height: 68px;
  }
  .port-heading {
    gap: 5px;
  }
  .overview {
    gap: 19px;
  }
  .chart-toolbar {
    gap: 6px;
  }
  .chart-toolbar h2 {
    font-size: 27px;
  }
}
@media (max-width: 355px) {
  .port-heading strong {
    font-size: 16px;
  }
  .chapter-number {
    font-size: 10px;
  }
  .port-status {
    width: 13px;
  }
  .summary {
    font-size: 11px;
  }
}
</style>
