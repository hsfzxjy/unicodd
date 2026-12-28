<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Check, Flag, MoveLeft } from '@lucide/vue'
import type { Board, Normalize, Stage } from './rules'
import { fleetMove, order, pierName, unpack } from './fleet'

const props = defineProps<{ stage: Stage; board: Board; norm: Normalize; lit: boolean }>()
const emit = defineEmits<{ sail: [from: number, to: number, board: Board]; lift: [] }>()
const fleet = computed(() => props.stage.fleet!)
const numbered = computed(() => fleet.value.piers.some((pier) => pier.numeric))
const root = ref<HTMLElement>()
const selected = ref<number>()
const error = ref('')
const drag = ref<{ id: number; source: number; x: number; y: number; active: boolean }>()
const carrying = computed(() =>
  selected.value === undefined ? '' : unpack(props.board[selected.value])[0],
)
const rows = computed(() =>
  fleet.value.piers.map((pier, i) => {
    const boats = unpack(props.board[i])
    const result =
      selected.value === undefined || selected.value === i
        ? undefined
        : fleetMove(fleet.value, props.board, selected.value, i)
    const preview = result && 'board' in result ? unpack(result.board[i]) : undefined
    const name = pierName(pier)
    const ranks = pier.locale === 'arrival' ? [] : order(fleet.value, pier)
    return {
      name,
      boats,
      ranks,
      preview,
      pier,
      matched: boats.length === pier.goal.length && boats.every((boat, j) => boat === pier.goal[j]),
      label: [
        name,
        boats.join(', ') || 'empty',
        'capacity ' + pier.capacity,
        'goal ' + (pier.goal.join(', ') || 'empty'),
        preview && 'after arrival ' + preview.join(', '),
        selected.value === undefined && boats.length && 'move ' + boats[0],
      ]
        .filter(Boolean)
        .join('. '),
    }
  }),
)

function reset() {
  selected.value = undefined
  drag.value = undefined
  error.value = ''
}
watch(() => props.board, reset)

// Keep each hull in view as its pier reorders, including the boat that changes piers.
function positions() {
  const bounds = new Map<string, DOMRect>()
  for (const element of root.value!.querySelectorAll<HTMLElement>('[data-boat]')) {
    bounds.set(element.dataset.boat!, element.getBoundingClientRect())
  }
  return bounds
}
function settle(previous: Map<string, DOMRect>) {
  if (!root.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (const element of root.value.querySelectorAll<HTMLElement>('[data-boat]')) {
    const before = previous.get(element.dataset.boat!)
    if (!before) continue
    const after = element.getBoundingClientRect()
    const x = before.x - after.x
    const y = before.y - after.y
    if (!x && !y) continue
    element.animate(
      [{ transform: 'translate(' + x + 'px, ' + y + 'px)' }, { transform: 'translate(0, 0)' }],
      { duration: 310, easing: 'cubic-bezier(.16,.72,.28,1)' },
    )
  }
}
function choose(index: number) {
  if (props.lit) return
  error.value = ''
  if (selected.value === index) return reset()
  if (selected.value === undefined) {
    if (!props.board[index]) {
      error.value = 'This pier is empty. Choose a boat on the left.'
      return
    }
    selected.value = index
    emit('lift')
    return
  }
  const from = selected.value
  const result = fleetMove(fleet.value, props.board, from, index)
  if ('error' in result) {
    error.value = result.error
    return
  }
  const before = positions()
  emit('sail', from, index, result.board)
  reset()
  nextTick(() => settle(before))
}

function start(event: PointerEvent, index: number) {
  if (props.lit || !event.isPrimary || event.button !== 0) return
  const boat = (event.target as HTMLElement).closest('[data-boat]')
  if (selected.value === undefined && (event.target as HTMLElement).closest('.berth') && !boat) {
    error.value = 'This berth is empty. Choose a boat on the left.'
    return
  }
  if (
    selected.value === undefined &&
    boat &&
    boat.getAttribute('data-boat') !== rows.value[index].boats[0]
  ) {
    error.value = 'Only the first boat on the left can leave.'
    return
  }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  drag.value = {
    id: event.pointerId,
    source: index,
    x: event.clientX,
    y: event.clientY,
    active: false,
  }
}
function track(event: PointerEvent) {
  const held = drag.value
  if (!held || held.id !== event.pointerId || !props.board[held.source]) return
  if (!held.active && Math.hypot(event.clientX - held.x, event.clientY - held.y) < 8) return
  if (!held.active && selected.value !== held.source) emit('lift')
  held.active = true
  selected.value = held.source
  error.value = ''
  held.x = event.clientX
  held.y = event.clientY
}
function release(event: PointerEvent) {
  const held = drag.value
  if (!held || held.id !== event.pointerId) return
  drag.value = undefined
  if (!held.active) return choose(held.source)
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-fleet]')
  if (target) choose(Number(target.getAttribute('data-fleet')))
}
</script>

