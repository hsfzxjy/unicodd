<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { routeGeometry } from './routeGeometry'
import { Flag, Check, ArrowDown, X } from '@lucide/vue'
import { cargo, isMark, matched, move, type Board, type Normalize, type Stage } from './rules'

const props = defineProps<{ stage: Stage; board: Board; norm: Normalize; lit: boolean }>()
const emit = defineEmits<{ sail: [from: number, to: number, board: Board]; lift: [] }>()
const selected = ref<number>()
const error = ref('')
const drag = ref<{ id: number; source: number; x: number; y: number; active: boolean }>()
const piece = computed(() =>
  selected.value === undefined ? '' : cargo(props.board[selected.value]),
)
const docks = computed(() => props.stage.docks)
const span = computed(() => {
  const xs = docks.value.map((dock) => dock.x)
  const ys = docks.value.map((dock) => dock.y)
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  }
})
const positions = computed(() =>
  docks.value.map(({ x, y }) => ({
    x: span.value.width ? ((x - span.value.x) / span.value.width) * 100 : 50,
    y: span.value.height ? ((y - span.value.y) / span.value.height) * 100 : 50,
  })),
)
const map = ref<HTMLElement>()
const mapWidth = ref(240)
let observer: ResizeObserver | undefined
onMounted(() => {
  if (!map.value) return
  const update = () => {
    if (map.value) mapWidth.value = map.value.clientWidth || 240
  }
  update()
  observer = new ResizeObserver(update)
  observer.observe(map.value)
})
onBeforeUnmount(() => observer?.disconnect())
const routes = computed(() =>
  props.stage.routes.map(([from, to, kind]) => {
    const a = positions.value[from]
    const b = positions.value[to]
    return {
      a,
      b,
      kind,
      from,
      to,
      ...routeGeometry(positions.value, from, to, Math.min(16, 3900 / mapWidth.value)),
    }
  }),
)
const outcomes = computed(() =>
  selected.value === undefined
    ? []
    : docks.value.map((_, i) => move(props.stage, props.board, selected.value!, i, props.norm)),
)
function point({ x, y }: { x: number; y: number }) {
  return { left: x + '%', top: y + '%' }
}
function reachable(i: number) {
  const result = outcomes.value[i]
  return result && !('error' in result)
}
function glyph(s: string) {
  return isMark([...s][0] ?? '') ? '◌' + s : s
}
function tabs(text: string) {
  return [...text].slice(1)
}
function describe(s: string) {
  const names: Record<string, string> = {
    '\u0301': 'acute',
    '\u0300': 'grave',
    '\u0302': 'circumflex',
    '\u0303': 'tilde',
    '\u0308': 'diaeresis',
    '\u030a': 'ring',
    '\u0327': 'cedilla',
    '\u0338': 'slash',
    '\u0323': 'dot below',
    '\u0304': 'macron',
    '\u030c': 'caron',
    '\u0307': 'dot above',
  }
  return [...s]
    .map(
      (c) => names[c] ?? (isMark(c) ? 'mark U+' + c.codePointAt(0)!.toString(16).toUpperCase() : c),
    )
    .join(' + ')
}
function landing(i: number) {
  const outcome = outcomes.value[i]
  return outcome && 'board' in outcome ? outcome.board[i] : ''
}
function blocked(i: number) {
  const outcome = outcomes.value[i]
  return outcome && 'error' in outcome && outcome.error.endsWith('slot is full.')
}
function stationForm(kind: Stage['docks'][number]['kind']) {
  return kind === 'press' ? 'NFC' : kind === 'split' ? 'NFD' : undefined
}
function label(i: number) {
  const dock = docks.value[i]
  const text = props.board[i]
  return [
    'Dock ' + (i + 1),
    stationForm(dock.kind),
    describe(text) || 'empty',
    'goal ' + (describe(dock.goal ?? '') || 'empty'),
    text && 'carries ' + describe(cargo(text)),
    reachable(i) && 'arrives as ' + describe(landing(i)),
  ]
    .filter(Boolean)
    .join(', ')
}
function reset() {
  selected.value = undefined
  drag.value = undefined
  error.value = ''
}
watch(() => props.board, reset)
function choose(i: number) {
  if (props.lit) return
  error.value = ''
  if (selected.value === i) return reset()
  if (selected.value === undefined) {
    if (props.board[i]) {
      selected.value = i
      emit('lift')
    } else error.value = 'Choose a character to lift.'
    return
  }
  const from = selected.value
  const result = outcomes.value[i]
  if ('error' in result) {
    error.value = result.error
    return
  }
  emit('sail', from, i, result.board)
  reset()
}
function start(e: PointerEvent, i: number) {
  if (props.lit || e.button !== 0 || !e.isPrimary) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  drag.value = { id: e.pointerId, source: i, x: e.clientX, y: e.clientY, active: false }
}
function track(e: PointerEvent) {
  const held = drag.value
  if (!held || held.id !== e.pointerId || !props.board[held.source]) return
  if (!held.active && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 8) return
  if (!held.active) emit('lift')
  held.active = true
  selected.value = held.source
  error.value = ''
  held.x = e.clientX
  held.y = e.clientY
}
function release(e: PointerEvent) {
  const held = drag.value
  if (!held || held.id !== e.pointerId) return
  drag.value = undefined
  if (!held.active) return choose(held.source)
  const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-dock]')
  if (target) choose(Number(target.getAttribute('data-dock')))
}
</script>

