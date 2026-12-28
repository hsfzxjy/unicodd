<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { cargo, isMark, matched, move, type Board, type Normalize, type Stage } from './rules'

const props = defineProps<{ stage: Stage; board: Board; norm: Normalize; lit: boolean }>()
const emit = defineEmits<{ sail: [from: number, to: number, board: Board]; lift: [] }>()
const chart = ref<HTMLElement>()
const selected = ref<number>()
const error = ref('')
const drag = ref<{ id: number; source: number; x: number; y: number; active: boolean }>()
const flight = ref<HTMLElement>()
const travel = ref<Animation>()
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
const routes = computed(() =>
  props.stage.routes.map(([from, to, kind]) => {
    const a = positions.value[from]
    const b = positions.value[to]
    return { a, b, kind, from, to, center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  }),
)
const outcomes = computed(() =>
  selected.value === undefined
    ? []
    : docks.value.map((_, i) => move(props.stage, props.board, selected.value!, i, props.norm)),
)
const samples = computed(() =>
  (props.stage.dies ?? []).map((input) => ({
    input,
    ordered: props.norm(input, 'NFD'),
    pressed: props.norm(input, 'NFC'),
  })),
)
const showOrder = computed(() => samples.value.some((row) => row.ordered !== row.input))
const preview = computed(() => {
  for (const [i, result] of outcomes.value.entries()) {
    const station = docks.value[i].kind
    if (station && !('error' in result)) {
      return { station, input: props.board[i] + piece.value, output: result.board[i] }
    }
  }
})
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
// Some fonts place the long solidus beside its base. Draw the stroke over
// the base while preserving the original string in the DOM and on the board.
function struckBase(text: string) {
  const parts = props.norm(text, 'NFD')
  return /^[O→=]\u0338$/u.test(parts) ? parts[0] : undefined
}
function tall(text: string) {
  const marks = [...props.norm(text, 'NFD')].filter(isMark)
  return marks.length > 1 && marks.some((mark) => mark !== '\u0338')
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
function parts(text: string) {
  return [...text].map((s) => ({ face: glyph(s), name: describe(s), loose: isMark(s) }))
}
function label(i: number) {
  const dock = docks.value[i]
  const text = props.board[i]
  return [
    'Dock ' + (i + 1),
    dock.kind,
    describe(text) || 'empty',
    dock.goal && 'target ' + describe(dock.goal),
    text && 'carries ' + describe(cargo(text)),
    reachable(i) && 'available',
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
function center(index: number) {
  const face = chart.value!.querySelector<HTMLElement>('[data-dock="' + index + '"] .face')!
  const bounds = face.getBoundingClientRect()
  return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 }
}
function fly(from: number, to: number, value: string) {
  if (!flight.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const a = center(from)
  const b = center(to)
  const token = flight.value
  travel.value?.cancel()
  token.textContent = glyph(value)
  const transform = (x: number, y: number, scale: number) =>
    'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) scale(' + scale + ')'
  travel.value = token.animate(
    [
      { transform: transform(a.x, a.y, 1), opacity: 1 },
      { transform: transform((a.x + b.x) / 2, (a.y + b.y) / 2 - 18, 1.15), opacity: 1 },
      { transform: transform(b.x, b.y, 0.62), opacity: 0 },
    ],
    { duration: 300, easing: 'ease-out' },
  )
}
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
  fly(from, i, result.piece)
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
    ref="chart"
    @keydown.esc="reset"
    @pointermove="track"
    @pointerup="release"
    @pointercancel="reset"
  >
    <div class="map" :style="{ '--columns': span.width, '--rows': span.height }">
      <svg class="lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <g
          v-for="(r, i) in routes"
          :key="i"
          :class="{
            open:
              (selected === r.from && reachable(r.to)) || (selected === r.to && reachable(r.from)),
          }"
        >
          <line
            :x1="r.a.x"
            :y1="r.a.y"
            :x2="r.b.x"
            :y2="r.b.y"
            vector-effect="non-scaling-stroke"
          />
        </g>
      </svg>
      <span
        v-for="(r, i) in routes"
        :key="i"
        class="current"
        :class="{ vertical: r.a.x === r.b.x }"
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
        <span class="face" :class="{ mark: isMark([...board[i]][0] ?? ''), tall: tall(board[i]) }"
          ><bdi :data-struck="struckBase(board[i])">{{ glyph(board[i]) }}</bdi></span
        >
        <span v-if="dock.goal" class="flag" :class="{ tall: tall(dock.goal) }"
          ><bdi :data-struck="struckBase(dock.goal)">{{ glyph(dock.goal) }}</bdi
          ><span v-if="matched(board[i], dock.goal, norm)">✓</span></span
        >
        <span v-if="dock.kind" class="station">{{ dock.kind }}</span>
        <span
          v-if="[...board[i]].length > 1 || [...norm(board[i], 'NFD')].length > 1"
          class="parts"
        >
          <bdi v-for="(s, n) in [...board[i]]" :key="n">{{ glyph(s) }}</bdi>
        </span>
      </button>
    </div>
    <span ref="flight" class="traveller" aria-hidden="true"></span>
    <span
      v-if="drag?.active"
      class="traveller held"
      aria-hidden="true"
      :style="{ left: drag.x + 'px', top: drag.y + 'px' }"
      >{{ glyph(piece) }}</span
    >
  </div>
  <div
    v-if="samples.length"
    class="plate"
    :class="{ ordered: showOrder }"
    aria-label="Press examples"
  >
    <span class="plate-title">Press</span>
    <div class="examples">
      <div
        v-for="row in samples"
        :key="row.input"
        class="example"
        :class="{ currentSample: preview?.input === row.input }"
      >
        <span class="pieces">
          <bdi v-for="(token, i) of parts(row.input)" :key="i" :class="{ loose: token.loose }">{{
            token.face
          }}</bdi>
        </span>
        <span class="arrow" aria-hidden="true">→</span>
        <template v-if="showOrder">
          <span class="pieces">
            <bdi
              v-for="(token, i) of parts(row.ordered)"
              :key="i"
              :class="{ loose: token.loose }"
              >{{ token.face }}</bdi
            >
          </span>
          <span class="arrow" aria-hidden="true">→</span>
        </template>
        <span class="pieces result">
          <bdi
            v-for="(token, i) of parts(row.pressed)"
            :key="i"
            :class="{ loose: token.loose }"
            :data-struck="struckBase([...row.pressed][i])"
            >{{ token.face }}</bdi
          >
        </span>
      </div>
    </div>
  </div>
  <div class="feedback" aria-live="polite">
    <span v-if="lit" class="fact">{{ stage.fact }}</span>
    <span v-else-if="error" class="error">{{ error }}</span>
    <span v-else-if="preview" class="landing">
      {{ preview.station === 'press' ? 'Press' : 'Split' }}
      <span class="pieces"
        ><bdi v-for="(token, i) of parts(preview.input)" :key="i" :class="{ loose: token.loose }">{{
          token.face
        }}</bdi></span
      >
      <span class="arrow">→</span>
      <span class="pieces result"
        ><bdi
          v-for="(token, i) of parts(preview.output)"
          :key="i"
          :class="{ loose: token.loose }"
          :data-struck="struckBase([...preview.output][i])"
          >{{ token.face }}</bdi
        ></span
      >
    </span>
    <span v-else-if="piece"
      >Carrying <bdi>{{ glyph(piece) }}</bdi
      >{{ isMark(piece) ? ' ' + describe(piece) : '' }} · Choose a connected dock.</span
    >
    <span v-else-if="!lit && stage.instruction">{{ stage.instruction }}</span>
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
  padding: calc(var(--size) / 2 + 5px) 58px calc(var(--size) / 2 + 29px);
  --size: clamp(52px, 7.5dvh, 73px);
}
.chart:has(.station) {
  padding-top: calc(var(--size) / 2 + 24px);
}
.plate {
  display: flex;
  justify-content: center;
  gap: 12px;
  align-items: center;
  border-top: 1px solid #477984;
  border-bottom: 1px solid #477984;
  padding: 6px 12px;
  margin: 3px auto;
  max-width: 100%;
}
.plate-title {
  color: #82dbd0;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  font-weight: 700;
}
.examples {
  display: flex;
  align-items: center;
  gap: 20px;
}
.example,
.pieces,
.landing {
  display: inline-flex;
  justify-content: center;
  gap: 5px;
  align-items: center;
}
.pieces {
  gap: 2px;
}
.pieces bdi {
  display: inline-grid;
  place-items: center;
  border: 1px solid #3c6675;
  border-radius: 4px;
  min-width: 24px;
  min-height: 27px;
  background: #193e50;
  color: #fff3d4;
  font:
    bold 18px/1.1 Georgia,
    serif;
  padding: 1px 3px;
}
.pieces bdi.loose {
  color: #ffc97b;
}
.result bdi {
  background: #f9dfae;
  color: #112d3a;
  border-color: #d5a467;
}
.result bdi.loose {
  color: #86351d;
}
.pieces bdi[data-struck] {
  width: auto;
  height: auto;
}
.arrow {
  color: #7dabb2;
  font-size: 16px;
}
.currentSample .arrow {
  color: #ffd58a;
}
.currentSample .result bdi {
  box-shadow: 0 0 8px #f4c17588;
}
.landing {
  text-transform: none;
  color: #a4e4de;
}
.map {
  position: relative;
  width: min(100%, calc(var(--columns) * 265px));
  height: max(1px, calc(var(--rows) * clamp(104px, 14dvh, 155px)));
}
.lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.lines line {
  stroke: #84a8ac;
  stroke-width: 2;
  stroke-dasharray: 4 6;
  stroke-linecap: round;
}
.lines .open line {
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
.dock {
  display: grid;
  grid-template: 100% / 100%;
  place-items: center;
  width: var(--size);
  height: var(--size);
  padding: 0;
  background: none;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.dock:disabled {
  opacity: 1;
}
.face,
.traveller {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: radial-gradient(circle at 42% 34%, #fff8df 10%, #f3d9ac 82%);
  border: 3px solid #d5a467;
  box-shadow:
    inset 0 0 0 2px #fff3cc,
    0 3px 0 #8e603c,
    0 6px 0 2px #061826,
    0 8px 18px #01132188;
  color: #112d3a;
  font:
    700 calc(var(--size) * 0.63)/1 Georgia,
    serif;
  transition:
    transform 0.15s,
    box-shadow 0.15s;
}
.face bdi {
  transform: translateY(-0.04em);
}
bdi[data-struck] {
  display: grid;
  place-items: center;
  position: relative;
  width: 1em;
  height: 1em;
  overflow: hidden;
  -webkit-text-fill-color: transparent;
}
bdi[data-struck]::before,
bdi[data-struck]::after {
  position: absolute;
  -webkit-text-fill-color: currentColor;
}
bdi[data-struck]::before {
  content: attr(data-struck);
}
bdi[data-struck]::after {
  content: '';
  width: 0.075em;
  height: 1em;
  background: currentColor;
  transform: rotate(30deg);
}
.face.mark {
  color: #924229;
  font-size: calc(var(--size) * 0.74);
}
.face.tall {
  font-size: calc(var(--size) * 0.53);
}
.face.tall bdi {
  transform: translateY(0.11em);
}
.face.mark.tall bdi {
  transform: translateY(0.19em);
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
  box-shadow:
    0 0 0 4px #67d9c8,
    0 0 16px #47cbb380;
}
.active .face {
  transform: translateY(-6px);
  box-shadow:
    0 0 0 4px #ffbd62,
    0 9px 14px #0007;
}
.active {
  z-index: 2;
}
.flag {
  position: absolute;
  top: -10px;
  left: 75%;
  padding: 1px 7px 3px;
  min-width: 30px;
  display: flex;
  gap: 3px;
  align-items: center;
  justify-content: center;
  background: #102a38;
  border: 1.5px solid #f3c479;
  border-radius: 3px 7px 7px 3px;
  color: #ffe2a5;
  font:
    700 23px/1.1 Georgia,
    serif;
  box-shadow: 0 2px 3px #03182680;
}
.filled .flag {
  background: #ffce7b;
  color: #10344b;
}
.flag.tall {
  padding-top: 5px;
}
.filled .flag span {
  font: 700 13px/1 system-ui;
}
.parts,
.station {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  white-space: nowrap;
}
.station {
  bottom: calc(100% + 4px);
  background: #0b2333;
  padding: 1px 3px;
  border-radius: 3px;
  color: #82dbd0;
  text-transform: uppercase;
  font: 700 11px/1.2 system-ui;
  letter-spacing: 0.12em;
}
.parts {
  top: calc(100% + 7px);
}
.parts bdi {
  background: #173f51;
  color: #edf6ec;
  padding: 2px 5px;
  border-radius: 4px;
  font:
    600 16px/1.1 Georgia,
    serif;
}
.parts bdi:last-child {
  background: #ffca7e;
  color: #123144;
}
.feedback {
  text-align: center;
  min-height: 2.8em;
  display: grid;
  place-items: center;
  color: #c6e0e1;
  font-size: 15px;
  line-height: 1.3;
  padding: 0 8px;
}
.feedback bdi {
  color: #ffdfaa;
  font:
    bold 21px/1 Georgia,
    serif;
  margin-right: 4px;
}
.feedback .pieces bdi {
  margin-right: 0;
  font-size: 18px;
  color: #fff3d4;
}
.feedback .result bdi {
  color: #112d3a;
}
.feedback .pieces .loose {
  color: #ffc97b;
}
.feedback .result .loose {
  color: #86351d;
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
  opacity: 0;
  pointer-events: none;
}
.held {
  opacity: 1;
  transform: translate(-50%, -65%);
}
@media (max-width: 500px) {
  .plate {
    gap: 8px;
    padding: 5px;
  }
  .examples {
    flex-direction: column;
    gap: 4px;
  }
  .example {
    gap: 4px;
  }
  .ordered .pieces bdi {
    min-width: 21px;
  }
  .chart {
    padding-inline: 42px 48px;
    --size: 54px;
  }
  .map {
    height: max(1px, calc(var(--rows) * clamp(104px, 14dvh, 133px)));
  }
  .flag {
    font-size: 21px;
    padding: 2px 5px;
    min-width: 28px;
  }
  .feedback {
    font-size: 14px;
    min-height: 3em;
  }
}
@media (max-width: 500px) and (max-height: 780px) {
  .chart {
    --size: 50px;
    padding-bottom: 48px;
  }
  .chart:has(.station) {
    padding-top: 40px;
  }
  .map {
    height: max(1px, calc(var(--rows) * 102px));
  }
  .parts {
    top: calc(100% + 6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .face {
    transition: none;
  }
}
</style>