<template>
  <div
    ref="root"
    class="harbour"
    :class="{ numbered }"
    @keydown.esc="reset"
    @pointermove="track"
    @pointerup="release"
    @pointercancel="reset"
  >
    <button
      v-for="(row, i) in rows"
      :key="i"
      type="button"
      class="pier"
      :data-fleet="i"
      :aria-label="row.label"
      :disabled="lit"
      :aria-pressed="selected === i"
      :class="{ active: selected === i, available: row.preview, matched: row.matched }"
      @pointerdown="start($event, i)"
      @click="$event.detail === 0 && choose(i)"
    >
      <span class="name">{{ row.name }}</span>
      <span class="goal">
        <Flag :size="15" />
        <bdi v-for="boat in row.pier.goal" :key="boat">{{ boat }}</bdi>
        <span v-if="!row.pier.goal.length">—</span>
        <Check v-if="row.matched" :size="15" :stroke-width="3" />
      </span>
      <span class="waterline">
        <span v-for="slot in row.pier.capacity" :key="slot" class="berth">
          <span v-if="row.preview?.[slot - 1] === carrying" class="ghost" data-preview>
            <bdi>{{ carrying }}</bdi>
          </span>
          <span
            v-else-if="(row.preview ?? row.boats)[slot - 1]"
            class="boat"
            :class="{ head: slot === 1 && !row.preview }"
            :data-boat="(row.preview ?? row.boats)[slot - 1]"
          >
            <span class="sail"
              ><bdi>{{ (row.preview ?? row.boats)[slot - 1] }}</bdi></span
            >
            <span class="hull"></span>
          </span>
          <span v-else class="cleat"></span>
        </span>
        <MoveLeft v-if="row.boats.length && !row.preview" class="exit" :size="18" />
      </span>
      <span v-if="row.ranks.length" class="ranks">
        <span v-for="r in row.ranks" :key="r.boat">
          <span v-if="r.sign" class="sign" :class="{ equal: r.sign === '=' }">{{ r.sign }}</span>
          <bdi :class="{ current: carrying === r.boat }">{{ r.boat }}</bdi>
        </span>
      </span>
      <span v-else class="ranks">Arrival order</span>
    </button>
    <span
      v-if="drag?.active"
      class="held"
      aria-hidden="true"
      :style="{ left: drag.x + 'px', top: drag.y + 'px' }"
      ><bdi>{{ carrying }}</bdi></span
    >
  </div>
  <div class="feedback" aria-live="polite">
    <span v-if="lit" class="fact">{{ stage.fact }}</span>
    <span v-else-if="error" class="error">{{ error }}</span>
    <span v-else-if="carrying"
      >Moving <bdi>{{ carrying }}</bdi> · Choose a pier.</span
    >
    <span v-else>{{ stage.instruction }}</span>
  </div>
</template>

