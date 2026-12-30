<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { ArrowRight, Check, Flag, Radio, X } from '@lucide/vue'
import { cableMove, clusters, packet } from './cable'
import type { Board, Normalize, Stage } from './rules'

import { motionPreference } from './preferences'

const reduceMotion = inject(motionPreference, ref(false))
const props = defineProps<{ stage: Stage; board: Board; lit: boolean; norm: Normalize }>()
const emit = defineEmits<{ sail: [from: number, to: number, board: Board]; lift: [] }>()
const spec = computed(() => props.stage.cable!)
const source = ref<number>()
const arrival = ref<number>()
watch(reduceMotion, (reduced) => {
  if (reduced) arrival.value = undefined
})
const error = ref('')
const wireName = (index: number) => String.fromCharCode(65 + index)
const grouped = computed(() => spec.value.lines.some((gate) => gate.encoding === 'Grapheme'))
function glyph(text: string) {
  if (/^\p{Regional_Indicator}+$/u.test(text)) {
    return [...text]
      .map((letter) => String.fromCharCode(letter.codePointAt(0)! - 0x1f1e6 + 65))
      .join('')
  }
  if (text === '\u200d') return '↔'
  return /^\p{Mark}/u.test(text) ? '◌' + text : text
}
const groups = (text: string) => (grouped.value ? clusters(text) : [...text])
const read = (text: string) =>
  [...text].map((letter) => (letter === '\u200d' ? 'joiner' : glyph(letter))).join(' ') || 'empty'

const wires = computed(() =>
  spec.value.lines.map((gate, row) => {
    const active = source.value === row
    const text = props.board[row]
    const preview =
      source.value === undefined || active ? undefined : packet(props.board[source.value], gate)
    const result = preview ? cableMove(spec.value, props.board, source.value!, row) : undefined
    const incoming = result && 'board' in result ? result.board[row] : ''
    const currentGroups = groups(text)
    const shownGroups = incoming ? groups(incoming) : currentGroups
    let stable = 0
    while (stable < currentGroups.length && currentGroups[stable] === shownGroups[stable]) stable++
    const isGrapheme = gate.encoding === 'Grapheme'
    const unitBytes =
      gate.encoding === 'UTF-8' || isGrapheme ? 1 : gate.encoding === 'UTF-16' ? 2 : 4
    const capacity = gate.width * unitBytes
    const unit = isGrapheme ? 'group' : 'bytes'
    const quantity = (n: number) => n + ' ' + (isGrapheme ? 'group' : n === 1 ? 'byte' : 'bytes')
    const form = gate.form ?? ''
    const accepted = preview ? preview.tiles.filter((tile) => tile.fits) : []
    const segments = accepted.map((tile) => tile.units * unitBytes)
    const taken = segments.reduce((total, size) => total + size, 0)
    const capacityLabel = preview
      ? taken + '/' + capacity + ' ' + unit
      : capacity + ' ' + (isGrapheme ? 'group' : 'B')
    const goalGroups = groups(gate.goal)
    const prefixMatches = (values: string[]) => {
      let n = 0
      while (n < goalGroups.length && values[n] === goalGroups[n]) n++
      return n
    }
    const matchedPrefix = prefixMatches(currentGroups)
    const projectedPrefix = prefixMatches(shownGroups)
    const load = [...(incoming || text)].length
    const next = preview?.tiles.find((tile) => !tile.fits)
    const details = [
      quantity(capacity) + ' per trip',
      ...(preview
        ? [
            taken + ' used',
            ...accepted.map((tile, i) => read(tile.glyph) + ': ' + quantity(segments[i])),
          ]
        : []),
      ...(next ? ['Next ' + read(next.glyph) + ' needs ' + quantity(next.units * unitBytes)] : []),
    ].join('; ')
    const gateName = [gate.encoding, details, form].filter(Boolean).join(' · ')
    const action = active ? 'Cancel' : incoming ? 'Send to' : preview ? 'Unavailable' : 'Choose'
    return {
      gate,
      active,
      text,
      result,
      incoming,
      shownGroups,
      stable,
      capacity,
      capacityLabel,
      accepted,
      goalGroups,
      matchedPrefix,
      projectedPrefix,
      load,
      isGrapheme,
      blockedHead: preview && !accepted.length ? next?.glyph : undefined,
      blockedSize: next ? quantity(next.units * unitBytes) : undefined,
      details,
      segments,
      form,
      taken,
      label:
        action +
        ' wire ' +
        wireName(row) +
        ', ' +
        gateName +
        ', current ' +
        read(text) +
        ', goal ' +
        read(gate.goal) +
        ', ' +
        load +
        ' of 6 queue pieces' +
        (incoming ? ', after arrival ' + read(incoming) : '') +
        (result && 'error' in result ? ', ' + result.error : ''),
    }
  }),
)

