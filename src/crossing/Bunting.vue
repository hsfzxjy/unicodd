<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Anchor, Check, Link2, Unlink2 } from '@lucide/vue'
import { buntingMove, observe } from './bunting'
import type { Board, Normalize, Stage } from './rules'

const props = defineProps<{ stage: Stage; board: Board; lit: boolean; norm: Normalize }>()
const emit = defineEmits<{ sail: [from: number, to: number, board: Board]; lift: [] }>()
const spec = computed(() => props.stage.bunting!)
const selected = ref<number>()
const error = ref('')
const rope = ref<HTMLElement>()
const drag = ref<{ id: number; source: number; x: number; y: number; active: boolean }>()
const hoverGap = ref<number>()
const join = '\u200d'
const space = '\u200b'
const pictures = computed(() =>
  spec.value.views.map((view) => ({ view, sight: observe(props.board, view) })),
)
const gaps = computed(() =>
  Array.from({ length: props.board.length + 1 }, (_, index) => {
    const result =
      selected.value === undefined
        ? undefined
        : buntingMove(spec.value, props.board, selected.value, index)
    return { index, result, allowed: result && !('error' in result) }
  }),
)
const camera = computed(() => spec.value.views.some((v) => v.unit === 'utf16'))
function code(text: string) {
  return [...text].map((s) => String.fromCharCode(s.codePointAt(0)! - 0x1f1e6 + 65)).join('')
}
function isFlag(text: string) {
  return /^\p{Regional_Indicator}{1,2}$/u.test(text)
}
// Keep the grapheme intact while drawing an unattached tone independently of the font.
function looseTone(text: string) {
  return /(?<!\p{Emoji_Modifier_Base})🏽/u.test(text)
}
function label(text: string) {
  if (text === join) return 'Zero-width joiner'
  if (text === space) return 'Zero-width space'
  if (isFlag(text)) return code(text)
  if (text === '🏽') return 'Medium skin tone'
  return text.replaceAll('🏽', ' medium skin tone').replaceAll(join, ' joined to ')
}
function reset() {
  selected.value = undefined
  drag.value = undefined
  hoverGap.value = undefined
  error.value = ''
}
watch(() => props.board, reset)
function lift(index: number) {
  if (props.lit) return
  if (spec.value.fixed?.includes(index)) {
    error.value = 'This piece is tied down.'
    return
  }
  if (index === selected.value) return reset()
  error.value = ''
  selected.value = index
  emit('lift')
}
function place(index: number) {
  if (props.lit || selected.value === undefined) return
  const result = gaps.value[index].result
  if (!result) return
  if ('error' in result) {
    error.value = result.error
    return
  }
  emit('sail', selected.value, index, result.board)
  reset()
}
function start(e: PointerEvent, index: number) {
  if (e.button !== 0 || !e.isPrimary || props.lit) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  drag.value = { id: e.pointerId, source: index, x: e.clientX, y: e.clientY, active: false }
}
function track(e: PointerEvent) {
  const held = drag.value
  if (!held || held.id !== e.pointerId || spec.value.fixed?.includes(held.source)) return
  if (!held.active && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 8) return
  if (!held.active) {
    if (selected.value !== held.source) lift(held.source)
    held.active = true
  }
  const rect = rope.value!.getBoundingClientRect()
  const i = Math.round(((e.clientX - rect.left) / rect.width) * props.board.length)
  hoverGap.value =
    i >= 0 && i <= props.board.length && e.clientY >= rect.top - 28 && e.clientY <= rect.bottom + 28
      ? i
      : undefined
}
function release(e: PointerEvent) {
  const held = drag.value
  if (!held || held.id !== e.pointerId) return
  drag.value = undefined
  if (!held.active) return lift(held.source)
  if (hoverGap.value !== undefined) place(hoverGap.value)
  hoverGap.value = undefined
}
</script>