<template>
  <div
    class="chart"
    :class="{ sparse: stage.docks.length <= 3 }"
    @keydown.esc="reset"
    @pointermove="track"
    @pointerup="release"
    @pointercancel="reset"
  >
    <div ref="map" class="map" :style="{ '--columns': span.width, '--rows': span.height }">
      <svg class="lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <g
          v-for="(r, i) in routes"
          :key="i"
          :data-route="r.from + '-' + r.to"
          :class="{
            open:
              (selected === r.from && reachable(r.to)) || (selected === r.to && reachable(r.from)),
          }"
        >
          <path :d="r.path" :class="{ bypass: r.bypass }" vector-effect="non-scaling-stroke" />
        </g>
      </svg>
      <span
        v-for="(r, i) in routes"
        :key="i"
        class="current"
        :class="{
          vertical: r.a.x === r.b.x,
          'beside-flag': r.a.x === r.b.x && !!docks[r.a.y < r.b.y ? r.from : r.to].goal,
          'left-side': r.a.x === r.b.x && r.a.x < 50,
        }"
        :style="point(r.center)"
        aria-hidden="true"
      >
        <svg
          v-if="r.kind === 'swell'"
          width="28"
          height="22"
          viewBox="0 0 28 22"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="M1 8Q5 3 10 8T19 8T27 8M1 14Q5 9 10 14T19 14T27 14" />
        </svg>
        <svg
          v-if="r.kind === 'oneway'"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          :style="{ transform: 'rotate(' + Math.atan2(r.b.y - r.a.y, r.b.x - r.a.x) + 'rad)' }"
        >
          <path d="M5 12H19M12 5L19 12L12 19" />
        </svg>
      </span>
      <button
        v-for="(dock, i) in docks"
        :key="i"
        type="button"
        class="dock"
        :data-dock="i"
        :aria-label="label(i)"
        :disabled="lit"
        :aria-pressed="selected === i"
        :style="point(positions[i])"
        :class="{
          vacant: !board[i],
          active: selected === i,
          available: reachable(i),
          filled: dock.goal && matched(board[i], dock.goal, norm),
        }"
        @pointerdown="start($event, i)"
        @click="$event.detail === 0 && choose(i)"
      >
        <span v-if="dock.kind" class="station">{{ stationForm(dock.kind) }}</span>
        <span class="face" :class="{ loose: isMark(board[i]), multiple: tabs(board[i]).length }">
          <bdi v-if="board[i]" class="reading">{{ glyph(board[i]) }}</bdi>
          <span v-if="tabs(board[i]).length" class="tabs" aria-hidden="true">
            <bdi
              v-for="(mark, n) in tabs(board[i])"
              :key="n"
              :class="{ top: n === tabs(board[i]).length - 1 }"
            >
              {{ glyph(mark) }}
            </bdi>
          </span>
          <span v-if="reachable(i) && !board[i]" class="forecast" aria-hidden="true">
            <ArrowDown :size="14" :stroke-width="2.5" />
            <bdi>{{ glyph(landing(i)) }}</bdi>
            <span v-if="tabs(landing(i)).length" class="tabs">
              <bdi v-for="(mark, n) in tabs(landing(i))" :key="n">{{ glyph(mark) }}</bdi>
            </span>
          </span>
        </span>
        <span v-if="dock.goal || (reachable(i) && board[i])" class="readouts">
          <span v-if="dock.goal" class="flag">
            <Flag :size="13" aria-hidden="true" />
            <bdi>{{ glyph(dock.goal) }}</bdi>
            <Check v-if="matched(board[i], dock.goal, norm)" :size="13" aria-hidden="true" />
          </span>
          <span v-if="reachable(i) && board[i]" class="forecast" aria-hidden="true">
            <ArrowDown :size="13" />
            <bdi>{{ glyph(landing(i)) }}</bdi>
            <span v-if="tabs(landing(i)).length" class="notches">
              <i v-for="(_, n) in tabs(landing(i))" :key="n"></i>
            </span>
          </span>
        </span>
        <span v-if="blocked(i)" class="blocked" aria-hidden="true"><X :size="15" /></span>
      </button>
    </div>
    <span
      v-if="drag?.active"
      class="traveller held"
      aria-hidden="true"
      :style="{ left: drag.x + 'px', top: drag.y + 'px' }"
      >{{ glyph(piece) }}</span
    >
  </div>
  <div class="feedback" aria-live="polite">
    <span v-if="lit" class="fact">{{ stage.fact }}</span>
    <span v-else-if="error" class="error">{{ error }}</span>
    <span v-else-if="piece"
      >Carrying <bdi>{{ glyph(piece) }}</bdi
      >{{ isMark(piece) ? ' ' + describe(piece) : '' }} · Choose a connected dock.</span
    >
    <span v-else>{{ stage.instruction ?? 'Match each lamp to its flag.' }}</span>
  </div>
