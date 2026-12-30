<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, ArrowRight, Flag, Link2, Unlink2 } from '@lucide/vue'
import type { Board, Normalize, Stage } from './rules'
import { hinges, mirrorMove, panels, wrap } from './mirror'

const props = defineProps<{ stage: Stage; board: Board; norm: Normalize; lit: boolean }>()
const emit = defineEmits<{ sail: [from: number, to: number, board: Board]; lift: [] }>()
const spec = computed(() => props.stage.mirror!)
const error = ref('')
const hover = ref<number>()
const hoveredLetter = ref<number>()
const source = computed(() => spec.value.source)
const gaps = computed(() => hinges(source.value))
const parts = computed(() =>
  spec.value.kind === 'direction' ? panels(source.value, props.board) : [],
)
const visual = computed(() => parts.value.flatMap((panel) => panel.glyphs))
const words = computed(() => {
  let index = 0
  return source.value.split(' ').map((word) => {
    index += word.length
    const gap = index++
    return { word, gap, joined: props.board[0]?.[gap] === '\u00a0' }
  })
})
const layouts = computed(() => {
  const sign = spec.value
  if (sign.kind !== 'wrap') return []
  return sign.widths.map((width, i) => ({
    width,
    target: sign.goal[i],
    current: wrap(props.board[0], width),
  }))
})
const changed = computed(() => {
  if (hover.value === undefined || props.lit || spec.value.kind !== 'direction') return []
  const result = mirrorMove(spec.value, props.board, hover.value, 0)
  if ('error' in result) return []
  const next = panels(source.value, result.board).flatMap((panel) => panel.glyphs)
  return next
    .filter(
      (item, i) => item.index !== visual.value[i].index || item.glyph !== visual.value[i].glyph,
    )
    .map((item) => item.index)
})
function change(gap: number) {
  const result = mirrorMove(spec.value, props.board, gap, 0)
  hover.value = undefined
  error.value = ''
  if ('error' in result) error.value = result.error
  else emit('sail', gap, 0, result.board)
}
watch(
  () => props.board,
  () => {
    error.value = ''
    hoveredLetter.value = undefined
    hover.value = undefined
  },
)
function ink(index: number) {
  const glyph = source.value[index]
  if (/\d/u.test(glyph)) return 'digits'
  if (/[<>]/u.test(glyph)) return 'angle'
  if (/[A-Z]/u.test(glyph)) return 'latin'
  return 'hebrew'
}
function trace(index: number) {
  return hoveredLetter.value === index || changed.value.includes(index)
}
</script>

