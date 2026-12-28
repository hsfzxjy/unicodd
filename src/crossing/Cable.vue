<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Radio, Shuffle } from '@lucide/vue'
import { bytes, cableMove, seamOffsets, socketDepth } from './cable'
import type { Board, Normalize, Stage } from './rules'

const props = defineProps<{ stage: Stage; board: Board; lit: boolean; norm: Normalize }>()
const emit = defineEmits<{ sail: [from: number, to: number, board: Board]; lift: [] }>()
const spec = computed(() => props.stage.cable!)
const selected = ref<number[]>([])
const fingerprint = ref<number>()
const pulse = ref<number[]>([])
const rowOf = (id: number) => Math.floor(id / 100)
const offsetOf = (id: number) => id % 100
const hex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase()
const wireName = (row: number) => String.fromCharCode(65 + row)
const capacity = computed(() => Math.max(...spec.value.lines.map((line) => line.limit)))

function groups(text: string) {
  const result: { text: string; start: number; width: number }[] = []
  let start = 0
  for (const scalar of text) {
    const width = bytes(scalar).length
    const last = result.at(-1)
    if (last && /\p{Mark}/u.test(scalar)) {
      last.text += scalar
      last.width += width
    } else {
      result.push({ text: scalar, start, width })
    }
    start += width
  }
  return result
}

const wires = computed(() =>
  spec.value.lines.map((line, row) => {
    const signal = bytes(props.board[row])
    const choice = selected.value.find((id) => rowOf(id) === row)
    const seams = seamOffsets(spec.value, signal.length).map((offset) => {
      const id = row * 100 + offset
      const other = selected.value.find((s) => rowOf(s) !== row)
      const possible =
        other !== undefined && !('error' in cableMove(spec.value, props.board, other, id))
      return { id, offset, possible, depth: socketDepth(signal, offset) }
    })
    return {
      ...line,
      signal,
      seams,
      choice,
      groups: groups(props.board[row]),
      target: [...bytes(line.goal)].map(hex),
      matched: line.goal === props.board[row],
    }
  }),
)

const preview = computed(() => {
  if (selected.value.length !== 2) return
  return cableMove(spec.value, props.board, selected.value[0], selected.value[1])
})
const incoming = computed(() => {
  const result = preview.value
  if (!result || 'error' in result) return []
  return selected.value.map((id) => ({ row: rowOf(id), text: result.board[rowOf(id)] }))
})

function reset() {
  selected.value = []
  fingerprint.value = undefined
}
watch(() => props.board, reset)

function choose(id: number) {
  if (props.lit) return
  if (selected.value.includes(id)) {
    selected.value = selected.value.filter((s) => s !== id)
    return
  }
  emit('lift')
  const row = rowOf(id)
  const index = selected.value.findIndex((s) => rowOf(s) === row)
  if (index >= 0) selected.value[index] = id
  else if (selected.value.length === 2) selected.value = [selected.value[0], id]
  else selected.value.push(id)
}

function splice() {
  if (props.lit || !preview.value || 'error' in preview.value) return
  pulse.value = [...selected.value]
  emit('sail', selected.value[0], selected.value[1], preview.value.board)
  reset()
}
</script>