</template>

<style scoped>
.chart {
  flex: 1;
  min-height: 116px;
  display: grid;
  place-items: center;
  width: min(100%, 720px);
  margin: auto;
  padding: 48px 56px 83px;
  --size: clamp(47px, 6.3dvh, 60px);
}
.map {
  position: relative;
  width: min(100%, calc(var(--columns) * 265px));
  height: max(1px, calc(var(--rows) * clamp(129px, 17dvh, 176px)));
}
.lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.lines path {
  fill: none;
  stroke: #84a8ac;
  stroke-width: 2;
  stroke-dasharray: 4 6;
  stroke-linecap: round;
}
.lines .open path {
  stroke: #f1d390;
  stroke-width: 3;
}
.dock,
.current {
  position: absolute;
  transform: translate(-50%, -50%);
}
.current {
  color: #82dbe0;
  display: grid;
  background: #0b2836;
  border-radius: 50%;
  padding: 3px;
}
.current:empty {
  display: none;
}
.current.vertical {
  transform: translate(5px, -50%);
}
/* Keep narrow vertical channels readable when a goal occupies the water
   immediately below the upper dock. A short leader ties the wave to its route. */
.current.beside-flag {
  transform: translate(28px, -50%);
  padding: 2px;
}
.current.beside-flag.left-side {
  transform: translate(calc(-100% - 28px), -50%);
}
.current.beside-flag svg {
  width: 24px;
}
.current.beside-flag::before {
  content: '';
  position: absolute;
  width: 28px;
  right: 100%;
  top: 50%;
  border-top: 1px dashed #84a8ac;
}
.current.beside-flag.left-side::before {
  right: auto;
  left: 100%;
}
.dock {
  display: grid;
  place-items: center;
  width: max-content;
  min-width: var(--size);
  height: var(--size);
  padding: 0;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.dock:disabled {
  opacity: 1;
}
.dock:has(.multiple)::after {
  content: '';
  position: absolute;
  inset: auto -5px -20px;
  height: 24px;
}
.face,
.traveller {
  display: grid;
  place-items: center;
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
  background: radial-gradient(circle at 50% 40%, #fffef1 12%, #ffedc5 68%, #eab776);
  border: 2px solid #d5a467;
  box-shadow:
    inset 0 0 0 2px #fff3cc,
    0 3px #8e603c,
    0 0 14px #f7bb5835;
  color: #112d3a;
  font:
    700 calc(var(--size) * 0.63)/1 Georgia,
    serif;
  transition: transform 160ms ease;
}
.face {
  position: relative;
}
.face.loose {
  background: #d3efe9;
  color: #134a54;
  border-color: #7fbdb9;
  box-shadow: 0 3px #3d777a;
  border-radius: 50% 50% 12px 12px;
}
.tabs {
  position: absolute;
  top: calc(100% + 1px);
  display: flex;
  gap: 2px;
  justify-content: center;
  width: 100%;
  pointer-events: none;
}
.tabs bdi {
  display: grid;
  place-content: center;
  width: 24px;
  height: 23px;
  border: 1px solid #67b7b2;
  background: #d6f1ed;
  border-radius: 8px 8px 4px 4px;
  box-shadow: 0 2px #3c7077;
  font:
    bold 19px/1 Georgia,
    serif;
  color: #123647;
  transition: transform 160ms ease;
}
.tabs bdi.top {
  position: relative;
  border-color: #92f4df;
  background: #88e4d7;
  box-shadow: 0 2px #2c666e;
  transform: translateY(-3px);
}
.vacant .face {
  background: radial-gradient(circle at 50% 70%, #15384b, #071927);
  border: 2px solid #5e8792;
  box-shadow:
    inset 0 2px 6px #041422,
    0 2px 0 #14374b,
    0 0 0 4px #0e2d3e;
}
.available .face {
  outline: 2px solid #67d9c8;
  outline-offset: 3px;
}
.available.vacant .face {
  border: 2px dashed #7edaca;
  outline: none;
  background: #103142;
  box-shadow: 0 0 0 4px #0e2d3e;
}
.active .face:not(.multiple),
.active .face .top {
  transform: translateY(-5px);
  outline: 3px solid #67d9c8;
  outline-offset: 2px;
}
.active {
  z-index: 2;
}
.readouts,
.station {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
}
.readouts {
  gap: 4px;
  top: calc(100% + 9px);
  pointer-events: none;
}
.dock:has(.tabs) .readouts {
  top: calc(100% + 29px);
}
.flag,
.forecast {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-height: 26px;
  padding: 2px 6px;
  font:
    700 20px/1.1 Georgia,
    serif;
  border-radius: 4px;
}
.flag {
  min-width: 46px;
  background: var(--goal-gold);
  color: var(--goal-ink);
  box-shadow: 0 2px 3px #03182680;
}
.station {
  bottom: calc(100% + 9px);
  background: #0b2333;
  padding: 1px 3px;
  border-radius: 3px;
  color: var(--action-aqua);
  text-transform: uppercase;
  font: 700 11px/1.2 system-ui;
  letter-spacing: 0.12em;
}
.forecast {
  color: #9af4df;
  background: #18434c;
  border: 1px solid #68bcb5;
  pointer-events: none;
}
.notches {
  display: grid;
  gap: 2px;
}
.notches i {
  width: 5px;
  height: 5px;
  background: #99e4db;
  border-radius: 2px;
}
.face .forecast {
  background: transparent;
  border: none;
  padding: 0;
  font:
    700 calc(var(--size) * 0.53)/1 Georgia,
    serif;
  gap: 1px;
  color: #a0e3da;
}
.face .forecast > svg {
  flex: none;
  margin-left: -3px;
}
.face .forecast .tabs bdi {
  width: 21px;
  height: 21px;
  font-size: 17px;
  background: #18434c;
  color: #9af4df;
  border-style: dashed;
  box-shadow: none;
}
.blocked {
  position: absolute;
  top: -4px;
  right: -5px;
  display: grid;
  background: #883b32;
  color: #fff3d4;
  padding: 2px;
  border-radius: 50%;
}
.feedback {
  text-align: center;
  min-height: 2.8em;
  display: grid;
  place-items: center;
  color: var(--text-muted);
  font-size: var(--ui-feedback);
  line-height: 1.3;
  padding: 0 8px;
}
.feedback bdi {
  color: #ffdfaa;
  font: 600 1em/1 var(--font-display);
  margin-right: 3px;
}
.error {
  color: #ffbda0;
}
.traveller {
  position: fixed;
  z-index: 5;
  left: 0;
  top: 0;
  width: var(--size);
  height: var(--size);
  pointer-events: none;
  transform: translate(-50%, -65%);
}
@media (max-width: 500px) {
  .chart {
    padding-inline: 46px;
    --size: 48px;
  }
  .map {
    height: max(1px, calc(var(--rows) * clamp(132px, 16dvh, 146px)));
  }
  .flag {
    font-size: 18px;
    padding: 2px 5px;
  }
  .feedback {
    font-size: 14px;
    min-height: 3em;
  }
}
@media (max-width: 350px) {
  .chart {
    padding-inline: 42px;
  }
  .readouts {
    gap: 2px;
  }
  .flag,
  .forecast {
    padding-inline: 3px;
    gap: 2px;
  }
  .flag {
    min-width: 39px;
  }
  .forecast {
    font-size: 18px;
  }
}

@media (max-width: 500px) and (max-height: 590px) {
  .chart {
    padding-block: 30px 65px;
    --size: 44px;
  }
  .map {
    height: max(1px, calc(var(--rows) * 101px));
  }
  .tabs bdi {
    height: 20px;
    width: 22px;
    font-size: 18px;
  }
  .dock:has(.tabs) .readouts {
    top: calc(100% + 25px);
  }
  .flag,
  .forecast {
    min-height: 22px;
  }
  .feedback {
    min-height: 0;
    font-size: 13px;
  }
}
@container board-space (min-height: 481px) {
  .map {
    height: max(
      1px,
      min(
        calc(var(--rows) * clamp(129px, 17dvh, 176px)),
        max(calc(var(--rows) * 101px), calc(100cqh - 205px))
      )
    );
  }
}
@container board-space (max-height: 480px) {
  .chart {
    padding-block: 30px 65px;
    --size: 44px;
  }
  .map {
    height: max(1px, calc(var(--rows) * 101px));
  }
  .tabs bdi {
    height: 20px;
    width: 22px;
    font-size: 18px;
  }
  .dock:has(.tabs) .readouts {
    top: calc(100% + 25px);
  }
  .flag,
  .forecast {
    min-height: 22px;
  }
  .feedback {
    min-height: 0;
    font-size: 13px;
  }
}
/* A sparse board should fill a comfortable visual field, not stretch a
   tiny pair of lamps across the full desktop width. */
@container board-space (min-height: 340px) {
  .chart.sparse {
    --size: clamp(50px, 12cqh, 66px);
  }
  .chart.sparse .map {
    width: min(100%, calc(var(--columns) * 198px));
  }
}
</style>