<style scoped>
.harbour {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  gap: clamp(5px, 1.4dvh, 18px);
  width: min(100%, 680px);
  padding: 6px 0;
  --berth: clamp(56px, 8.5dvh, 72px);
}
.pier {
  display: grid;
  grid-template-columns: minmax(0, 1fr) max-content;
  align-items: center;
  gap: 1px 5px;
  padding: 4px 10px 6px;
  background: transparent;
  border: 0;
  border-bottom: 1px solid #64949e55;
  border-radius: 0;
  color: #daebec;
  text-align: left;
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.pier:disabled {
  opacity: 1;
}
.pier.active .name,
.pier.available .name {
  color: #7de4cd;
}
.name {
  font-size: 15px;
  font-weight: 700;
}
.goal {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #ffda96;
  font:
    bold 20px/1.2 Georgia,
    serif;
  justify-self: end;
}
.goal bdi {
  min-width: 12px;
  text-align: center;
}
.matched .goal {
  color: #ffcc72;
}
.waterline {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: flex-start;
  gap: 8px;
  height: 57px;
  padding-left: 26px;
  background: linear-gradient(0deg, #3b6575 1px, transparent 1px) bottom 3px left / 100% 1px
    no-repeat;
}
.exit {
  position: absolute;
  left: 0;
  bottom: 17px;
  color: #91daca;
}
.berth {
  display: grid;
  place-items: center;
  width: var(--berth);
  height: 100%;
}
.boat {
  position: relative;
  display: grid;
  width: 100%;
  height: 100%;
  justify-items: center;
  align-content: end;
  color: #102b38;
  touch-action: none;
}
.sail {
  position: relative;
  display: grid;
  place-items: center;
  width: calc(100% - 11px);
  height: 36px;
  padding: 3px 2px 0;
  background: linear-gradient(105deg, #fff4d5, #e8c99a);
  border-left: 3px solid #b88453;
  border-top-right-radius: 10px;
  box-shadow: inset 0 -2px #c79d72;
  font:
    bold 23px/1 Georgia,
    serif;
}
.sail::before {
  content: '';
  position: absolute;
  bottom: 100%;
  left: -3px;
  width: 17px;
  height: 9px;
  background: #e99062;
  clip-path: polygon(0 0, 100% 22%, 18% 72%, 18% 100%, 0 100%);
}
.hull {
  width: 100%;
  height: 12px;
  background: linear-gradient(#f3d9ac 0 2px, #b85b42 2px 7px, #873c38 7px);
  clip-path: polygon(0 0, 100% 0, 89% 78%, 77% 100%, 16% 100%, 8% 77%);
}
.head .sail {
  background: linear-gradient(105deg, #fffcee, #ffdb8d);
}
.head .sail::before {
  background: #75e2cd;
}
.head .hull {
  background: linear-gradient(#fff5d5 0 2px, #ef845b 2px 7px, #a54b37 7px);
}
.active .head {
  transform: translateY(-4px);
  filter: drop-shadow(0 2px 6px #f7be6680);
}
.ghost {
  display: grid;
  place-items: center;
  width: calc(100% - 6px);
  height: 43px;
  margin-bottom: 4px;
  color: #87e8d2;
  border: 2px dashed #6bcebb;
  border-radius: 5px;
  font:
    bold 22px/1 Georgia,
    serif;
}
.cleat {
  align-self: end;
  margin-bottom: 4px;
  width: 20px;
  height: 10px;
  border: 2px solid #648a94;
  border-top: 0;
  border-radius: 0 0 7px 7px;
}
.ranks {
  justify-self: end;
  font:
    600 16px/1.3 Georgia,
    serif;
  color: #c4dadd;
  white-space: nowrap;
}
.ranks > span {
  display: inline-flex;
  align-items: center;
}
.numbered bdi {
  font-family: 'Segoe UI', sans-serif;
  font-variant-numeric: lining-nums tabular-nums;
  letter-spacing: -0.035em;
}
.numbered .ranks {
  font-size: 15px;
}
.sign {
  padding: 0 4px;
  color: #8db4bc;
}
.equal {
  color: #84dfcd;
  font-weight: bold;
}
.current {
  color: #ffc675;
}
.held {
  position: fixed;
  z-index: 4;
  pointer-events: none;
  transform: translate(-50%, -80%);
  background: #ffe4a8;
  padding: 8px 14px;
  color: #102b38;
  border-radius: 5px;
  box-shadow: 0 3px #a87a4e;
  font:
    bold 22px Georgia,
    serif;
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
  color: #ffe4a8;
  font:
    bold 20px Georgia,
    serif;
}
.error {
  color: #ffbda0;
}
@media (max-width: 620px) {
  .harbour {
    --berth: clamp(47px, 14vw, 63px);
    gap: 6px;
  }
  .pier {
    padding-inline: 3px;
  }
  .name {
    font-size: 14px;
  }
  .goal {
    font-size: 19px;
    gap: 6px;
  }
  .ranks {
    grid-column: 1 / -1;
    justify-self: center;
    font-size: 16px;
  }
  .waterline {
    grid-column: 1 / -1;
    justify-content: center;
    gap: 7px;
    padding: 0;
    height: 55px;
  }
  .sail {
    width: calc(100% - 5px);
    font-size: 21px;
    height: 34px;
  }
  .feedback {
    font-size: 14px;
    min-height: 3em;
  }
}
@media (max-width: 370px) {
  .harbour {
    --berth: 49px;
  }
  .sign {
    padding: 0 3px;
  }
  .numbered .ranks {
    font-size: 14px;
  }
  .numbered .sail {
    font-size: 18px;
  }
  .goal {
    gap: 4px;
    font-size: 18px;
  }
  .name {
    font-size: 13px;
  }
  .sail {
    font-size: 20px;
  }
}
</style>