<template>
  <div class="receiver" :style="{ '--capacity': capacity }" @keydown.esc="reset">
    <div class="wires">
      <div v-for="(wire, row) in wires" :key="row" class="wire">
        <span class="station" :class="{ active: wire.choice !== undefined }">
          <Radio :size="17" aria-hidden="true" />
          {{ wireName(row) }}
        </span>
        <div class="tape" :class="{ fresh: !wire.choice }">
          <div class="readout" :class="{ target: fingerprint === row }">
            <template v-if="fingerprint === row">
              <span v-for="(byte, i) in wire.target" :key="i" class="reading">{{ byte }}</span>
            </template>
            <template v-else>
              <bdi
                v-for="group in wire.groups"
                :key="group.start"
                class="glyph"
                :style="{ gridColumn: group.start + 1 + ' / span ' + group.width }"
                :class="{
                  changes:
                    wire.choice !== undefined && group.start + group.width > offsetOf(wire.choice),
                }"
              >
                {{ group.text }}
              </bdi>
            </template>
          </div>
          <div class="track" :class="{ picked: wire.choice !== undefined }">
            <span
              v-for="i in wire.limit"
              :key="i"
              class="byte"
              :class="{
                tail: wire.choice !== undefined && i > offsetOf(wire.choice),
                vacant: i > wire.signal.length,
                received: pulse.some(
                  (id) => rowOf(id) === row && offsetOf(id) < i && i <= wire.signal.length,
                ),
              }"
              @animationend="pulse = []"
            >
              {{ i <= wire.signal.length ? hex(wire.signal[i - 1]) : '' }}
            </span>
            <button
              v-for="seam in wire.seams"
              :key="seam.id"
              class="seam"
              :data-seam="seam.id"
              :disabled="lit"
              :aria-pressed="wire.choice === seam.id"
              :aria-label="
                'Wire ' +
                wireName(row) +
                ', after byte ' +
                seam.offset +
                ', ' +
                seam.depth +
                (seam.depth === 1 ? ' continuing byte' : ' continuing bytes') +
                (seam.possible ? ', fits' : '')
              "
              :class="{
                fits: seam.possible,
                chosen: wire.choice === seam.id,
                idle: selected.length && wire.choice === undefined && !seam.possible,
              }"
              :style="{ left: 'calc(' + seam.offset + ' * var(--cell))' }"
              @click="choose(seam.id)"
            >
              <span class="joint" aria-hidden="true">
                <i v-for="n in seam.depth" :key="n"></i>
              </span>
            </button>
          </div>
        </div>
        <button
          class="flag"
          :class="{ matched: wire.matched }"
          :data-target="row"
          :aria-pressed="fingerprint === row"
          :aria-label="
            'Wire ' +
            wireName(row) +
            ' target ' +
            wire.goal +
            ' · ' +
            wire.target.join(' ') +
            (wire.matched ? ' · matched' : '')
          "
          @click="fingerprint = fingerprint === row ? undefined : row"
        >
          <bdi>{{ wire.goal }}</bdi
          ><Check v-if="wire.matched" :size="14" aria-hidden="true" />
        </button>
      </div>
    </div>
    <div class="feedback" aria-live="polite">
      <span v-if="lit" class="fact">{{ stage.fact }}</span>
      <template v-else-if="incoming.length">
        <div class="preview">
          <span v-for="item in incoming" :key="item.row">
            {{ wireName(item.row) }} <bdi>{{ item.text }}</bdi>
          </span>
        </div>
        <button class="primary splice" @click="splice"><Shuffle :size="16" /> Splice</button>
      </template>
      <span v-else-if="preview && 'error' in preview" class="error">{{ preview.error }}</span>
      <span v-else-if="selected.length">Choose a seam on another wire.</span>
      <span v-else>{{
        stage.instruction || 'Swap the tails of two wires to match the flags.'
      }}</span>
    </div>
  </div>
</template>