function reset() {
  source.value = undefined
  error.value = ''
}
watch(() => props.board, reset)

function choose(row: number) {
  if (props.lit) return
  error.value = ''
  if (source.value === row) return reset()
  if (source.value === undefined) {
    if (!props.board[row]) {
      error.value = 'This queue is empty. Choose one with a signal.'
      return
    }
    source.value = row
    arrival.value = undefined
    emit('lift')
    return
  }
  const result = cableMove(spec.value, props.board, source.value, row)
  if ('error' in result) {
    error.value = result.error
    return
  }
  arrival.value = reduceMotion.value ? undefined : row
  emit('sail', source.value, row, result.board)
  reset()
}
</script>

<template>
  <div class="receiver" @keydown.esc="reset">
    <div class="wires" :class="{ grouped }">
      <button
        v-for="(wire, row) in wires"
        :key="row"
        class="wire"
        :data-wire="row"
        :aria-pressed="wire.active"
        :aria-label="wire.label"
        :class="{
          active: wire.active,
          ready: wire.incoming,
          empty: !wire.text && source === undefined,
          blocked: wire.result && 'error' in wire.result,
        }"
        :disabled="lit"
        @click="choose(row)"
      >
        <span class="station">
          <Radio :size="16" aria-hidden="true" />
          {{ wireName(row) }}
          <span class="encoding">{{ wire.gate.encoding }}</span>
          <span v-if="wire.form" class="form">{{ wire.form }}</span>
          <span class="indicator" aria-hidden="true">
            <X v-if="wire.active" :size="17" />
            <ArrowRight v-else-if="wire.incoming" :size="17" />
            <X v-else-if="wire.result && 'error' in wire.result" :size="17" />
          </span>
          <span
            class="capacity"
            :class="{ previewing: !!wire.result }"
            :title="wire.details"
            aria-hidden="true"
          >
            <span class="capacity-label">{{ wire.capacityLabel }}</span>
            <span
              class="capacity-bar"
              :class="{ concealed: !wire.result, grapheme: wire.isGrapheme }"
              :style="{
                '--capacity': wire.capacity,
                '--byte': wire.isGrapheme ? '26px' : '11px',
              }"
            >
              <i
                v-for="(size, i) in wire.segments"
                :key="i"
                class="occupied"
                :data-size="size"
                :style="{ gridColumn: 'span ' + size }"
                ><bdi>{{ glyph(wire.accepted[i].glyph) }}</bdi></i
              >
              <i v-for="n in wire.capacity - wire.taken" :key="'empty-' + n" class="free"></i>
              <span v-if="wire.blockedHead" class="blocked-head" :title="wire.blockedSize"
                ><bdi>{{ glyph(wire.blockedHead) }}</bdi>
                {{ wire.blockedSize?.replace(' bytes', 'B').replace(' byte', 'B') }}</span
              >
            </span>
          </span>
        </span>
        <span
          class="queue"
          :class="{ arrived: arrival === row }"
          @animationend="arrival = undefined"
        >
          <span
            v-for="(group, i) in wire.shownGroups"
            :key="i"
            class="group"
            :class="{ joined: [...group].length > 1, 'ghost-group': i >= wire.stable }"
          >
            <span
              v-for="(letter, j) in [...group]"
              :key="j"
              class="cell"
              :class="{ ghost: i >= wire.stable }"
            >
              <bdi>{{ glyph(letter) }}</bdi>
            </span>
          </span>
          <span v-if="!wire.shownGroups.length" class="vacant">—</span>
        </span>
        <span class="goal">
          <span class="pennant">
            <Flag :size="14" aria-hidden="true" /> Goal
            <Check v-if="wire.text === wire.gate.goal" :size="14" aria-label="Matched" />
          </span>
          <span class="target">
            <span
              v-for="(group, i) in wire.goalGroups"
              :key="i"
              class="group"
              :class="{
                joined: [...group].length > 1,
                'matched-piece': i < wire.matchedPrefix,
                'projected-match':
                  i >= wire.matchedPrefix && i < wire.projectedPrefix && !!wire.incoming,
              }"
            >
              <bdi v-for="(letter, j) in [...group]" :key="j">{{ glyph(letter) }}</bdi>
            </span>
            <span v-if="!wire.gate.goal">—</span>
          </span>
        </span>
      </button>
    </div>
    <div class="feedback" aria-live="polite">
      <span v-if="lit" class="fact">{{ stage.fact }}</span>
      <span v-else-if="error" class="error">{{ error }}</span>
      <span v-else-if="source !== undefined">Packet to send · Dashed arrival</span>
      <span v-else>{{ stage.instruction ?? 'Choose a queue, then a receiver.' }}</span>
    </div>
  </div>
