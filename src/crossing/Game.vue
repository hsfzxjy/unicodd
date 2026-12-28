<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import {
  Map,
  Radio,
  Undo2,
  Redo2,
  RotateCcw,
  X,
  Check,
  ChevronRight,
  Volume2,
  VolumeX,
  BookOpen,
} from '@lucide/vue'
import { sound, setSound } from './foley'
import Coast from './Coast.vue'
import Board from './Board.vue'
import Cable from './Cable.vue'
import Fleet from './Fleet.vue'
import Bunting from './Bunting.vue'
import Mirror from './Mirror.vue'
import Print from './Print.vue'
import { buntingRules } from './bunting'
import { mirrorRules, wrapRules } from './mirror'
import { printRules } from './print'
import { cableRules } from './cable'
import { fleetRules } from './fleet'
import { chapters, stages } from './stages'
import { boardKind, solved, type Board as Position, type Normalize } from './rules'
import { available, voyage, save } from './voyage'

const props = defineProps<{ norm: Normalize }>()
const state = reactive(voyage(stages, props.norm))
const stage = computed(() => stages[state.current])
const acts = computed(() =>
  chapters.map((chapter) => {
    const start = stages.indexOf(chapter.stops[0])
    const stops = chapter.stops.filter((_, i) => available(stages, state.logs, start + i))
    const completed = stops.filter((_, i) => state.logs[start + i].proof).length
    return { ...chapter, start, available: stops, completed }
  }),
)
const act = computed(
  () => acts.value.filter((chapter) => chapter.start <= state.current).at(-1) ?? acts.value[0],
)
const boards = {
  lights: Board,
  cable: Cable,
  bunting: Bunting,
  mirror: Mirror,
  print: Print,
  fleet: Fleet,
}
const boardView = computed(() => boards[boardKind(stage.value)])
const log = computed(() => state.logs[state.current])
const position = computed(() => log.value.frames[log.value.cursor])
const lit = computed(() => !!stage.value && solved(stage.value, position.value, props.norm))
const ending = computed(() => state.current === stages.length)
const progress = computed(() => Math.max(0, state.current + (lit.value ? 1 : 0)) / stages.length)
const dialog = ref<HTMLDialogElement>()
const expanded = ref('')
function showVoyage() {
  expanded.value = act.value.name
  dialog.value?.showModal()
}
const keyDialog = ref<HTMLDialogElement>()
const heading = ref<HTMLElement>()
const revision = ref(0)
const audible = ref(true)
const soundKey = 'unicodd.crossing.sound'
try {
  audible.value = localStorage.getItem(soundKey) !== 'off'
} catch {
  // Use the default when browser storage is disabled.
}
setSound(audible.value)
function toggleSound() {
  audible.value = !audible.value
  setSound(audible.value)
  if (audible.value) sound('lift')
  try {
    localStorage.setItem(soundKey, audible.value ? 'on' : 'off')
  } catch {
    // The preference still applies to the current session.
  }
}
const legend = computed(() => {
  if (stage.value.cable) return cableRules
  if (stage.value.bunting) return buntingRules
  if (stage.value.mirror) return stage.value.mirror.kind === 'wrap' ? wrapRules : mirrorRules
  if (stage.value.print) return printRules
  if (stage.value.fleet) return fleetRules
  const seen = act.value.available
  const items = [
    'Match every gold flag and leave the other docks empty.',
    'Drag a character along a route, or tap its dock and then its destination. Only the last piece lifts.',
    'A loose mark can land on another piece. A base needs an empty dock.',
  ]
  if (seen.some((s) => s.docks.some((dock) => dock.kind === 'press')))
    items.push('Press joins pieces into one character where possible.')
  if (seen.some((s) => s.docks.some((dock) => dock.kind === 'split')))
    items.push('Split separates a character into its parts.')
  if (seen.some((s) => s.routes.some((route) => route[2] === 'swell')))
    items.push('Waves block loose marks.')
  if (seen.some((s) => s.routes.some((route) => route[2] === 'oneway')))
    items.push('Arrows allow travel in one direction.')
  if (seen.some((s) => s.dies)) items.push('A dock holds up to three parts, even when they fuse.')
  return items
})
function open(index: number) {
  if (index !== state.current) sound('sail')
  dialog.value?.close()
  state.current = index
  revision.value++
  save(state, stages)
  nextTick(() => {
    heading.value?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  })
}
function sail(from: number, to: number, board: Position) {
  const entry = log.value
  entry.steps.splice(entry.cursor, Infinity, [from, to])
  entry.frames.splice(entry.cursor + 1, Infinity, board)
  entry.cursor++
  if (lit.value) entry.proof ??= entry.steps.slice(0, entry.cursor)
  sound(lit.value ? 'lit' : (stage.value.docks[to]?.kind ?? 'drop'))
  save(state, stages)
}
function rewind(cursor: number) {
  log.value.cursor = cursor
  revision.value++
  save(state, stages)
}
function proceed() {
  open(state.current + 1)
}
function replay() {
  for (const entry of state.logs) {
    entry.steps = []
    entry.frames = [entry.frames[0]]
    entry.cursor = 0
  }
  open(0)
}
</script>