<style scoped>
.receiver {
  display: flex;
  flex-direction: column;
  flex: 1;
  width: min(100%, 630px);
  --cell: min(48px, calc((100vw - 130px) / var(--capacity)));
}
.wires {
  display: grid;
  align-content: center;
  gap: clamp(12px, 2.8dvh, 30px);
  width: min(100%, calc(var(--cell) * var(--capacity) + 145px));
  margin: auto;
  padding: 8px 0 15px;
  flex: 1;
}
.wire {
  display: grid;
  grid-template-columns: 35px 1fr 83px;
  align-items: center;
  gap: 12px;
  position: relative;
}
.station {
  display: grid;
  gap: 3px;
  place-items: center;
  font: 650 12px/1 system-ui;
  color: #a7c7cd;
  margin-top: 21px;
}
.station.active {
  color: #ffe4a8;
}
.tape {
  display: grid;
  justify-items: start;
  text-align: center;
  position: relative;
}
.readout,
.track {
  display: grid;
  grid-auto-columns: var(--cell);
  grid-auto-flow: column;
  height: 34px;
  align-items: center;
  justify-items: stretch;
}
.glyph {
  display: grid;
  place-items: center;
  height: 30px;
  color: #fff3d4;
  font:
    600 26px/1 Georgia,
    'Segoe UI Symbol',
    serif;
  position: relative;
  border-bottom: 2px solid #6c98a2;
  margin: 0 2px;
}
.glyph::before,
.glyph::after {
  content: '';
  width: 2px;
  height: 5px;
  background: #6c98a2;
  position: absolute;
  bottom: -2px;
}
.glyph::before {
  left: 0;
}
.glyph::after {
  right: 0;
}
.glyph.changes {
  color: #97e6d6;
}
.reading {
  color: #ffce7d;
  font:
    700 14px/1 ui-monospace,
    Consolas,
    monospace;
}
.track {
  position: relative;
  height: 40px;
  border-radius: 6px;
  background: #133749;
  border-block: 1px solid #457483;
  box-shadow:
    inset 0 3px 4px #071a2485,
    0 2px 0 #03121c;
}
.byte {
  display: grid;
  place-items: center;
  height: 100%;
  font:
    600 16px/1 ui-monospace,
    Consolas,
    monospace;
  color: #c6e1e3;
  padding-bottom: 5px;
  border-right: 1px solid #ffffff24;
}
.byte:first-child {
  border-radius: 5px 0 0 5px;
}
.byte:last-of-type {
  border-radius: 0 5px 5px 0;
  border-right: 0;
}
.byte.tail {
  color: #e2fff4;
  background: #1b655e;
}
@media (prefers-reduced-motion: no-preference) {
  .byte.received {
    animation: receive 0.42s ease-out;
  }
  @keyframes receive {
    from {
      background: #74dccb;
      color: #102b38;
    }
    to {
      background: transparent;
      color: #c6e1e3;
    }
  }
}
.byte.vacant {
  background: repeating-linear-gradient(130deg, #102d3a 0 4px, #173b4b 5px 7px);
}
.seam {
  position: absolute;
  padding: 0;
  top: 3px;
  transform: translateX(-50%);
  width: var(--cell);
  min-height: 34px;
  height: 44px;
  z-index: 1;
  touch-action: manipulation;
}
.joint {
  position: absolute;
  bottom: 1px;
  display: flex;
  gap: 2px;
  justify-content: center;
  align-items: end;
  height: 12px;
  min-width: 13px;
  padding: 0 3px;
  border-radius: 3px 3px 6px 6px;
  background: #deb676;
  box-shadow:
    0 2px 0 #856344,
    0 0 0 2px #09202c;
}
.joint i {
  height: 7px;
  width: 2px;
  background: #523c27;
  border-radius: 1px 1px 0 0;
}
.seam.idle .joint {
  background: #6b9097;
  box-shadow: 0 1px 0 #17303c;
}
.seam.fits .joint {
  background: #8bf3d9;
  box-shadow: 0 0 10px #67ddcea8;
}
.seam.chosen .joint,
.seam:hover .joint {
  background: #ffd383;
  box-shadow: 0 0 8px #fbc878;
}
.seam.chosen::before {
  content: '';
  height: 32px;
  border-left: 2px solid #ffd383;
  position: absolute;
  bottom: 12px;
}
.flag {
  justify-self: end;
  display: inline-flex;
  gap: 3px;
  font:
    600 23px/1 Georgia,
    'Segoe UI Symbol',
    serif;
  padding: 3px 7px;
  min-width: 50px;
  min-height: 40px;
  color: #ffce7d;
  background: #0b2535;
  border: 1.5px solid #f3c479;
  border-radius: 3px 8px 8px 3px;
  margin-top: 20px;
}
.flag.matched,
.flag[aria-pressed='true'] {
  background: #ffce7d;
  color: #0d2b37;
}
.flag[aria-pressed='true']:hover,
.flag.matched:hover {
  color: #0d2b37;
}
.feedback {
  min-height: 50px;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 16px;
  color: #c6e0e1;
  font-size: 15px;
  line-height: 1.3;
  text-wrap: balance;
}
.preview {
  display: inline-flex;
  align-items: center;
  gap: 16px;
  font-size: 13px;
  color: #8bb9c0;
}
.preview bdi {
  color: #95ecd9;
  font:
    bold 23px/1 Georgia,
    'Segoe UI Symbol',
    serif;
  margin-left: 3px;
}
.error {
  color: #ffbda0;
}
.splice {
  padding-inline: 16px;
}
@media (max-width: 560px) {
  .receiver {
    --cell: min(40px, calc((100vw - 109px) / var(--capacity)));
  }
  .wires {
    width: min(100%, calc(var(--cell) * var(--capacity) + 81px));
  }
  .wire {
    grid-template-columns: 15px 1fr 55px;
    gap: 5px;
  }
  .station svg {
    display: none;
  }
  .flag {
    font-size: 17px;
    min-width: 40px;
    padding: 2px 4px;
  }
  .glyph {
    font-size: 22px;
  }
  .byte,
  .reading {
    font-size: clamp(12px, 3.6vw, 15px);
  }
  .feedback {
    font-size: 14px;
    gap: 8px;
  }
  .preview {
    gap: 10px;
  }
  .preview bdi {
    font-size: 20px;
  }
  .splice {
    padding-inline: 10px;
  }
}
</style>
