<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { Flag, Minus, Plus } from '@lucide/vue'
import type { Board, Normalize, Stage } from './rules'
import { dieNames, printMove, stamp } from './print'

import { motionPreference } from './preferences'

const reduceMotion = inject(motionPreference, ref(false))
const props = defineProps<{ stage: Stage; board: Board; lit: boolean; norm: Normalize }>()
const emit = defineEmits<{ lift: []; sail: [from: number, to: number, board: Board] }>()
const spec = computed(() => props.stage.print!)
const letters = computed(() => [...props.board[0]])
const target = computed(() => [...spec.value.goal])
const scripts = computed(() => /\p{Script=Cyrillic}/u.test(spec.value.start))
const anchor = ref<number>()
const end = ref<number>()
const error = ref('')
const press = ref<number>()
watch(reduceMotion, (reduced) => {
  if (reduced) press.value = undefined
})
const selected = computed(() => {
  if (anchor.value === undefined) return
  const other = end.value ?? anchor.value
  const start = Math.min(anchor.value, other)
  const finish = Math.max(anchor.value, other)
  return {
    start,
    finish,
    index: start * 3 + finish - start,
    text: letters.value.slice(start, finish + 1).join(''),
  }
})
const dies = computed(() =>
  spec.value.dies.map(({ kind, uses }, index) => {
    const count = Number(props.board[index + 1])
    const span = selected.value
    const output = span ? stamp(kind, span.text) : ''
    const delta = span ? [...output].length - [...span.text].length : 0
    const outcome = span ? printMove(spec.value, props.board, span.index, index) : undefined
    return { kind, uses, count, output, delta, outcome, name: dieNames[kind] }
  }),
)

function isSelected(index: number) {
  const range = selected.value
  return range && index >= range.start && index <= range.finish
}
function symbol(value: string) {
  if (value === '\u200b') return 'ZWSP'
  return /\p{Mark}/u.test(value) ? '◌' + value : value
}
function tag(value: string) {
  if (value === '\u200b') return ''
  if (/\p{Mark}/u.test(value)) return 'mark'
  if (/[\uFF01-\uFF5E]/u.test(value)) return 'wide'
  if (scripts.value && /\p{Script=Cyrillic}/u.test(value)) return 'Cyr'
  if (scripts.value && /\p{Script=Latin}/u.test(value)) return 'Lat'
  return ''
}
function read(value: string) {
  if (value === '\u200b') return 'zero-width space'
  if (value === '\u0307') return 'dot above'
  return [tag(value), value].filter(Boolean).join(' ')
}
function reset() {
  anchor.value = undefined
  end.value = undefined
  error.value = ''
}
watch(() => props.board, reset)
function choose(index: number) {
  error.value = ''
  if (anchor.value === index && end.value === undefined) return reset()
  if (anchor.value === undefined || end.value !== undefined) {
    anchor.value = index
    end.value = undefined
    emit('lift')
  } else if (Math.abs(index - anchor.value) < 3) {
    end.value = index
    emit('lift')
  } else {
    error.value = 'A stamp covers up to three tiles. Tap the first tile again to clear.'
  }
}
function apply(index: number) {
  const range = selected.value
  if (props.lit) return
  if (!range) {
    error.value = 'Select one to three tiles first.'
    return
  }
  const result = dies.value[index].outcome!
  if ('error' in result) {
    error.value = result.error
    return
  }
  press.value = reduceMotion.value ? undefined : index
  emit('sail', range.index, index, result.board)
  reset()
}
</script>

