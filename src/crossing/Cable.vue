<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowRight, Check, Flag, Radio, X } from '@lucide/vue'
import { cableMove, clusters, packet } from './cable'
import type { Board, Normalize, Stage } from './rules'

const props = defineProps<{ stage: Stage; board: Board; lit: boolean; norm: Normalize }>()
const emit = defineEmits<{ sail: [from: number, to: number, board: Board]; lift: [] }>()
const spec = computed(() => props.stage.cable!)
const source = ref<number>()
const arrival = ref<number>()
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
    const unitBytes = gate.encoding === 'UTF-8' ? 1 : gate.encoding === 'UTF-16' ? 2 : 4
    const form = gate.form === 'NFC' ? 'Press' : gate.form === 'NFD' ? 'Split' : ''
    const width = gate.encoding === 'Grapheme' ? '1 group' : gate.width + ' × ' + unitBytes + 'B'
    const gateName = [gate.encoding, width, form].filter(Boolean).join(' · ')
    const action = active ? 'Cancel' : preview ? 'Send ' + read(preview.prefix) + ' to' : 'Choose'
    const taken =
      preview?.tiles.reduce((total, tile) => total + (tile.fits ? tile.units : 0), 0) ?? 0
    return {
      gate,
      active,
      text,
      preview,
      result,
      incoming,
      width,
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
        (incoming ? ', after arrival ' + read(incoming) : ''),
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
  arrival.value = row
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
        }"
        :disabled="lit"
        @click="choose(row)"
      >
        <span class="station">
          <Radio :size="16" aria-hidden="true" />
          {{ wireName(row) }}
          <span class="encoding">{{ wire.gate.encoding }}</span>
          <span class="width">{{ wire.width }}</span>
          <span class="socket" aria-hidden="true">
            <i v-for="n in wire.gate.width" :key="n" :class="{ filled: wire.taken >= n }"></i>
          </span>
          <span v-if="wire.form" class="form">{{ wire.form }}</span>
          <X v-if="wire.active" :size="17" />
          <ArrowRight v-else-if="wire.incoming" :size="17" />
        </span>
        <span
          class="queue"
          :class="{ arrived: arrival === row }"
          @animationend="arrival = undefined"
        >
          <span
            v-for="(group, i) in groups(wire.text)"
            :key="i"
            class="group"
            :class="{ joined: [...group].length > 1 }"
          >
            <span
              v-for="(letter, j) in [...group]"
              :key="j"
              class="cell"
              :class="{ front: i === 0 && j === 0 }"
            >
              <bdi>{{ glyph(letter) }}</bdi>
            </span>
          </span>
          <span v-if="!wire.text" class="vacant">—</span>
        </span>
        <span class="goal">
          <span class="pennant">
            <Flag :size="14" aria-hidden="true" /> Goal
            <Check v-if="wire.text === wire.gate.goal" :size="14" aria-label="Matched" />
          </span>
          <span class="target">
            <span
              v-for="(group, i) in groups(wire.gate.goal)"
              :key="i"
              class="group"
              :class="{ joined: [...group].length > 1 }"
            >
              <bdi v-for="(letter, j) in [...group]" :key="j">{{ glyph(letter) }}</bdi>
            </span>
            <span v-if="!wire.gate.goal">—</span>
          </span>
        </span>
        <span class="ruler" v-if="wire.preview" aria-hidden="true">
          <span class="run">
            <span
              v-for="(tile, i) in wire.preview.tiles"
              :key="i"
              :class="{
                fits: tile.fits,
                stop: tile.fits && !wire.preview.tiles[i + 1]?.fits,
                cluster: wire.gate.encoding === 'Grapheme',
              }"
              class="tile"
            >
              <bdi>{{ glyph(tile.glyph.replace(/\u200d$/u, '↔')) }}</bdi>
              <span class="pips"><i v-for="n in tile.units" :key="n"></i></span>
            </span>
          </span>
          <span v-if="wire.incoming" class="changed">
            <ArrowRight :size="15" />
            <bdi v-for="(letter, i) in [...wire.incoming]" :key="i">{{ glyph(letter) }}</bdi>
          </span>
          <span v-if="wire.result && 'error' in wire.result" class="full">Full</span>
        </span>
        <span v-else-if="wire.active" class="ruler active-note">
          <ArrowRight :size="16" /> Choose a receiver
        </span>
        <span v-else class="ruler idle" aria-hidden="true">
          <span v-if="wire.gate.encoding === 'Grapheme'">One outlined group per trip</span>
          <span v-else
            >{{ wire.gate.width }} {{ wire.gate.encoding === 'UTF-8' ? 'bytes' : 'units' }} per
            trip</span
          >
        </span>
      </button>
    </div>
    <div class="feedback" aria-live="polite">
      <span v-if="lit" class="fact">{{ stage.fact }}</span>
      <span v-else-if="error" class="error">{{ error }}</span>
      <span v-else-if="source !== undefined"
        >The bright pieces travel to the back of that queue.</span
      >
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
  grid-template-rows: 18px 34px 38px;
  gap: 3px 8px;
  background: #102c3e;
  color: #e7f2ef;
  padding: 8px 10px 6px;
  border: 1px solid #335968;
  border-radius: 9px;
  justify-items: start;
  touch-action: manipulation;
}
.wire:disabled {
  opacity: 1;
}
.wire:not(:disabled):hover,
.wire.ready,
.wire.active {
  background: #143747;
  border-color: #67b9b8;
  color: #d7fff1;
}
.wire.active {
  border-color: #94f5df;
  box-shadow: inset 0 0 0 1px #94f5df;
}
.station,
.queue,
.pennant,
.target,
.ruler,
.run,
.changed,
.pips,
.socket {
  display: flex;
  align-items: center;
}
.station {
  gap: 5px;
  color: #b6dada;
  font-size: 13px;
}
.station svg {
  color: #74dacc;
}
.encoding {
  margin-left: 6px;
  color: #f9f1dc;
}
.width {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}
.form {
  color: #ffda92;
  border: 1px solid #b0915a;
  border-radius: 4px;
  font-size: 12px;
  padding: 1px 5px;
}
.queue,
.target,
.changed,
.tile {
  font:
    600 23px/1 Georgia,
    'Segoe UI Symbol',
    serif;
  white-space: nowrap;
}
.queue {
  gap: 3px;
  color: #fff9eb;
}
.cell,
.target bdi,
.changed bdi {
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
.cell.front {
  border-color: #90e9db;
  background: #225061;
  color: #e9fff7;
}
.active .cell {
  background: #21635f;
  border-color: #82e4d7;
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
  background: #ffda92;
  color: #10283a;
  border-radius: 5px;
}
.pennant {
  gap: 4px;
  font-size: 12px;
  font-weight: 750;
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
.grouped .tile.cluster {
  width: auto;
  min-width: 24px;
  padding-inline: 5px;
  outline: 1px solid #6c9b9e;
}
.grouped .run {
  gap: 4px;
}
.grouped .queue .group.joined {
  box-shadow: 0 0 0 2px #78c5c6;
}
.grouped .queue .group.joined .cell {
  background-color: #163f4f;
}
.grouped .active .queue .group.joined .cell {
  background-color: #21635f;
}
.grouped .target .group.joined > bdi {
  box-shadow: inset -1px 0 #c4a570;
}
.grouped .target .group.joined > bdi:last-child {
  box-shadow: none;
}
.grouped .tile.cluster bdi {
  font-size: 17px;
}
.ruler {
  grid-column: 1 / -1;
  gap: 8px;
  width: 100%;
  height: 38px;
  font-size: 13px;
  color: #b2d8de;
}
.run {
  gap: 2px;
}
.tile {
  width: 32px;
  height: 36px;
  font-size: 20px;
  display: grid;
  place-items: center;
  color: #87adb5;
  background: #0b2535;
  border-radius: 3px;
  position: relative;
}
.tile.fits {
  background: #215e59;
  color: #befff2;
}
.tile.stop {
  margin-right: 4px;
}
.tile.stop::after {
  content: '';
  position: absolute;
  right: -4px;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #93f6df;
  box-shadow: 0 0 6px #93f6df99;
}
.pips,
.socket {
  gap: 2px;
  justify-content: center;
}
.pips i,
.socket i {
  width: 5px;
  height: 5px;
  border-radius: 1px;
  background: currentColor;
}
.socket i {
  width: 8px;
  height: 8px;
  background: transparent;
  border: 1px solid #74b6b5;
}
.socket i.filled {
  background: #8ceadc;
}
.changed {
  gap: 2px;
  margin-left: auto;
  color: #caf4eb;
  font-size: 18px;
}
.changed bdi {
  width: 22px;
  height: 25px;
}
.full,
.error {
  color: #ffbda0;
}
.feedback {
  min-height: 2.8em;
  display: grid;
  place-items: center;
  font-size: 15px;
  line-height: 1.3;
  color: #c6e0e1;
  text-wrap: balance;
}
@media (prefers-reduced-motion: no-preference) {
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
}

@media (max-width: 500px) {
  .wires {
    gap: 7px;
    padding-block: 8px;
  }
  .wire {
    padding: 6px 7px;
    gap: 1px 5px;
    grid-template-rows: 18px 32px 36px;
  }
  .station {
    font-size: 12px;
  }
  .queue,
  .tile {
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
  .tile {
    width: clamp(23px, 7.5vw, 29px);
  }
  .changed {
    font-size: 16px;
  }
  .changed bdi {
    width: 19px;
  }
  .feedback {
    font-size: 14px;
  }
  .ruler {
    gap: 5px;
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
  .grouped .tile.cluster {
    min-width: 20px;
    padding-inline: 3px;
  }
  .grouped .tile.cluster bdi {
    font-size: 15px;
  }
  .station {
    gap: 4px;
  }
  .station svg:first-child {
    display: none;
  }
  .station svg:last-child {
    display: none;
  }
  .socket {
    gap: 1px;
  }
  .socket i {
    width: 6px;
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
  .tile {
    width: 22px;
    font-size: 17px;
  }
  .pips {
    gap: 1px;
  }
  .pips i {
    width: 4px;
  }
  .changed bdi {
    width: 17px;
  }
}
</style>
