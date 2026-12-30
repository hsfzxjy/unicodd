<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Anchor, Check, Flag, Link2, Unlink2, Wrench } from '@lucide/vue'
import { bands, buntingMove, type Lookout } from './bunting'
import { regionalCode as code, flagImage, isFlag } from './flagArt'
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
const model = computed(() => bands(spec.value, props.board))
const line = computed(() => Math.floor((selected.value ?? 0) / 100))
const active = computed(() =>
  line.value ? model.value.rows[line.value - 1].pieces : model.value.rope,
)
const held = computed(() => active.value.find((piece) => piece.id === selected.value))
const hovered = ref<number>()
const highlighted = computed(
  () =>
    held.value ??
    [...model.value.rope, ...model.value.rows.flatMap((row) => row.pieces)].find(
      (piece) => piece.id === hovered.value,
    ),
)
function covers(index: number) {
  const piece = highlighted.value
  return piece && index >= piece.start && index < piece.end
}
const gaps = computed(() =>
  [...active.value.map((piece) => piece.start), props.board.length].map((index) => {
    const result =
      selected.value === undefined
        ? undefined
        : buntingMove(spec.value, props.board, selected.value, index)
    return { index, result, allowed: result && !('error' in result) }
  }),
)
const previewBoard = computed(() => {
  const result = gaps.value.find((gap) => gap.index === hoverGap.value)?.result
  return result && !('error' in result) ? result.board : undefined
})
const preview = computed(() => previewBoard.value && bands(spec.value, previewBoard.value))
const shownBoard = computed(() => previewBoard.value ?? props.board)
function cutPosition(view: Lookout) {
  if (view.unit !== 'utf16') return view.cut
  let remaining = view.cut
  for (const [index, piece] of shownBoard.value.entries()) {
    if (remaining <= piece.length) return index + remaining / piece.length
    remaining -= piece.length
  }
  return shownBoard.value.length
}
function highlightStyle(piece: { start: number; end: number }) {
  const item = highlighted.value
  if (!item || preview.value) return {}
  const start = Math.max(item.start, piece.start)
  const end = Math.min(item.end, piece.end)
  if (start >= end) return {}
  const size = piece.end - piece.start
  return {
    '--covered-start': ((start - piece.start) * 100) / size + '%',
    '--covered-width': ((end - start) * 100) / size + '%',
  }
}
function overlap(piece: { start: number; end: number }) {
  const item = highlighted.value
  return !!item && !preview.value && item.start < piece.end && item.end > piece.start
}
function fullyCovered(piece: { start: number; end: number }) {
  const item = highlighted.value
  return overlap(piece) && item!.start <= piece.start && item!.end >= piece.end
}
const camera = computed(() => spec.value.views.find((v) => v.unit === 'utf16'))
const cuts = computed(() => {
  const cut = camera.value?.cut ?? 0
  let offset = 0
  return shownBoard.value.map((piece) =>
    Array.from({ length: piece.length }, () => {
      offset++
      return { hidden: offset <= cut, edge: offset === cut }
    }),
  )
})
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
  hovered.value = undefined
  error.value = ''
}
watch(() => props.board, reset)
function lift(index: number) {
  if (props.lit) return
  if (spec.value.fixed?.includes(index % 100)) {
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
  const result = gaps.value.find((gap) => gap.index === index)?.result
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
    <div
      class="rig"
      :class="{ dual: model.rows.length > 1, previewing: preview }"
      :style="{ '--pieces': board.length }"
    >
      <div
        v-for="({ view, sight, pieces }, row) in model.rows"
        :key="view.name"
        class="view"
        :class="{ lower: row > 0, inactive: held && line !== row + 1 }"
      >
        <div class="caption">
          <strong>{{ view.name }}</strong>
          <span v-if="view.cut && view.unit">−{{ view.cut }} UTF-16 units</span>
          <Check v-if="sight.matched && view.flags.some(Boolean)" :size="16" aria-label="Matched" />
        </div>
        <div
          class="hung"
          :aria-label="view.name + ' sees'"
          role="group"
          :style="{ '--cut': (100 * cutPosition(view)) / board.length + '%' }"
        >
          <span v-if="view.cut" class="cropped" aria-hidden="true"></span>
          <span v-if="(preview?.rows[row].sight ?? sight).error" class="error">{{
            (preview?.rows[row].sight ?? sight).error
          }}</span>
          <template
            v-for="(group, layer) in [pieces, preview?.rows[row].pieces ?? []]"
            :key="layer"
          >
            <component
              :is="layer === 0 ? 'button' : 'span'"
              v-for="(piece, i) in group"
              :key="piece.id"
              class="pennant"
              :style="{
                gridColumn: piece.start + 1 + ' / ' + (piece.end + 1),
                ...highlightStyle(piece),
              }"
              :class="{
                ghost: layer === 1,
                related: layer === 0 && fullyCovered(piece),
                partial: layer === 0 && overlap(piece) && !fullyCovered(piece),
              }"
              :data-flag="layer === 0 ? piece.id : undefined"
              :aria-hidden="layer === 1 ? true : undefined"
              :disabled="
                lit || spec.fixed?.some((index) => index >= piece.start && index < piece.end)
              "
              :aria-pressed="layer === 0 ? selected === piece.id : undefined"
              :aria-label="view.name + ' flag ' + (i + 1) + ', ' + label(piece.text)"
              @pointerenter="hovered = piece.id"
              @pointerleave="hovered = undefined"
              @focus="hovered = piece.id"
              @blur="hovered = undefined"
              @click="lift(piece.id)"
            >
              <span v-if="isFlag(piece.text)" class="country" :data-country="code(piece.text)">
                <img
                  v-if="flagImage(piece.text)"
                  :src="flagImage(piece.text)"
                  alt=""
                  draggable="false"
                />
                <span>{{ code(piece.text) }}</span>
              </span>
              <Link2 v-else-if="piece.text === join" :size="17" aria-label="Zero-width joiner" />
              <Unlink2 v-else-if="piece.text === space" :size="17" aria-label="Zero-width space" />
              <Wrench
                v-else-if="piece.text === '🔧' || piece.text === '🔧' + join"
                :size="19"
                aria-hidden="true"
              />
              <span v-else-if="looseTone(piece.text)" class="toned" aria-hidden="true">
                <template v-for="(part, index) in piece.text.split('🏽')" :key="index">
                  <span v-if="index" class="swatch"></span>
                  <bdi v-if="part">{{ part }}</bdi>
                </template>
              </span>
              <bdi v-else>{{ piece.text }}</bdi>
            </component>
          </template>
          <template v-if="line === row + 1 && held">
            <button
              v-for="gap in gaps"
              :key="gap.index"
              class="gap"
              :class="{ allowed: gap.allowed, hover: hoverGap === gap.index }"
              :disabled="!gap.allowed"
              :data-gap="gap.index"
              :style="{ left: (100 * gap.index) / board.length + '%' }"
              :aria-label="view.name + ' gap ' + (gap.index + 1)"
              @pointerenter="hoverGap = gap.index"
              @pointerleave="hoverGap = undefined"
              @focus="hoverGap = gap.index"
              @blur="hoverGap = undefined"
              @click="place(gap.index)"
            >
              <span aria-hidden="true"></span>
            </button>
          </template>
        </div>
        <div class="targets" role="group" :aria-label="view.name + ' targets'">
          <strong><Flag :size="14" /> Goal</strong>
          <span v-if="!view.flags.some(Boolean)" class="count-goal" :class="{ met: sight.matched }"
            >{{ view.flags.length }} flags</span
          >
          <template v-else>
            <span
              v-for="(flag, i) in view.flags"
              :key="i"
              :class="{
                met: sight.flags?.[i] !== undefined && (flag === null || flag === sight.flags[i]),
                wildcard: flag === null,
              }"
            >
              <span v-if="flag === null" aria-label="Any flag">Any</span>
              <span v-else-if="isFlag(flag)" class="country" :data-country="code(flag)">
                <img v-if="flagImage(flag)" :src="flagImage(flag)" alt="" draggable="false" />
                <span>{{ code(flag) }}</span>
              </span>
              <Unlink2 v-else-if="flag === space" :size="16" aria-label="Zero-width space" />
              <Link2 v-else-if="flag === join" :size="16" aria-label="Zero-width joiner" />
              <Wrench v-else-if="flag === '🔧'" :size="18" aria-label="Wrench" />
              <bdi v-else>{{ flag }}</bdi>
            </span>
          </template>
        </div>
      </div>
      <div class="rope-axis">
        <div v-if="model.rows.length === 1" class="caption axis-caption">
          <strong>Rope</strong>
        </div>
        <div
          class="rail"
          ref="rope"
          :class="{ locked: spec.flagsOnly }"
          :style="{ '--pieces': board.length }"
          @pointermove="track"
          @pointerup="release"
          @pointercancel="reset"
        >
          <component
            :is="spec.flagsOnly ? 'span' : 'button'"
            v-for="(piece, i) in shownBoard"
            :key="i"
            class="piece"
            :class="{
              tied: spec.fixed?.includes(i),
              related: !preview && covers(i),
              ghost: preview,
            }"
            :aria-label="
              'Piece ' + (i + 1) + ', ' + label(piece) + (spec.fixed?.includes(i) ? ', tied' : '')
            "
            :aria-pressed="selected === i"
            :disabled="lit || spec.flagsOnly"
            :data-piece="spec.flagsOnly ? undefined : i"
            @pointerenter="hovered = i"
            @pointerleave="hovered = undefined"
            @focus="hovered = i"
            @blur="hovered = undefined"
            @pointerdown="!spec.flagsOnly && start($event, i)"
            @click="!spec.flagsOnly && $event.detail === 0 && lift(i)"
          >
            <span v-if="isFlag(piece)">{{ code(piece) }}</span>
            <span v-else-if="piece === '🏽'" class="swatch" aria-hidden="true"></span>
            <Link2 v-else-if="piece === join" :size="19" aria-hidden="true" />
            <Unlink2 v-else-if="piece === space" :size="19" aria-hidden="true" />
            <Wrench v-else-if="piece === '🔧'" :size="19" aria-hidden="true" />
            <bdi v-else>{{ piece }}</bdi>
            <span v-if="camera" class="stitches" aria-hidden="true">
              <i v-for="(stitch, n) in cuts[i]" :key="n" :class="stitch"></i>
            </span>
            <Anchor v-if="spec.fixed?.includes(i)" class="lock" :size="14" aria-hidden="true" />
          </component>
          <template v-if="line === 0 && !spec.flagsOnly">
            <button
              v-for="gap in gaps"
              :key="gap.index"
              class="gap"
              :class="{ allowed: gap.allowed, hover: hoverGap === gap.index }"
              :style="{ left: (100 * gap.index) / board.length + '%' }"
              :disabled="selected === undefined || lit"
              :data-gap="gap.index"
              :aria-label="'Gap ' + (gap.index + 1)"
              @pointerenter="hoverGap = gap.index"
              @pointerleave="hoverGap = undefined"
              @focus="hoverGap = gap.index"
              @blur="hoverGap = undefined"
              @click="place(gap.index)"
            >
              <span aria-hidden="true"></span>
            </button>
          </template>
        </div>
      </div>
    </div>
    <div class="feedback" aria-live="polite">
      <span v-if="lit" class="fact">{{ stage.fact }}</span>
      <span v-else-if="error" class="error">{{ error }}</span>
      <span v-else-if="preview" class="preview">After move</span>
      <span v-else-if="held"
        >{{ label(held.text) }} · Choose a gap on
        {{ line ? spec.views[line - 1].name : 'the rope' }}.</span
      >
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
  gap: 8px;
  flex: 1;
  padding: 8px 0 4px;
}
.view {
  width: min(calc(100% - 24px), calc(var(--pieces) * 63px), 540px);
  display: flex;
  flex-direction: column;
  align-items: center;
  order: 0;
}
.view.lower {
  order: 2;
}
.view:not(.lower) .caption {
  order: -2;
}
.view.lower .caption {
  order: 2;
  margin-block: 7px 0;
}
.rope-axis {
  order: 1;
  width: min(calc(100% - 24px), calc(var(--pieces) * 63px), 540px);
}
.axis-caption {
  margin-bottom: 5px;
}
.axis-caption strong {
  color: #a7ced1;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
}
.dual {
  --rope-clearance: 20px;
}
.dual .view:not(.lower) .hung {
  padding-bottom: var(--rope-clearance);
}
.dual .rope-axis {
  padding-bottom: var(--rope-clearance);
}
.dual .rope-axis .rail {
  margin-block: 0;
}
.dual .hung,
.dual .rail {
  background-image:
    repeating-linear-gradient(90deg, #7dabb32b 0 1px, transparent 1px calc(100% / var(--pieces))),
    linear-gradient(transparent 3px, #b49164 3px 5px, transparent 5px);
}
.dual .rail {
  background-image:
    repeating-linear-gradient(90deg, #7dabb32b 0 1px, transparent 1px calc(100% / var(--pieces))),
    linear-gradient(transparent 48%, #c8a576 48% 54%, transparent 54%);
}
.cropped {
  position: absolute;
  left: 0;
  top: 0;
  width: var(--cut);
  height: 46px;
  background: repeating-linear-gradient(135deg, #a5b4b015 0 3px, transparent 3px 9px);
  border-right: 2px solid #e3aa75;
  box-sizing: border-box;
  pointer-events: none;
  z-index: 1;
}
.view.inactive .pennant:not(.related, .partial, .ghost) {
  opacity: 0.78;
}
.previewing .pennant:not(.ghost) {
  visibility: hidden;
}
.pennant.ghost {
  opacity: 0.92;
  background: #d3ebe3;
  box-shadow: none;
  border: 2px dashed #65b3a5;
  animation: none;
  pointer-events: none;
}
.piece.ghost {
  transform: none;
  background: #173c48;
  border: 1px dashed #7acbbf;
  color: #bde8df;
  box-shadow: none;
  transition: none;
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
  color: var(--text-muted);
  font-weight: var(--weight-label);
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
  min-height: 62px;
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--pieces), minmax(0, 1fr));
  gap: 0;
  width: 100%;
  margin: 0 auto;
  padding-bottom: 16px;
}
.hung .error {
  grid-column: 1 / -1;
  grid-row: 1;
  padding-top: 10px;
  padding-left: var(--cut);
  font-size: 12px;
}
.hung .gap {
  top: calc(100% - 26px);
  z-index: 2;
}
.hung .gap:disabled {
  visibility: hidden;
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
  grid-row: 1;
  place-items: center;
  font:
    600 22px/1 Georgia,
    'Segoe UI Emoji',
    serif;
  line-height: 1;
  padding: 0 8px 6px;
  min-width: 0;
  margin-inline: 2px;
  height: 46px;
  background: #c9e2d9;
  color: #143747;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%);
  box-shadow: inset 0 4px #71a9a9;
  transform-origin: center top;
  animation: hoist 0.33s ease-out;
}
.pennant.related {
  background: #91e8d8;
  box-shadow: inset 0 4px #49b7a9;
}
.pennant.partial::after {
  content: '';
  position: absolute;
  top: 0;
  left: var(--covered-start);
  width: var(--covered-width);
  height: 7px;
  background: #23ae9d;
  pointer-events: none;
}
.pennant[aria-pressed='true'] {
  transform: translateY(-5px);
  background: #62eece;
  color: #093545;
  box-shadow: inset 0 0 0 3px #4ba89b;
}
.pennant[aria-pressed='true']::before {
  content: '';
  position: absolute;
  inset: 3px 4px 8px;
  border: 1px solid #22867c;
  border-radius: 4px;
}
.pennant {
  position: relative;
}
.pennant:not(:disabled):hover {
  color: var(--goal-ink);
  background: #9ceadb;
}
.pennant:focus-visible {
  box-shadow: inset 0 0 0 3px #4f9b9f;
}
.pennant:disabled:not([aria-pressed='true']) {
  filter: saturate(0.7);
}
@media (min-width: 501px) and (max-height: 830px) {
  .rig {
    gap: 10px;
    padding-block: 0;
  }
  .hung {
    min-height: 58px;
  }
  .pennant {
    height: 42px;
  }
}
.country {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 0;
  font: 750 13px/1 system-ui;
  letter-spacing: 0.04em;
}
.country img {
  display: block;
  width: 24px;
  height: 18px;
  max-width: 100%;
  object-fit: contain;
  flex: none;
  border-radius: 2px;
}
.targets:has(.country img) > span {
  height: 36px;
}
.targets .country {
  font-size: 12px;
}
.targets .country img {
  width: 20px;
  height: 15px;
}
.targets {
  margin: 0 auto 8px;
  order: -1;
  padding: 4px 8px;
  width: fit-content;
  background: var(--goal-gold);
  color: var(--goal-ink);
  border-radius: 6px;
  box-shadow: 0 2px #946939;
}
.dual .view:not(.lower) .targets {
  margin-bottom: 16px;
}
.view.lower .targets {
  order: 1;
  margin: 0 auto;
}
.targets strong {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
}
.targets > span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 37px;
  height: 28px;
  color: var(--goal-ink);
  border: 1px solid #ad7b4c;
  border-radius: 4px;
  padding: 1px 5px;
  font: 650 14px/1 system-ui;
}
.targets > span.met {
  color: var(--goal-ink);
  background: #fff3d4;
  box-shadow: inset 0 -3px #4e908b;
}
.targets > span.wildcard {
  border-style: dashed;
  color: #674d31;
  font-size: 12px;
}
.targets > .count-goal {
  min-width: 62px;
  font-size: 12px;
}
.targets bdi {
  font-size: 19px;
}
.rail {
  display: grid;
  grid-template-columns: repeat(var(--pieces), minmax(0, 1fr));
  width: 100%;
  position: relative;
  margin-block: 0 20px;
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
  background: #62eece;
  border-color: #b7ffea;
}
.piece.related {
  color: var(--goal-ink);
  background: #8adfce;
  border-color: #93ebd7;
}
.piece.related .stitches i {
  background: #254759;
}
.rail.locked {
  margin-bottom: 0;
}
.locked .piece {
  display: grid;
  place-items: center;
  min-height: 32px;
  border-radius: 4px;
  font-size: 16px;
  user-select: none;
  color: #e3f6eb;
}
.locked .piece.related {
  color: var(--goal-ink);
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
.piece .stitches i.hidden {
  background: #e69771;
  width: 5px;
  height: 6px;
  transform: none;
  border-radius: 1px;
}
.stitches i.edge {
  position: relative;
}
.stitches i.edge::after {
  content: '';
  position: absolute;
  top: -3px;
  left: calc(100% + 1px);
  width: 2px;
  height: 11px;
  background: #ffd9a8;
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
  width: 16px;
  height: 15px;
  background: #92e4d4;
  clip-path: polygon(50% 0, 100% 75%, 60% 75%, 60% 100%, 40% 100%, 40% 75%, 0 75%);
}
.gap.allowed:focus-visible {
  outline-offset: -2px;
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
  color: var(--text-muted);
  font-size: var(--ui-feedback);
  line-height: 1.3;
  text-wrap: balance;
}
.preview {
  color: #91e8d8;
}
.preview span {
  display: block;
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
    gap: 6px;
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
    min-width: 0;
    padding-inline: 0;
    font-size: 19px;
    height: 42px;
  }
  .targets {
    gap: 4px;
    padding-inline: 5px;
  }
  .targets strong {
    font-size: 11px;
    white-space: nowrap;
  }
  .targets > span {
    min-width: 29px;
    height: 26px;
  }
  .feedback {
    font-size: 14px;
  }
  .caption {
    font-size: 12px;
  }
}
@media (max-width: 365px) {
  .pennant {
    margin-inline: 1px;
    font-size: 16px;
  }
  .piece {
    font-size: 16px;
  }
  .toned {
    font-size: 0.8em;
    gap: 1px;
  }
  .country {
    font-size: 12px;
  }
}

@media (max-width: 500px) and (max-height: 590px) {
  .rig {
    gap: 3px;
    padding-block: 0;
  }
  .dual {
    --rope-clearance: 12px;
  }
  .caption {
    margin-bottom: 3px;
  }
  .view.lower .caption {
    margin-block: 3px 0;
  }
  .targets {
    margin-bottom: 3px;
    padding-block: 2px;
  }
  .hung {
    min-height: 54px;
    padding-bottom: 10px;
  }
  .feedback {
    min-height: 0;
    font-size: 13px;
  }
}
@container board-space (max-height: 480px) {
  .rig {
    gap: 3px;
    padding-block: 0;
  }
  .dual {
    --rope-clearance: 12px;
  }
  .caption {
    margin-bottom: 3px;
  }
  .view.lower .caption {
    margin-block: 3px 0;
  }
  .targets {
    margin-bottom: 3px;
    padding-block: 2px;
  }
  .hung {
    min-height: 54px;
    padding-bottom: 10px;
  }
  .feedback {
    min-height: 0;
    font-size: 13px;
  }
}
</style>