<template>
  <div class="signs">
    <template v-if="spec.kind === 'direction'">
      <div class="track" :style="{ '--count': source.length }">
        <div class="target sign" aria-label="Goal sign">
          <div class="label"><Flag :size="15" /> Goal</div>
          <div class="letters">
            <bdi v-for="(glyph, index) in spec.goal" :key="index">{{ glyph }}</bdi>
          </div>
        </div>
        <div class="live sign" aria-label="Current sign">
          <div class="label">Now</div>
          <TransitionGroup tag="div" class="letters" aria-live="polite">
            <bdi
              v-for="(item, position) in visual"
              :key="item.index"
              :class="[
                ink(item.index),
                { match: spec.goal[position] === item.glyph, trace: trace(item.index) },
              ]"
              @pointerenter="hoveredLetter = item.index"
              @pointerleave="hoveredLetter = undefined"
            >
              {{ item.glyph }}
            </bdi>
          </TransitionGroup>
        </div>
        <svg
          class="threads"
          :viewBox="'0 0 ' + source.length * 20 + ' 30'"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            v-for="(item, pos) in visual"
            :key="item.index"
            :class="[ink(item.index), { trace: trace(item.index) }]"
            :d="
              'M' +
              (pos * 20 + 10) +
              ' 0 C' +
              (pos * 20 + 10) +
              ' 15 ' +
              (item.index * 20 + 10) +
              ' 15 ' +
              (item.index * 20 + 10) +
              ' 30'
            "
          />
        </svg>
        <div class="rail" role="group" aria-label="Original character order">
          <div
            v-for="panel in parts"
            :key="panel.start"
            class="panel"
            :class="panel.direction"
            :style="{ flex: panel.end - panel.start }"
          >
            <bdi
              v-for="offset in panel.end - panel.start"
              :key="offset"
              :class="[
                ink(panel.start + offset - 1),
                {
                  first: panel.start + offset - 1 === panel.first,
                  trace: trace(panel.start + offset - 1),
                },
              ]"
              @pointerenter="hoveredLetter = panel.start + offset - 1"
              @pointerleave="hoveredLetter = undefined"
            >
              {{ source[panel.start + offset - 1] }}
            </bdi>
            <div
              class="direction"
              :aria-label="panel.direction === 'rtl' ? 'Right to left' : 'Left to right'"
            >
              <ArrowLeft v-if="panel.direction === 'rtl'" :size="17" />
              <ArrowRight v-else :size="17" />
            </div>
          </div>
          <button
            v-for="gap in gaps"
            :key="gap"
            class="hinge"
            :data-gap="gap"
            :style="{ left: (100 * gap) / source.length + '%' }"
            :disabled="lit"
            :aria-pressed="board.includes(String(gap))"
            :aria-label="
              (board.includes(String(gap)) ? 'Join ' : 'Divide ') +
              source[gap - 1] +
              ' and ' +
              source[gap]
            "
            @pointerenter="hover = gap"
            @pointerleave="hover = undefined"
            @focus="hover = gap"
            @blur="hover = undefined"
            @click="change(gap)"
          >
            <span class="lever"></span>
          </button>
        </div>
        <div class="rail-label">Original order</div>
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
          <div class="paper target" aria-label="Goal sign">
            <div class="label"><Flag :size="14" /> Goal</div>
            <span v-for="(row, i) in layout.target" :key="i">{{ row }}</span>
          </div>
          <div class="paper live" aria-label="Current sign" aria-live="polite">
            <div class="label">Now</div>
            <span
              v-for="(row, i) in layout.current"
              :key="i"
              :class="{ match: layout.target[i] === row }"
              >{{ row }}</span
            >
          </div>
        </div>
      </div>
      <div class="words" :class="{ long: words.length > 8 }">
        <span class="word-unit" v-for="({ word, gap, joined }, i) in words" :key="gap">
          <bdi>{{ word }}</bdi>
          <button
            v-if="i < words.length - 1"
            :data-gap="gap"
            :disabled="lit"
            :aria-pressed="joined"
            :aria-label="(joined ? 'Separate ' : 'Join ') + word + ' and ' + words[i + 1].word"
            @click="change(gap)"
          >
            <Link2 v-if="joined" :size="17" /><Unlink2 v-else :size="17" />
          </button>
        </span>
      </div>
    </template>
  </div>
  <div class="feedback" aria-live="polite">
    <span v-if="lit" class="fact">{{ stage.fact }}</span>
    <span v-else-if="error" class="error">{{ error }}</span>
    <span v-else>{{ stage.instruction }}</span>
  </div>