<template>
  <div class="bunting" @keydown.esc="reset">
    <div class="rig">
      <div v-for="{ view, sight } in pictures" :key="view.name" class="view">
        <div class="caption">
          <strong>{{ view.name }}</strong>
          <span v-if="view.cut">−{{ view.cut }} {{ view.unit ? 'UTF-16 units' : 'piece' }}</span>
          <span v-if="sight.flags" class="count"
            >{{ sight.flags.length }} / {{ view.flags.length }}</span
          >
          <Check v-if="sight.matched" :size="16" aria-label="Matched" />
        </div>
        <div class="hung" :aria-label="view.name + ' sees'" role="group">
          <span v-if="sight.error" class="error">{{ sight.error }}</span>
          <span
            v-for="(flag, i) in sight.flags"
            :key="i"
            class="pennant"
            :class="{ single: isFlag(flag) && code(flag).length === 1 }"
            :aria-label="label(flag)"
          >
            <span v-if="isFlag(flag)" class="country" :data-country="code(flag)">{{
              code(flag)
            }}</span>
            <Link2 v-else-if="flag === join" :size="17" aria-label="Zero-width joiner" />
            <Unlink2 v-else-if="flag === space" :size="17" aria-label="Zero-width space" />
            <span v-else-if="looseTone(flag)" class="toned" aria-hidden="true">
              <template v-for="(part, index) in flag.split('🏽')" :key="index">
                <span v-if="index" class="swatch"></span>
                <bdi v-if="part">{{ part }}</bdi>
              </template>
            </span>
            <bdi v-else>{{ flag }}</bdi>
          </span>
        </div>
        <div class="targets" role="group" :aria-label="view.name + ' targets'">
          <span
            v-for="(flag, i) in view.flags"
            :key="i"
            :class="{
              met: sight.flags?.[i] !== undefined && (flag === null || flag === sight.flags[i]),
            }"
          >
            <span v-if="flag === null" aria-label="Any flag">—</span>
            <span v-else-if="isFlag(flag)">{{ code(flag) }}</span>
            <Unlink2 v-else-if="flag === space" :size="16" aria-label="Zero-width space" />
            <Link2 v-else-if="flag === join" :size="16" aria-label="Zero-width joiner" />
            <bdi v-else>{{ flag }}</bdi>
          </span>
        </div>
      </div>
      <div
        class="rail"
        ref="rope"
        :style="{ '--pieces': board.length }"
        @pointermove="track"
        @pointerup="release"
        @pointercancel="reset"
      >
        <button
          v-for="(piece, i) in board"
          :key="i"
          class="piece"
          :class="{ tied: spec.fixed?.includes(i) }"
          :aria-label="
            'Piece ' + (i + 1) + ', ' + label(piece) + (spec.fixed?.includes(i) ? ', tied' : '')
          "
          :aria-pressed="selected === i"
          :disabled="lit"
          :data-piece="i"
          @pointerdown="start($event, i)"
          @click="$event.detail === 0 && lift(i)"
        >
          <span v-if="isFlag(piece)">{{ code(piece) }}</span>
          <span v-else-if="piece === '🏽'" class="swatch" aria-hidden="true"></span>
          <Link2 v-else-if="piece === join" :size="19" aria-hidden="true" />
          <Unlink2 v-else-if="piece === space" :size="19" aria-hidden="true" />
          <bdi v-else>{{ piece }}</bdi>
          <span v-if="camera" class="stitches" aria-hidden="true"
            ><i v-for="n in piece.length" :key="n"></i
          ></span>
          <Anchor v-if="spec.fixed?.includes(i)" class="lock" :size="14" aria-hidden="true" />
        </button>
        <button
          v-for="gap in gaps"
          :key="gap.index"
          class="gap"
          :class="{ allowed: gap.allowed, hover: hoverGap === gap.index }"
          :style="{ left: (100 * gap.index) / board.length + '%' }"
          :disabled="selected === undefined || lit"
          :data-gap="gap.index"
          :aria-label="'Gap ' + (gap.index + 1)"
          @click="place(gap.index)"
        >
          <span aria-hidden="true"></span>
        </button>
      </div>
    </div>
    <div class="feedback" aria-live="polite">
      <span v-if="lit" class="fact">{{ stage.fact }}</span>
      <span v-else-if="error" class="error">{{ error }}</span>
      <span v-else-if="selected !== undefined">{{ label(board[selected]) }} · Choose a gap.</span>
      <span v-else>{{ stage.instruction }}</span>
    </div>
  </div>
</template>

