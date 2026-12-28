<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Anchor, ArrowLeft, Check, ChevronRight, Lock, MapPin, Ship, X } from '@lucide/vue'
import type { Port } from './voyage'

const props = defineProps<{ ports: Port[]; current: number; ending: boolean }>()
const emit = defineEmits<{ visit: [index: number]; close: [] }>()
const selected = ref('')
const port = computed(() => props.ports.find((item) => item.name === selected.value))
const map = ref<HTMLElement>()
const back = ref<HTMLButtonElement>()
const location = (name: string) => props.ports.find((item) => item.name === name)!
const positions: Record<string, [number, number]> = {
  Lights: [16, 16],
  Radio: [49, 21],
  Bunting: [83, 13],
  Narrows: [47, 42],
  Signs: [16, 83],
  Print: [48, 87],
  Fleet: [83, 81],
  Registry: [68, 61],
}
const paths = [
  { from: 'Lights', to: 'Narrows', d: 'M115 80Q164 185 338 210' },
  { from: 'Radio', to: 'Narrows', d: 'M353 105Q293 162 338 210' },
  { from: 'Bunting', to: 'Narrows', d: 'M598 65Q540 194 338 210' },
  { from: 'Print', to: 'Registry', d: 'M346 435Q360 349 490 305' },
  { from: 'Fleet', to: 'Registry', d: 'M598 405Q626 349 490 305' },
]
const active = (item: Port) =>
  props.current >= item.start && props.current < item.start + item.stops.length
function inspect(name: string) {
  selected.value = name
  nextTick(() => back.value?.focus({ preventScroll: true }))
}
function returnToMap() {
  const name = selected.value
  selected.value = ''
  nextTick(() => map.value?.querySelector<HTMLButtonElement>('[data-port="' + name + '"]')?.focus())
}
function done(item: Port, index: number) {
  return index < item.completed
}
function requirements(item: Port) {
  return Object.entries(item.requires ?? {}).map(([name, count]) => {
    const progress = location(name).completed
    return { name, count, progress: Math.min(progress, count), met: progress >= count }
  })
}
const coast: Record<string, string> = {
  Lights:
    'M-76 -13L-84 -32L-46 -54L-28 -49L4 -63L14 -44L44 -47L52 -32L86 -25Q99 4 77 17L55 31Q25 37 10 46L-20 41Q-53 53 -58 30L-83 13Z',
  Radio:
    'M-112 -7L-90 -28L-46 -32L-17 -54L24 -47L47 -21L87 -26L101 8L78 23L52 22L37 39L-32 40L-62 24L-105 27Z',
  Bunting:
    'M-97 -23L-54 -38L-52 -10L-80 17L-38 28L-10 9L29 37L49 4L86 16L69 37L29 55L-17 42L-27 53L-74 35L-95 11Z',
  Narrows:
    'M-86 -29L-63 -48L-24 -28L-25 16L-68 29L-85 16ZM16 -17L29 -35L53 -49L83 -21L65 -8L89 4L66 34L22 44L9 3Z',
  Signs:
    'M-84 -8L-67 -36L-40 -41L-12 -20L20 -60L38 -37L68 -28L80 -11L54 11L24 40L16 23L-30 27L-54 50L-83 22Z',
  Print: 'M-101 -17Q-81 -45 -29 -28L16 -45L29 -30L50 -15L80 -36L100 -25L71 18L4 51L-31 23L-74 12Z',
  Fleet:
    'M-90 0L-72 -31L-44 -52L-5 -43L21 -19L47 -27L72 -46L90 -21L77 2L60 23L21 23L-23 39L-68 20Z',
  Registry: 'M-87 5L-67 -34L-28 -38L-11 -15L12 -40L65 -27L79 8L65 32L29 38L-2 17L-43 38Z',
}
const turns: Record<string, number> = {
  Lights: -8,
  Radio: 8,
  Bunting: -12,
  Narrows: -4,
  Signs: 10,
  Print: -6,
  Fleet: 10,
  Registry: 3,
}
const waves = [
  [42, 236],
  [244, 243],
  [612, 262],
  [665, 172],
  [44, 335],
  [230, 340],
  [654, 485],
  [308, 480],
  [124, 480],
  [456, 42],
  [249, 28],
]
</script>