<template>
  <div class="machine" @keydown.esc="reset">
    <div class="target" aria-label="Target ticket">
      <span class="goal-label"><Flag :size="14" />Goal</span>
      <span class="sample" v-for="(letter, i) in target" :key="i">
        <bdi>{{ symbol(letter) }}</bdi>
        <small v-if="tag(letter)">{{ tag(letter) }}</small>
      </span>
    </div>
    <div class="strip" aria-label="Current ticket">
      <button
        v-for="(letter, i) in letters"
        :key="i"
        :data-print="i"
        :aria-label="'Tile ' + (i + 1) + ', ' + read(letter)"
        :aria-pressed="!!isSelected(i)"
        :disabled="lit"
        class="tile"
        :class="{ space: letter === '\u200b', selected: isSelected(i) }"
        @click="choose(i)"
      >
        <bdi>{{ symbol(letter) }}</bdi>
        <small v-if="tag(letter)">{{ tag(letter) }}</small>
      </button>
    </div>
    <div class="stamps" :class="{ crowded: dies.length > 3 }">
      <button
        v-for="(die, i) in dies"
        :key="die.kind"
        :data-die="i"
        class="die"
        :class="{
          spent: !die.count,
          ready: die.outcome && 'board' in die.outcome,
          strike: press === i,
        }"
        :aria-label="
          die.name +
          ', ' +
          die.count +
          ' left' +
          (selected ? ', prints ' + ([...die.output].map(read).join(', ') || 'nothing') : '')
        "
        :disabled="lit || !die.count"
        @click="apply(i)"
        @animationend="press = undefined"
      >
        <span class="handle"></span>
        <span class="plate">
          <span class="name">{{ die.name }}</span>
          <span class="studs" aria-hidden="true">
            <i v-for="use in die.uses" :key="use" :class="{ live: use <= die.count }"></i>
          </span>
          <span class="result" v-if="selected && die.count">
            <span v-for="(letter, j) in [...die.output]" :key="j" class="sample">
              <bdi :class="{ space: letter === '\u200b' }">{{ symbol(letter) }}</bdi>
              <small v-if="tag(letter)">{{ tag(letter) }}</small>
            </span>
            <span v-if="!die.output">∅</span>
            <span v-if="die.delta" class="delta">
              <Plus v-if="die.delta > 0" :size="10" /><Minus v-else :size="10" />{{
                Math.abs(die.delta)
              }}
            </span>
          </span>
        </span>
      </button>
    </div>
  </div>
  <div class="feedback" aria-live="polite">
    <span v-if="lit" class="fact">{{ stage.fact }}</span>
    <span v-else-if="error" class="error">{{ error }}</span>
    <span v-else-if="selected">{{
      [...selected.text].length === 1
        ? 'Tap another tile to extend the span, or choose a stamp.'
        : 'Choose a stamp for these tiles.'
    }}</span>
    <span v-else>{{ stage.instruction ?? 'Select a span of up to three tiles.' }}</span>
  </div>
</template>