<style scoped>
.bunting {
  width: min(100%, 630px);
  flex: 1;
  display: flex;
  flex-direction: column;
}
.rig {
  display: grid;
  align-content: center;
  justify-items: center;
  gap: clamp(10px, 1.6dvh, 25px);
  flex: 1;
  padding: 8px 0 4px;
}
.view {
  width: min(100%, 540px);
}
.caption {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #a7ced1;
  font: 500 13px/1.2 system-ui;
  margin-bottom: 7px;
}
.caption strong {
  color: #d7edeb;
}
.caption .count {
  color: #ffce7d;
  font-weight: 650;
}
.caption svg {
  color: #80e6c6;
}
.hung,
.targets {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 7px;
}
.hung {
  background: linear-gradient(transparent 3px, #b49164 3px 5px, transparent 5px);
  min-height: 48px;
  position: relative;
}
.hung::before,
.hung::after {
  content: '';
  width: 7px;
  height: 7px;
  background: #e6ba82;
  border-radius: 50%;
  position: absolute;
  top: 1px;
}
.hung::before {
  left: 0;
}
.hung::after {
  right: 0;
}
.pennant {
  display: grid;
  place-items: center;
  font:
    600 22px/1 Georgia,
    'Segoe UI Emoji',
    serif;
  line-height: 1;
  padding: 0 8px 6px;
  min-width: 42px;
  height: 46px;
  background: #f7e0b4;
  color: #143747;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%);
  box-shadow: inset 0 4px #d4ae73;
  transform-origin: center top;
  animation: hoist 0.33s ease-out;
}
.pennant:nth-child(even) {
  background: #b6e0d5;
  box-shadow: inset 0 4px #71a9a9;
}
.pennant.single {
  min-width: 31px;
  background: #8eb3b9;
}
@media (min-width: 501px) and (max-height: 830px) {
  .rig {
    gap: 10px;
    padding-block: 0;
  }
  .hung {
    min-height: 42px;
  }
  .pennant {
    height: 42px;
  }
}
.country {
  font: 750 16px/1 system-ui;
  letter-spacing: 0.05em;
}
.country[data-country]::before {
  content: '';
  display: block;
  width: 24px;
  height: 8px;
  margin: 0 auto 3px;
}
.country[data-country='CA']::before {
  background: linear-gradient(90deg, #dd5343 25%, #fff5db 25% 75%, #dd5343 75%);
}
.country[data-country='MX']::before {
  background: linear-gradient(90deg, #32816a 33%, #fff5db 33% 66%, #d94433 66%);
}
.country[data-country='US']::before {
  background: repeating-linear-gradient(#c14643 0 2px, #fff5db 2px 4px);
}
.country[data-country='AU']::before {
  background: linear-gradient(115deg, #c34642 20%, #fff5db 20% 30%, #15435e 30%);
}
.country[data-country='SM']::before {
  background: linear-gradient(#fff5db 50%, #5696c9 50%);
}
.targets {
  margin: 6px 0 0;
}
.targets > span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 37px;
  height: 28px;
  color: #ffce7d;
  border: 1px solid #d59d57;
  border-radius: 4px;
  padding: 1px 5px;
  font: 650 14px/1 system-ui;
}
.targets > span.met {
  color: #153240;
  background: #ffce7d;
}
.targets bdi {
  font-size: 19px;
}
.rail {
  display: grid;
  grid-template-columns: repeat(var(--pieces), minmax(0, 1fr));
  width: min(calc(100% - 24px), calc(var(--pieces) * 63px));
  position: relative;
  margin-block: 4px 26px;
  background: linear-gradient(transparent 48%, #c8a576 48% 54%, transparent 54%);
}
.piece {
  position: relative;
  min-width: 0;
  margin: 0 3px;
  font: 700 22px/1.1 system-ui;
  color: #e3f6eb;
  border: 1px solid #638b95;
  background: linear-gradient(#214a5b, #173645);
  box-shadow: 0 3px 0 #041521;
  padding: 0;
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
  transition:
    transform 0.18s,
    background 0.18s;
}
.piece[aria-pressed='true'] {
  transform: translateY(-7px);
  color: #142e39;
  background: #ffce7d;
  border-color: #ffdf97;
}
.piece.tied {
  color: #f6bf80;
  border-color: #bf9466;
}
.toned {
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 0.9em;
}
.toned .swatch {
  flex: none;
  width: 0.8em;
  height: 0.8em;
}
.swatch {
  display: block;
  width: 1em;
  height: 1em;
  border: 1px solid #ffddaf;
  border-radius: 50%;
  background: #c68753;
  box-shadow: inset 0 -3px 0 #9e603a;
}
.piece:disabled {
  opacity: 1;
}
.lock {
  position: absolute;
  top: -8px;
  right: -3px;
  background: #0c2636;
}
.stitches {
  display: flex;
  gap: 3px;
  position: absolute;
  bottom: 3px;
}
.stitches i {
  width: 4px;
  height: 5px;
  background: #a6cfca;
  transform: skewX(-23deg);
}
.piece[aria-pressed='true'] .stitches i {
  background: #254759;
}
.gap {
  position: absolute;
  width: calc(100% / var(--pieces));
  height: 36px;
  padding: 0;
  top: calc(100% - 3px);
  min-height: 36px;
  transform: translateX(-50%);
  touch-action: manipulation;
}
.gap span {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #5e8792;
}
.gap.allowed span {
  width: 13px;
  height: 13px;
  background: #92e4d4;
  clip-path: polygon(50% 0, 100% 75%, 60% 75%, 60% 100%, 40% 100%, 40% 75%, 0 75%);
}
.gap.hover span,
.gap:hover span {
  background: #ffce7d;
  transform: scale(1.45);
}
.feedback {
  display: grid;
  place-items: center;
  min-height: 50px;
  color: #c6e0e1;
  font-size: 15px;
  line-height: 1.3;
  text-wrap: balance;
}
.error {
  color: #ffbda0;
}
@keyframes hoist {
  from {
    transform: translateY(-6px) scaleY(0.85);
    opacity: 0.7;
  }
  to {
    transform: translateY(0) scaleY(1);
    opacity: 1;
  }
}
@media (max-width: 500px) {
  .rig {
    gap: 15px;
  }
  .piece {
    font-size: 18px;
    margin: 0 2px;
    min-height: 40px;
  }
  .piece svg {
    max-width: 17px;
  }
  .pennant {
    min-width: 34px;
    padding-inline: 5px;
    font-size: 19px;
    height: 42px;
  }
  .hung,
  .targets {
    gap: 4px;
  }
  .targets > span {
    min-width: 33px;
    height: 26px;
  }
  .feedback {
    font-size: 14px;
  }
  .caption {
    font-size: 12px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pennant {
    animation: none;
  }
  .piece {
    transition: none;
  }
}
</style>