<template>
  <div class="chart-toolbar">
    <button v-if="port" ref="back" class="back" @click="returnToMap">
      <ArrowLeft :size="17" /> Chart
    </button>
    <h2 id="voyage-heading">{{ port?.name ?? 'Voyage' }}</h2>
    <button aria-label="Close voyage" @click="emit('close')"><X :size="21" /></button>
  </div>
  <template v-if="!port">
    <div ref="map" class="map" aria-label="Harbour chart">
      <svg viewBox="0 0 720 500" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M48 0H0V48" fill="none" stroke="#92bbbd" stroke-width=".7" opacity=".21" />
          </pattern>
          <linearGradient id="depth" x1="0" x2="0" y1="0" y2="1">
            <stop stop-color="#214b59" />
            <stop offset="1" stop-color="#133849" />
          </linearGradient>
        </defs>
        <rect width="720" height="500" fill="url(#depth)" />
        <rect width="720" height="500" fill="url(#grid)" />
        <g fill="none" stroke="#6b9b9e" stroke-width="1.2" opacity=".42">
          <path
            d="M-20 112C72 214 215 91 257 145S188 242 257 270S384 264 419 224S598 233 724 139"
          />
          <path
            d="M-20 146C65 229 166 173 213 173S182 244 230 280S374 293 427 253S612 255 744 176"
          />
          <path d="M-12 380Q88 321 172 355T343 349Q388 310 412 351T739 328" />
          <path d="M0 415Q88 331 172 367T348 364Q390 333 424 365T735 352" />
        </g>
        <g
          v-for="(xy, name) in positions"
          :key="name"
          :transform="'translate(' + xy[0] * 7.2 + ' ' + xy[1] * 5 + ')'"
        >
          <g class="island">
            <g :transform="'rotate(' + turns[name] + ')'">
              <path
                :d="coast[name]"
                fill="#418486"
                stroke="#6ca79f"
                stroke-width="1.8"
                transform="scale(1.33 1.5)"
                opacity=".8"
              />
              <path
                :d="coast[name]"
                fill="#84ad94"
                stroke="#aad0a9"
                stroke-width="2.2"
                transform="scale(1.16 1.19)"
              />
              <path :d="coast[name]" fill="#b4b17e" stroke="#e1cf9d" stroke-width="2" />
              <path
                :d="coast[name]"
                transform="scale(.78)"
                fill="#547d63"
                stroke="#719a79"
                stroke-width="2"
              />
              <path d="M-74 31L-66 26L-61 36L-70 39ZM80 -34L89 -31L93 -22L79 -21Z" fill="#f3d9a8" />
            </g>
          </g>
        </g>
        <path
          d="M115 80C164 45 255 48 353 105S480 41 598 65C692 161 572 206 410 257S201 328 115 415Q194 396 346 435Q451 461 598 405"
          stroke="#85abae"
          stroke-width="2"
          stroke-dasharray="7 7"
          fill="none"
          opacity=".8"
        />
        <g
          v-for="xy in waves"
          :key="xy[0]"
          :transform="'translate(' + xy.join(' ') + ')'"
          fill="none"
          stroke="#8ebebc"
          stroke-width="1.5"
          opacity=".63"
        >
          <path d="M0 0q5 -5 10 0t10 0t10 0M5 8q5 -5 10 0t10 0" />
        </g>
        <g v-for="line in paths" :key="line.from" fill="none" stroke-linecap="round">
          <path :d="line.d" stroke="#153545" stroke-width="8" />
          <path
            :d="line.d"
            :stroke="
              location(line.from).completed >= location(line.to).requires![line.from]
                ? '#ffd892'
                : '#9db9bc'
            "
            stroke-width="3"
            stroke-dasharray="2 8"
          />
        </g>
        <g transform="translate(113 277)" fill="none" stroke="#e4cb98" opacity=".84">
          <g class="rose">
            <circle r="48" stroke-width="1.3" />
            <circle r="39" stroke-width="1" />
            <path d="M0 -66V66M-66 0H66M-31 -31L31 31M31 -31L-31 31" />
            <path d="M0 -52L9 -10L53 0L9 10L0 52L-9 10L-53 0L-9 -10Z" fill="#173544" />
            <path d="M0 -52V0L9 -10ZM53 0H0L9 10ZM0 52V0L-9 10ZM-53 0H0L-9 -10Z" fill="#e4cb98" />
          </g>
        </g>
      </svg>
      <span class="north" aria-hidden="true">N</span>
      <button
        v-for="item in ports"
        :key="item.name"
        class="port"
        :data-port="item.name"
        :style="{ left: positions[item.name][0] + '%', top: positions[item.name][1] + '%' }"
        :class="{
          active: active(item),
          bonus: item.requires,
          locked: !item.unlocked,
          complete: item.completed === item.stops.length && item.unlocked,
        }"
        :aria-current="active(item) ? 'location' : undefined"
        @click="inspect(item.name)"
      >
        <span class="marker" v-if="active(item)"><Ship :size="24" /></span>
        <strong>{{ item.name }}</strong>
        <span class="count">
          <Lock v-if="!item.unlocked" :size="13" aria-label="Locked" />
          <Check
            v-else-if="item.completed === item.stops.length"
            :size="15"
            aria-label="Complete"
          />
          <Anchor v-else-if="item.requires" :size="13" aria-hidden="true" />
          {{ item.completed }} / {{ item.stops.length }}
        </span>
      </button>
    </div>
    <div class="routes">
      <button
        v-for="item in ports.filter((p) => p.requires)"
        :key="item.name"
        @click="inspect(item.name)"
      >
        <strong>{{ item.name }}</strong>
        <span v-for="req in requirements(item)" :key="req.name" :class="{ met: req.met }">
          {{ req.name }} {{ req.progress }}/{{ req.count }}
        </span>
      </button>
    </div>
    <button
      v-if="ending"
      class="daybreak"
      @click="
        emit(
          'visit',
          ports.reduce((n, p) => n + p.stops.length, 0),
        )
      "
    >
      Daybreak <ChevronRight :size="16" />
    </button>
  </template>
  <template v-else>
    <div v-if="port.requires" class="requirements">
      <span>{{ port.unlocked ? 'Passage open' : 'Complete these stops to open the passage' }}</span>
      <button v-for="req in requirements(port)" :key="req.name" @click="inspect(req.name)">
        <Check v-if="req.met" :size="16" /><Lock v-else :size="16" /> {{ req.name }}
        <span>{{ req.progress }} / {{ req.count }}</span>
      </button>
    </div>
    <ol class="trail">
      <li v-for="(stop, i) in port.stops" :key="stop.name">
        <button
          :disabled="!port.available.includes(stop)"
          :aria-current="current === port.start + i ? 'step' : undefined"
          @click="emit('visit', port.start + i)"
        >
          <span class="number">{{ i + 1 }}</span
          >{{ stop.name }}
          <MapPin v-if="current === port.start + i" :size="17" />
          <Check v-if="done(port, i)" :size="18" aria-label="Complete" />
          <Lock v-else-if="!port.available.includes(stop)" :size="16" aria-label="Locked" />
          <ChevronRight v-else :size="16" />
        </button>
      </li>
    </ol>
  </template>