<style scoped>
.machine {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: clamp(12px, 2.4dvh, 30px);
  width: min(100%, 620px);
  padding: 8px 0;
  user-select: none;
  --tile: clamp(40px, 8vw, 64px);
}
.target,
.strip,
.stamps,
.result,
.studs {
  display: flex;
  align-items: center;
  justify-content: center;
}
.target {
  color: var(--goal-ink);
  background: var(--goal-gold);
  padding: 6px 12px;
  max-width: 100%;
  border-radius: 6px;
  gap: 5px;
  font:
    bold 27px/1.2 Georgia,
    serif;
  min-height: 46px;
}
.goal-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-right: 4px;
  font: var(--weight-label) var(--ui-label)/1.2 var(--font-ui);
}
.target .sample {
  min-width: 0.83em;
}
.sample {
  display: grid;
  align-items: center;
  justify-items: center;
  min-width: 0.9em;
}
small {
  font:
    650 11px/1.2 system-ui,
    sans-serif;
  letter-spacing: 0.02em;
}
.strip {
  max-width: 100%;
  justify-content: center;
  padding: 7px 3px;
  background: linear-gradient(90deg, #ddbd8a, #f8e6ba 8%, #fff5d5 50%, #f8e6ba 92%, #ddbd8a);
  border-radius: 2px;
  box-shadow:
    0 3px 0 #896748,
    0 6px 12px #020f1988;
}
.tile {
  display: grid;
  align-content: center;
  gap: 3px;
  flex: 0 1 var(--tile);
  width: var(--tile);
  min-width: 0;
  height: clamp(60px, 9.5dvh, 76px);
  padding: 0;
  margin: 0;
  border-radius: 1px;
  border-right: 1px dashed #aa8864;
  color: #163247;
  font:
    bold clamp(24px, 5vw, 37px)/1.07 Georgia,
    serif;
  position: relative;
}
.tile:last-child {
  border-right: 0;
}
.tile:disabled {
  opacity: 1;
}
.tile:not(:disabled):hover {
  color: #153855;
  background: #e6d3a6;
}
.tile.selected,
.tile.selected:not(:disabled):hover {
  background: #9cddce;
  box-shadow:
    inset 0 3px #247870,
    inset 0 -3px #247870;
}
.tile small {
  color: #5b5148;
}
.space {
  font: 700 11px/1 system-ui;
  letter-spacing: -0.035em;
}
.stamps {
  gap: 10px;
  width: 100%;
  align-items: end;
}
.die {
  flex: 0 1 124px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 0;
  color: #e6c591;
  border-radius: 6px;
}
.handle {
  display: block;
  height: 23px;
  width: 52px;
  background: radial-gradient(ellipse at 42% 28%, #ba6946, #66352b 72%);
  border-radius: 50% 50% 25% 25%;
  border-bottom: 4px solid #ae7544;
  box-shadow: 0 3px 0 #4e291e;
}
.plate {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(1.1em, auto) 9px 35px;
  justify-items: center;
  align-items: center;
  width: 100%;
  border: 1px solid #a58055;
  background: linear-gradient(160deg, #69442c, #402c24);
  box-shadow: 0 2px 0 #1a1d21;
  border-radius: 6px;
  padding: 6px 2px 3px;
}
.name {
  font-size: var(--ui-label);
  font-weight: var(--weight-label);
}
.studs {
  gap: 5px;
}
.studs i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #281e1a;
  box-shadow: inset 0 1px 2px #151310;
}
.studs i.live {
  background: #f9cc7c;
  box-shadow: inset 0 1px #fff3c8;
}
.result {
  color: #fff3d4;
  font:
    bold 22px/1.1 Georgia,
    serif;
  gap: 1px;
}
.result small {
  font-size: 9px;
  color: #f1d8ae;
}
.result .sample {
  min-width: 0;
  padding-inline: 1.5px;
}
.delta {
  display: inline-flex;
  align-items: center;
  margin-left: 3px;
  font: 700 11px/1 system-ui;
  color: #96e5d6;
}
.ready .plate {
  border-color: #9ce8d6;
}
.ready .result {
  color: #aeffed;
}
.die:not(:disabled):hover .plate {
  background: linear-gradient(160deg, #8f5732, #553626);
}
.die.spent {
  opacity: 0.5;
}
.die.strike {
  animation: strike 250ms ease-out;
}
@keyframes strike {
  30% {
    transform: translateY(6px);
  }
  70% {
    transform: translateY(-2px);
  }
}
.feedback {
  min-height: 2.8em;
  display: grid;
  place-items: center;
  color: var(--text-muted);
  font-size: var(--ui-feedback);
  line-height: 1.3;
  padding: 0 8px;
}
.error {
  color: #ffbda0;
}
@media (max-width: 550px) {
  .machine {
    --tile: min(12vw, 52px);
  }
  .target {
    padding-inline: 8px;
    gap: 3px;
    font-size: 23px;
  }
  .stamps {
    gap: 6px;
  }
  .name {
    font-size: 12px;
  }
  .result {
    font-size: 18px;
  }
  .feedback {
    font-size: 14px;
    min-height: 3em;
  }
  .crowded .plate {
    grid-template-rows: 1.4em 9px 35px;
  }
}
@media (max-width: 480px) {
  .stamps.crowded {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 128px));
    gap: 10px 12px;
  }
  .crowded .handle {
    height: 15px;
    width: 43px;
  }
}
@media (max-width: 370px) {
  .machine {
    --tile: 36px;
  }
  .target {
    font-size: 20px;
    gap: 2px;
  }
  .target small {
    font-size: 9px;
  }
  .target .goal-label {
    font-size: 12px;
  }
  .stamps {
    gap: 4px;
  }
  .result {
    font-size: 16px;
  }
  .result small {
    font-size: 8px;
  }
  .plate {
    padding-inline: 1px;
  }
  .name {
    font-size: 11px;
  }
  .space {
    font-size: 10px;
  }
}

@media (max-width: 500px) and (max-height: 590px) {
  .machine {
    gap: 6px;
    padding-block: 2px;
  }
  .tile {
    height: 48px;
  }
  .strip {
    padding-block: 4px;
  }
  .stamps.crowded {
    gap: 5px 9px;
  }
  .crowded .handle {
    height: 12px;
  }
  .crowded .plate {
    grid-template-rows: 1.3em 7px 27px;
    padding-block: 3px;
  }
  .feedback {
    min-height: 0;
    font-size: 13px;
  }
}
@container board-space (max-height: 480px) {
  .machine {
    gap: 6px;
    padding-block: 2px;
  }
  .tile {
    height: 48px;
  }
  .strip {
    padding-block: 4px;
  }
  .stamps.crowded {
    gap: 5px 9px;
  }
  .crowded .handle {
    height: 12px;
  }
  .crowded .plate {
    grid-template-rows: 1.3em 7px 27px;
    padding-block: 3px;
  }
  .feedback {
    min-height: 0;
    font-size: 13px;
  }
}
</style>
