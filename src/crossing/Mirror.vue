<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, ArrowRight, Link2, Unlink2 } from '@lucide/vue'
import type { Board, Normalize, Stage } from './rules'
import { boxes, directions, mirrorMove, proof, wrap } from './mirror'

const props = defineProps<{ stage: Stage; board: Board; norm: Normalize; lit: boolean }>()
const emit = defineEmits<{ sail: [from: number, to: number, board: Board]; lift: [] }>()
const spec = computed(() => props.stage.mirror!)
const selected = ref<number>()
const direction = ref(0)
const error = ref('')
const spans = computed(() => boxes(props.board))
const letters = computed(() =>
  [...spec.value.source].map((glyph, index) => {
    const box = spans.value.find((box) => box.start <= index && box.end >= index)
    return { glyph, index, box }
  }),
)
const words = computed(() => {
  let index = 0
  return spec.value.source.split(' ').map((word) => {
    index += word.length
    const gap = index++
    return { word, gap, joined: props.board[0]?.[gap] === '\u00a0' }
  })
})
const drawing = computed(() =>
  spec.value.kind === 'direction' ? proof(spec.value.source, props.board) : '',
)
const layouts = computed(() => {
  const sign = spec.value
  if (sign.kind !== 'wrap') return []
  return sign.widths.map((width, i) => ({
    width,
    target: sign.goal[i],
    current: wrap(props.board[0], width),
  }))
})
function clear() {
  selected.value = undefined
  error.value = ''
}
watch(() => props.board, clear)
function change(from: number, to: number) {
  const result = mirrorMove(spec.value, props.board, from, to)
  clear()
  if ('error' in result) error.value = result.error
  else emit('sail', from, to, result.board)
}
function choose(index: number) {
  const box = letters.value[index].box
  if (box) return change(box.start, -1)
  if (selected.value === index) return clear()
  if (selected.value === undefined) {
    error.value = ''
    selected.value = index
    emit('lift')
  } else {
    const start = Math.min(index, selected.value)
    const end = Math.max(index, selected.value)
    change(start, end * directions.length + direction.value)
  }
}
</script>

<template>
  <div class="signs" @keydown.esc="clear">
    <template v-if="spec.kind === 'direction'">
      <div class="pair">
        <div class="display target" aria-label="Gold sign">
          <bdi v-for="(glyph, index) in spec.goal" :key="index">{{ glyph }}</bdi>
        </div>
        <div class="display live" aria-label="Current sign" aria-live="polite">
          <bdi
            v-for="(glyph, index) in drawing"
            :key="index"
            :class="{ match: spec.goal[index] === glyph }"
            >{{ glyph }}</bdi
          >
        </div>
      </div>
      <div class="rail" role="group" aria-label="Original character order">
        <button
          v-for="{ glyph, index, box } in letters"
          :key="index"
          :data-letter="index"
          :disabled="lit"
          :aria-pressed="selected === index"
          :aria-label="
            box
              ? 'Remove ' + box.direction + ' box around ' + glyph
              : 'Position ' + (index + 1) + ', ' + glyph
          "
          :class="[box?.direction, { start: box?.start === index, end: box?.end === index }]"
          @click="choose(index)"
        >
          <bdi>{{ glyph }}</bdi>
        </button>
      </div>
      <div class="directions" role="group" aria-label="Reading direction">
        <button
          v-for="(dir, i) in directions"
          :key="dir"
          :disabled="lit"
          :aria-pressed="direction === i"
          @click="direction = i"
        >
          <ArrowLeft v-if="dir === 'rtl'" :size="17" />
          <ArrowRight v-if="dir === 'ltr'" :size="17" />
          {{ ['Right to left', 'Left to right', 'Auto'][i] }}
        </button>
      </div>
    </template>
    <template v-else>
      <div class="posters">
        <div
          v-for="layout in layouts"
          :key="layout.width"
          class="poster"
          :style="{ '--columns': layout.width }"
        >
          <span class="width">{{ layout.width }} spaces</span>
          <div class="paper target" aria-label="Gold sign">
            <span v-for="(row, i) in layout.target" :key="i">{{ row }}</span>
          </div>
          <div class="paper live" aria-label="Current sign" aria-live="polite">
            <span
              v-for="(row, i) in layout.current"
              :key="i"
              :class="{ match: layout.target[i] === row }"
              >{{ row }}</span
            >
          </div>
        </div>
      </div>
      <div class="words">
        <template v-for="({ word, gap, joined }, i) in words" :key="gap">
          <span>{{ word }}</span>
          <button
            v-if="i < words.length - 1"
            :data-gap="gap"
            :disabled="lit"
            :aria-pressed="joined"
            :aria-label="(joined ? 'Separate ' : 'Join ') + word + ' and ' + words[i + 1].word"
            @click="change(gap, 0)"
          >
            <Link2 v-if="joined" :size="18" /><Unlink2 v-else :size="18" />
          </button>
        </template>
      </div>
    </template>
  </div>
  <div class="feedback" aria-live="polite">
    <span v-if="lit" class="fact">{{ stage.fact }}</span>
    <span v-else-if="error" class="error">{{ error }}</span>
    <span v-else-if="selected !== undefined">Choose the other end of the box.</span>
    <span v-else-if="spec.kind === 'direction' && board.length"
      >Tap a box to lift it off. The letters stay in place.</span
    >
    <span v-else-if="stage.instruction">{{ stage.instruction }}</span>
    <span v-else-if="spec.kind === 'direction'"
      >{{ spec.boxes - board.length }} of {{ spec.boxes }} boxes free.</span
    >
  </div>