</template>
<style scoped>
.signs {
  flex: 1;
  width: min(100%, 560px);
  display: grid;
  place-items: center;
  align-content: center;
  justify-items: center;
  gap: 20px;
  padding-block: 8px;
}
.track {
  width: min(100%, calc(var(--count) * 47px));
  font:
    600 clamp(21px, 6vw, 32px)/1.2 Georgia,
    'Segoe UI',
    serif;
  position: relative;
  padding-bottom: 48px;
}
.label {
  font: var(--weight-label) var(--ui-label)/1.1 var(--font-ui);
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 5px;
  padding-block: 3px 4px;
}
.sign {
  border-radius: 7px;
  padding-block: 5px 8px;
}
.letters,
.rail,
.panel,
.words {
  display: flex;
  align-items: center;
  justify-content: center;
}
.letters bdi,
.panel bdi {
  flex: 1 0 0;
  min-width: 0;
  text-align: center;
}
.target {
  color: var(--goal-ink);
  background: var(--goal-gold);
  box-shadow: 0 3px #a47645;
}
.live {
  color: #fff3d4;
  margin-top: 12px;
  background: #103448;
  box-shadow: inset 0 0 0 1px #365b69;
}
.live .label {
  color: #d3e5e9;
}
.live .match {
  background: #66e4d31c;
  box-shadow: inset 0 -2px #87dbcb;
}
.letters bdi {
  border-radius: 3px;
  padding-block: 1px;
}
.live .letters bdi {
  color: var(--ink);
}
.live .letters .trace {
  color: var(--goal-ink);
}
.rail-label {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -16px;
  font: 600 12px/1.2 system-ui;
  color: #b7d6da;
}
.v-move {
  transition: transform 320ms ease;
}
.hebrew {
  --ink: #83e9da;
}
.angle {
  --ink: #ffc287;
}
.digits {
  --ink: #d7bcf3;
}
.latin {
  --ink: #fff4d9;
}
.letters .trace,
.panel .trace {
  color: var(--goal-ink);
  background: var(--ink);
  border-radius: 4px;
}
.threads {
  width: 100%;
  height: 32px;
  display: block;
  overflow: visible;
}
.threads path {
  stroke: var(--ink);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
  fill: none;
  opacity: 0.52;
}
.threads .trace {
  stroke-width: 2.5;
  opacity: 1;
}
.rail {
  position: relative;
  width: 100%;
}
.panel {
  position: relative;
  min-width: 0;
  border-radius: 6px;
  box-shadow: inset 0 0 0 1px #456d7d;
  padding-block: 7px 8px;
  background: #0c2b3c;
}
.panel bdi {
  color: var(--ink);
}
.panel .first {
  text-decoration: underline;
  text-underline-offset: 4px;
  text-decoration-thickness: 2px;
}
.direction {
  position: absolute;
  top: 100%;
  width: 100%;
  display: flex;
  align-items: center;
  color: #a4d8d9;
  padding-top: 5px;
}
.direction::before {
  content: '';
  height: 1px;
  background: currentColor;
  flex: 1;
  margin-left: 4px;
}
.rtl .direction {
  flex-direction: row-reverse;
  color: #83e9da;
}
.rtl .direction::before {
  margin-left: 0;
  margin-right: 4px;
}
.hinge {
  position: absolute;
  top: 100%;
  transform: translateX(-50%);
  width: min(100% / var(--count), 44px);
  height: 44px;
  padding: 0;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  z-index: 1;
}
.lever {
  position: relative;
  width: 17px;
  height: 15px;
  margin-bottom: 1px;
  background: #32596b;
  border-radius: 6px 6px 3px 3px;
  border: 1px solid #78a5b2;
  box-shadow: 0 2px #061826;
}
.lever::before {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 100%;
  height: 9px;
  width: 3px;
  transform: translateX(-50%);
  background: #78a5b2;
  border-radius: 2px;
  transition: height 0.2s ease;
}
.hinge[aria-pressed='true'] .lever,
.hinge:hover .lever,
.hinge:focus-visible .lever {
  background: #7de1d6;
  border-color: #b6f5ea;
}
.hinge[aria-pressed='true'] .lever::before {
  background: #7de1d6;
  height: calc(clamp(21px, 6vw, 32px) * 1.2 + 44px);
}
.hinge:focus-visible {
  outline-offset: 0;
}
.hinge:not(:disabled):hover .lever::before,
.hinge:focus-visible .lever::before {
  background: #adeadb;
}
.posters {
  display: flex;
  gap: clamp(8px, 3vw, 22px);
  align-items: stretch;
}
.poster {
  display: grid;
  grid-template-rows: auto 1fr 1fr;
  gap: 9px;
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
  padding: 6px 10px 9px;
  margin: 0;
}
.paper span {
  width: calc(var(--columns) * 1ch);
  white-space: pre;
}
.width {
  color: var(--text-secondary);
  font: var(--weight-label) var(--ui-label) var(--font-ui);
}
.words {
  font:
    bold clamp(11px, 3.7vw, 21px)/1 Consolas,
    monospace;
  white-space: nowrap;
  flex-wrap: wrap;
  max-width: 100%;
}
.word-unit {
  display: inline-flex;
  align-items: center;
  flex: none;
}
.words.long {
  max-width: min(100%, 540px);
}
.words button {
  padding: 0;
  width: clamp(25px, 8.1vw, 45px);
  color: #9dc4cb;
}
.words button[aria-pressed='true'] {
  color: #96f2db;
  background: #1b4b58;
}
.feedback {
  min-height: 3em;
  display: grid;
  place-items: center;
  color: var(--text-muted);
  font-size: var(--ui-feedback);
  line-height: 1.3;
  text-wrap: balance;
}
.track {
  margin-bottom: 16px;
}
.error {
  color: #ffbda0;
}
.signs button:disabled {
  opacity: 1;
}