</template>
<style scoped>
.chart-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}
.chart-toolbar h2 {
  flex: 1;
}
.chart-toolbar > button {
  padding-inline: 6px;
}
.back {
  color: #bce1dc;
}
.map {
  position: relative;
  border: 1px solid #6b9d9a;
  border-radius: 8px;
  overflow: hidden;
  width: 100%;
  aspect-ratio: 1.44;
  min-height: 370px;
}
.map > svg {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
}
.port {
  position: absolute;
  transform: translate(-50%, -50%);
  display: grid;
  min-width: 106px;
  gap: 4px;
  padding: 8px 11px;
  color: #fff6d8;
  background: #0e3043bb;
  border: 1px solid #a7cfbe66;
  box-shadow: 0 2px 6px #071a2640;
  text-shadow: 0 1px 3px #092330;
  border-radius: 14px;
  line-height: 1.15;
}
.port strong {
  font:
    600 19px/1.1 Georgia,
    serif;
}
.port .count {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #b1d5d5;
}
.port.bonus {
  border: 1.5px solid #ffda92;
  background: #133545;
  border-radius: 5px;
}
.port.locked {
  border-style: dashed;
  color: #d9e3dd;
  background: #1a3b49;
}
.port.complete .count {
  color: #8ce5c7;
}
.port.active {
  color: #ffdc99;
  border-color: #ffc864;
  box-shadow: 0 0 0 3px #ffd07855;
}
.marker {
  position: absolute;
  pointer-events: none;
  top: calc(100% + 3px);
  left: 50%;
  transform: translateX(-50%);
  color: #ffda92;
  filter: drop-shadow(0 1px 2px #082435);
}
.north {
  position: absolute;
  left: 15.7%;
  top: 37.5%;
  transform: translateX(-50%);
  font:
    700 13px/1 Georgia,
    serif;
  color: #ffdc99;
}
.routes {
  display: flex;
  gap: 8px;
  align-items: stretch;
  margin-top: 8px;
}
.routes button {
  flex: 1;
  flex-wrap: wrap;
  gap: 4px 10px;
  padding: 8px 3px;
  align-content: center;
  color: #c3d8d8;
  font-size: 12px;
}
.routes strong {
  color: #ffda92;
  font-size: 14px;
}
.routes .met {
  color: #81daca;
}
.daybreak {
  display: flex;
  margin: auto;
  color: #ffda92;
}
.requirements {
  display: grid;
  gap: 4px;
  padding-block: 6px 12px;
  color: #c2dddd;
  font-size: 14px;
}
.requirements button {
  justify-content: flex-start;
  background: #1b3d4d;
  color: #dcf4ea;
}
.requirements button span {
  margin-left: auto;
}
.trail {
  position: relative;
  margin: 0;
  padding: 0;
  list-style: none;
}
.trail::before {
  content: '';
  position: absolute;
  left: 21px;
  top: 24px;
  bottom: 24px;
  border-left: 2px dashed #538392;
}
.trail li {
  border: 0;
}
.trail li button {
  min-height: 51px;
  gap: 14px;
  padding: 6px;
  border-radius: 4px;
}
.trail li button:hover {
  background: #143c4b;
}
.trail li button:disabled {
  opacity: 0.68;
}
.number {
  z-index: 1;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 1px solid #6a999e;
  background: #13374a;
  border-radius: 50%;
  font: 600 15px/1 system-ui;
}
.trail li button[aria-current] .number {
  background: #ffda92;
  color: #10283a;
}
.trail li button svg + svg {
  margin-left: 0;
}
@media (max-width: 550px) {
  .map {
    min-height: 395px;
  }
  .port {
    min-width: 0;
    width: 29%;
    padding: 7px 2px;
    gap: 4px;
  }
  .port strong {
    font-size: clamp(14px, 4.1vw, 18px);
  }
  .port .count {
    font-size: 11px;
  }
  .map > svg {
    width: 100%;
    height: 100%;
  }
  .north {
    top: 39.5%;
  }
  .routes {
    flex-direction: column;
    gap: 0;
  }
  .routes button {
    justify-content: flex-start;
    padding: 6px 0;
    min-height: 36px;
    font-size: 11px;
    gap: 3px 8px;
  }
  .routes strong {
    font-size: 12px;
    min-width: 53px;
  }
  .marker {
    top: calc(100% + 2px);
  }
  .island,
  .rose {
    transform: scale(1, 0.62);
    transform-box: fill-box;
    transform-origin: center;
  }
  .map .north {
    top: 43%;
  }
}
</style>