<template>
  <main class="sea" :class="{ compact: stage?.dies }">
    <Coast :progress="progress" :lit="lit" :ending="ending" :act="act.name" />
    <header>
      <div class="brand">
        <svg
          width="30"
          height="30"
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="11" stroke-width="1.2" />
          <path
            d="M16 1L19 13L31 16L19 19L16 31L13 19L1 16L13 13Z"
            stroke-width="1.4"
            fill="#122538"
          />
          <path
            d="M16 1V16L19 13ZM31 16H16L19 19ZM16 31V16L13 19ZM1 16H16L13 13Z"
            fill="currentColor"
          />
        </svg>
        UNICODD
      </div>
      <div class="tools">
        <button
          aria-label="Sound"
          :aria-pressed="audible"
          :title="audible ? 'Mute sound' : 'Enable sound'"
          @click="toggleSound"
        >
          <Volume2 v-if="audible" :size="19" /><VolumeX v-else :size="19" />
        </button>
        <button class="voyage" @click="showVoyage"><Map :size="18" /> Voyage</button>
      </div>
    </header>
    <section v-if="state.current < 0 || ending" class="cover">
      <h1 ref="heading" tabindex="-1">{{ ending ? 'Daybreak' : 'The Night Crossing' }}</h1>
      <p v-if="ending">
        Two cups of tea sit on the bollard. For the first time in thirty years, neither of you has a
        shift to get back to.
      </p>
      <p v-else>
        The channel lights are out. Your sister’s ferry is still at sea. Keep the radio open and
        bring the boats home.
      </p>
      <button v-if="ending" class="primary" @click="replay">
        Sail again <ChevronRight :size="18" />
      </button>
      <button v-else class="primary" @click="open(0)">
        Take the watch <ChevronRight :size="18" />
      </button>
    </section>
    <section v-else class="play">
      <div class="title">
        <span class="stop-count"
          >{{ act.name }}
          <span>{{ state.current - act.start + 1 }} / {{ act.stops.length }}</span></span
        >
        <h1 ref="heading" tabindex="-1">{{ stage.name }}</h1>
      </div>
      <div class="radio" aria-live="polite">
        <span class="speaker"><Radio :size="17" /> Nell</span>
        <span>{{ lit ? stage.reply : stage.radio }}</span>
      </div>
      <component
        :is="boardView"
        :key="revision"
        :norm="norm"
        :stage="stage"
        :board="position"
        :lit="lit"
        @sail="sail"
        @lift="sound('lift')"
      />
      <footer>
        <button @click="keyDialog?.showModal()"><BookOpen :size="17" /> Rules</button>
        <button :disabled="!log.cursor" @click="rewind(log.cursor - 1)">
          <Undo2 :size="19" /> Undo
        </button>
        <button :disabled="log.cursor === log.steps.length" @click="rewind(log.cursor + 1)">
          <Redo2 :size="19" /> Redo
        </button>
        <button :disabled="!log.cursor" @click="rewind(0)"><RotateCcw :size="17" /> Restart</button>
        <button v-if="lit" class="primary" @click="proceed">
          {{ state.current === stages.length - 1 ? 'Dock' : 'Sail on' }} <ChevronRight :size="18" />
        </button>
      </footer>
    </section>
    <dialog v-if="stage" ref="keyDialog" aria-labelledby="rules-heading">
      <div class="title">
        <h2 id="rules-heading">{{ act.name }} · Rules</h2>
        <button aria-label="Close rules" @click="keyDialog?.close()"><X :size="21" /></button>
      </div>
      <p v-for="line in legend" :key="line">{{ line }}</p>
    </dialog>
    <dialog ref="dialog" aria-labelledby="voyage-heading">
      <div class="title">
        <h2 id="voyage-heading">Voyage</h2>
        <button aria-label="Close voyage" @click="dialog?.close()"><X :size="21" /></button>
      </div>
      <section v-for="chapter in acts" :key="chapter.name">
        <button
          class="chapter"
          :aria-expanded="expanded === chapter.name"
          @click="expanded = expanded === chapter.name ? '' : chapter.name"
        >
          {{ chapter.name }}
          <span>{{ chapter.completed }} / {{ chapter.stops.length }}</span>
          <ChevronRight :size="16" />
        </button>
        <ol v-if="expanded === chapter.name">
          <li v-for="(stop, i) in chapter.available" :key="i">
            <button
              :aria-current="state.current === chapter.start + i ? 'step' : undefined"
              @click="open(chapter.start + i)"
            >
              <span>{{ i + 1 }}</span
              >{{ stop.name }}
              <Check v-if="state.logs[chapter.start + i].proof" :size="18" />
            </button>
          </li>
        </ol>
      </section>
      <button v-if="available(stages, state.logs, stages.length)" @click="open(stages.length)">
        Daybreak
      </button>
    </dialog>
  </main>
</template>