@media (max-width: 500px) and (max-height: 780px) {
  .signs:has(.words.long) {
    gap: 10px;
    padding-block: 4px;
  }
  .signs:has(.words.long) .poster {
    gap: 5px;
  }
  .signs:has(.words.long) .paper {
    padding-block: 4px 5px;
  }
  .words.long button {
    min-height: 36px;
  }
}
@media (max-width: 500px) and (max-height: 590px) {
  .signs {
    gap: 8px;
    padding-block: 2px;
  }
  .track {
    margin-bottom: 4px;
  }
  .poster {
    gap: 4px;
  }
  .signs:has(.words.long) .poster {
    font-size: 12px;
    line-height: 1.2;
  }
  .words.long button {
    min-height: 32px;
    width: 25px;
  }
  .words.long {
    font-size: 11px;
    gap: 1px 0;
  }
  .paper {
    padding-block: 4px;
  }
  .threads {
    height: 24px;
  }
  .feedback {
    min-height: 0;
    font-size: 13px;
  }
}
@container board-space (min-height: 481px) and (max-height: 600px) {
  .signs {
    gap: 12px;
    padding-block: 4px;
  }
  .track {
    margin-bottom: 8px;
  }
  .poster {
    gap: 6px;
  }
  .feedback {
    min-height: 0;
  }
}
@container board-space (max-height: 480px) {
  .signs {
    gap: 8px;
    padding-block: 2px;
  }
  .track {
    margin-bottom: 4px;
  }
  .poster {
    gap: 4px;
  }
  .signs:has(.words.long) .poster {
    font-size: 12px;
    line-height: 1.2;
  }
  .words.long button {
    min-height: 32px;
    width: 25px;
  }
  .words.long {
    font-size: 11px;
    gap: 1px 0;
  }
  .paper {
    padding-block: 4px;
  }
  .threads {
    height: 24px;
  }
  .feedback {
    min-height: 0;
    font-size: 13px;
  }
}
/* Wide but short boards have room for the two signs side by side. Keep
   the labels and the complete text readable instead of shrinking them. */
@container board-space (min-width: 550px) and (max-height: 480px) {
  .signs:has(.posters) {
    width: min(100%, 740px);
  }
  .posters {
    gap: 12px;
  }
  .poster {
    grid-template-columns: repeat(2, auto);
    grid-template-rows: auto 1fr;
    gap: 5px;
    font-size: clamp(13px, min(2.4cqw, 4.5cqh), 17px);
    line-height: 1.25;
  }
  .poster .width {
    grid-column: 1 / -1;
  }
  .paper {
    padding-inline: 8px;
  }
  .words.long {
    font-size: 13px;
    max-width: 100%;
    gap: 3px 0;
  }
  .words.long button {
    width: 30px;
    min-height: 36px;
  }
}
@container board-space (max-width: 430px) {
  .words.long {
    max-width: min(100%, 306px);
    font-size: 12px;
    gap: 4px 0;
  }
  .words.long button {
    width: 28px;
    min-height: 34px;
  }
}
@container board-space (max-width: 350px) {
  .words.long {
    max-width: 100%;
    gap: 2px 0;
  }
  .words.long button {
    width: 26px;
    min-height: 32px;
  }
}
</style>