</template>

<style scoped>
.signs {
  flex: 1;
  min-height: 260px;
  width: min(100%, 600px);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: clamp(15px, 3dvh, 30px);
  padding-block: 10px;
  --cell: clamp(22px, 7.2vw, 46px);
}
.pair {
  display: grid;
  gap: 8px;
}
.display {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px 10px;
  font:
    600 clamp(21px, 6vw, 34px)/1.2 Georgia,
    'Segoe UI',
    serif;
  border-radius: 6px;
  letter-spacing: 0.02em;
}
.display bdi {
  width: min(7vw, 40px);
  text-align: center;
}
.target {
  border: 1px solid #e6b574;
  background: #eabe6814;
  color: #ffdb9c;
}
.live {
  color: #fff3d4;
  background: #0e2d3e;
  border: 1px solid #345b6c;
}
.match {
  color: #88e5d7;
}
.rail,
.directions,
.words {
  display: flex;
  justify-content: center;
  align-items: center;
}
.rail button {
  position: relative;
  color: #f8eaca;
  border-radius: 3px;
  font:
    bold clamp(18px, 5vw, 26px)/1 Georgia,
    'Segoe UI',
    serif;
  width: var(--cell);
  padding: 0;
  min-width: 0;
  border: 2px solid transparent;
  box-shadow: inset 0 0 0 1px #365b69;
}
.rail button[aria-pressed='true'] {
  background: #e8b96f;
  color: #112d3a;
}
.rail .rtl,
.rail .ltr,
.rail .auto {
  border-block-color: var(--ink);
  color: var(--ink);
  background: #10394d;
  border-radius: 0;
  box-shadow: none;
}
.rail .rtl {
  --ink: #86e3d1;
}
.rail .ltr {
  --ink: #f6b690;
}
.rail .auto {
  --ink: #d3b3ef;
}
.rail button.start {
  border-left-color: var(--ink);
  border-radius: 6px 0 0 6px;
}
.rail button.end {
  border-right-color: var(--ink);
  border-radius: 0 6px 6px 0;
}
.rail button.start.end {
  border-radius: 6px;
}
.rail button.rtl.start::before,
.rail button.ltr.end::before,
.rail button.auto.start::before {
  content: '←';
  color: var(--ink);
  position: absolute;
  bottom: 100%;
  font: 15px/1.1 system-ui;
}
.rail button.ltr.end::before {
  content: '→';
}
.rail button.auto.start::before {
  content: 'A';
}
.directions {
  gap: 6px;
}
.directions button {
  color: #d5e8e7;
  border: 1px solid #376372;
  padding-inline: 8px;
  font-size: 13px;
}
.directions button[aria-pressed='true'] {
  background: #184356;
  border-color: #83d9cd;
  color: #a4f4e4;
}
.posters {
  display: flex;
  gap: clamp(8px, 3vw, 22px);
  align-items: stretch;
}
.poster {
  display: grid;
  grid-template-rows: auto 1fr 1fr;
  gap: 6px;
  font:
    bold clamp(14px, 4vw, 22px)/1.3 Consolas,
    monospace;
}
.paper {
  display: grid;
  justify-content: center;
  align-content: start;
  text-align: left;
  border-radius: 6px;
  padding: 8px;
  min-height: 3.9em;
}
.paper span {
  width: calc(var(--columns) * 1ch);
  white-space: pre;
}
.width {
  color: #9dc5c8;
  font: 600 13px system-ui;
}
.words {
  font:
    bold clamp(13px, 4vw, 22px)/1 Consolas,
    monospace;
  white-space: nowrap;
}
.words button {
  padding: 0;
  width: clamp(29px, 9.5vw, 45px);
  color: #8db4bc;
}
.words button[aria-pressed='true'] {
  color: #ffd288;
  background: #63452899;
}
.feedback {
  min-height: 3em;
  display: grid;
  place-items: center;
  color: #c6e0e1;
  font-size: 15px;
  line-height: 1.3;
  text-wrap: balance;
}
.error {
  color: #ffbda0;
}
.signs button:disabled {
  opacity: 1;
}
@media (max-width: 370px) {
  .directions button {
    font-size: 12px;
    padding-inline: 5px;
    gap: 3px;
  }
  .signs {
    --cell: 7.4vw;
  }
  .rail {
    gap: 1px;
  }
}
</style>