</template>

<style scoped>
.receiver {
  width: min(100%, 620px);
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
}
.wires {
  display: grid;
  gap: 9px;
  margin-block: auto;
  padding-block: 12px;
}
.wire {
  display: grid;
  grid-template-columns: minmax(0, 1fr) max-content;
  grid-template-rows: minmax(18px, auto) 34px;
  gap: 3px 8px;
  background: #102c3e;
  color: #e7f2ef;
  padding: 8px 10px 6px;
  border: 1px solid #365362;
  border-radius: 9px;
  justify-items: start;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.wire:disabled {
  opacity: 1;
}
.wire:not(:disabled):not(.active):not(.blocked):not(.ready):hover {
  background: #143747;
  border-color: #67b9b8;
  color: #d7fff1;
}
.wire.ready {
  background: #174352;
  border-color: #79cfc6;
  color: #d7fff1;
}
.wire.ready:not(:disabled):hover {
  background: #1b4b5a;
  border-color: #a1e6d9;
}
.wire.active {
  background: #0b2331;
  border-color: #405c69;
  color: #a4bbc2;
}
.wire.active .station,
.wire.active .encoding,
.wire.active .station svg {
  color: #91aab3;
}
.wire.active .goal {
  filter: brightness(0.78);
}
.station,
.queue,
.pennant,
.target,
.capacity {
  display: flex;
  align-items: center;
}
.station {
  max-width: 100%;
  flex-wrap: wrap;
  gap: 4px;
  color: var(--text-secondary);
  font-size: var(--ui-label);
}
.station svg {
  color: #74dacc;
}
.indicator {
  display: inline-flex;
  width: 17px;
  flex: none;
}
.encoding {
  margin-left: 6px;
  color: #f9f1dc;
}
.capacity {
  flex: none;
  gap: 4px;
  white-space: nowrap;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.capacity-bar.concealed {
  visibility: hidden;
}
.capacity-label {
  min-width: 8ch;
  text-align: right;
}
.capacity:not(.previewing) .capacity-label {
  text-align: left;
}
.capacity-bar {
  display: grid;
  grid-template-columns: repeat(var(--capacity), var(--byte));
  height: 18px;
  gap: 1px;
  position: relative;
}
.capacity-bar i {
  display: grid;
  place-items: center;
  min-width: 0;
  border: 1px solid #74b6b5;
  border-radius: 2px;
  overflow: hidden;
  font:
    600 12px/1 Georgia,
    'Segoe UI Symbol',
    serif;
  font-style: normal;
  color: #113a43;
}
.capacity-bar .free {
  border-color: #537c87;
  background: #0c2535;
}
.blocked-head {
  position: absolute;
  inset: 0;
  display: grid;
  grid-auto-flow: column;
  place-content: center;
  align-items: center;
  gap: 2px;
  background: #321f27;
  color: #ffbda0;
  font-size: 10px;
  border-radius: 2px;
  white-space: nowrap;
}
.capacity-bar .occupied {
  border-color: #8ceadc;
  background: #8ceadc;
}
.capacity-bar .occupied:nth-child(even) {
  border-color: #63b5ab;
  background: #63b5ab;
}
.form {
  color: #ffda92;
  border: 1px solid #b0915a;
  border-radius: 4px;
  font-size: 12px;
  padding: 1px 5px;
}
.queue,
.target {
  font:
    600 23px/1 Georgia,
    'Segoe UI Symbol',
    serif;
  white-space: nowrap;
}
.queue {
  gap: 3px;
  max-width: 100%;
  min-width: 0;
  color: #fff9eb;
}
.cell,
.target bdi {
  display: grid;
  place-items: center;
  width: 30px;
  height: 31px;
  border-radius: 4px;
  border: 1px solid #3c6772;
  background: #0c2535;
}
.group {
  display: inline-flex;
  gap: 2px;
}
.queue .group,
.queue .cell {
  min-width: 0;
}
.active .cell {
  background: #0c2635;
  border-color: #456673;
  color: #a4bbc2;
}
.vacant {
  color: #8ab1bc;
}
.goal {
  grid-column: 2;
  grid-row: 1 / 3;
  min-width: 88px;
  align-self: stretch;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  padding: 4px 7px;
  background: var(--goal-gold);
  color: var(--goal-ink);
  border-radius: 5px;
}
.pennant {
  gap: 4px;
  font-size: 12px;
  font-weight: var(--weight-strong);
}
.pennant svg:last-child:not(:first-child) {
  margin-left: auto;
}
.target {
  justify-content: center;
  gap: 2px;
  font-size: 20px;
}
.target bdi {
  background: #fff1c9;
  width: 23px;
  height: 25px;
  border: 1px solid #ba965a;
}
.target .matched-piece > bdi {
  box-shadow: inset 0 -3px #9d7835;
}
.target .projected-match > bdi {
  border-bottom: 2px dashed #99732d;
}
.grouped .group.joined {
  gap: 0;
  border-radius: 6px;
  box-shadow: 0 0 0 2px #78c5c6;
}
.grouped .group.joined > * {
  border-radius: 0;
  border: 0;
  box-shadow: inset -1px 0 #83bfc26b;
}
.grouped .group.joined > :first-child {
  border-radius: 4px 0 0 4px;
}
.grouped .group.joined > :last-child {
  border-radius: 0 4px 4px 0;
  box-shadow: none;
}
.grouped .target .group.joined {
  box-shadow: 0 0 0 2px #9e7139;
}
.grouped .queue,
.grouped .target {
  gap: 6px;
}
.grouped .queue .group.joined {
  box-shadow: 0 0 0 2px #78c5c6;
}
.grouped .queue .group.joined .cell {
  background-color: #163f4f;
}
.grouped .active .queue .group.joined {
  box-shadow: 0 0 0 2px #456673;
}
.grouped .active .queue .group.joined .cell {
  background-color: #0c2635;
}
.grouped .target .group.joined > bdi {
  box-shadow: inset -1px 0 #c4a570;
}
.grouped .target .group.joined > bdi:last-child {
  box-shadow: none;
}
.queue .cell.ghost {
  border: 1px dashed #74b6b5;
  background: transparent;
  color: #b6dada;
}
.grouped .queue .group.joined.ghost-group {
  box-shadow: none;
  outline: 1px dashed #74b6b5;
}
.grouped .queue .group.joined.ghost-group .cell {
  border: 0;
  background: transparent;
}
.wire.blocked .indicator svg,
.error {
  color: #ffbda0;
}
.feedback {
  min-height: 2.8em;
  display: grid;
  place-items: center;
  font-size: var(--ui-feedback);
  line-height: 1.3;
  color: var(--text-muted);
  text-wrap: balance;
}
.arrived {
  animation: receive 0.4s ease-out;
}
@keyframes receive {
  from {
    transform: translateX(6px);
    filter: brightness(1.7);
  }
  to {
    transform: translateX(0);
    filter: none;
  }
}

@media (max-width: 500px) {
  .wires {
    gap: 7px;
    padding-block: 8px;
  }
  .wire {
    padding: 6px 7px;
    gap: 1px 5px;
    grid-template-rows: minmax(18px, auto) 32px;
  }
  .station {
    font-size: 12px;
  }
  .queue {
    font-size: 20px;
  }
  .cell {
    width: clamp(24px, 7.7vw, 29px);
  }
  .target {
    font-size: 18px;
  }
  .target bdi {
    width: 21px;
  }
  .goal {
    min-width: 72px;
    padding-inline: 5px;
  }
  .feedback {
    font-size: 14px;
  }
}
@media (max-width: 360px) {
  .grouped .station {
    gap: 3px;
    font-size: 11px;
  }
  .grouped .queue,
  .grouped .target {
    gap: 4px;
  }
  .grouped .target bdi {
    width: 18px;
    font-size: 16px;
  }
  .station {
    gap: 4px;
  }
  .station > svg,
  .indicator {
    display: none;
  }
  .capacity {
    gap: 3px;
    font-size: 11px;
  }
  .encoding {
    margin-left: 1px;
  }
  .form {
    padding-inline: 3px;
  }
  .queue {
    gap: 2px;
  }
  .cell {
    width: 22px;
    font-size: 18px;
  }
}
@container board-space (max-height: 350px) {
  .receiver {
    gap: 4px;
  }
  .wires {
    gap: 4px;
    padding-block: 3px;
  }
  .wire {
    padding-block: 3px;
    grid-template-rows: minmax(17px, auto) 29px;
  }
  .cell,
  .target bdi {
    height: 28px;
  }
  .feedback {
    min-height: 2.6em;
    font-size: 13px;
  }
}
</style>
