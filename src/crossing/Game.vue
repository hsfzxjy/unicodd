<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onBeforeUnmount,
  provide,
  reactive,
  ref,
  toRef,
  watch,
} from 'vue'
import {
  Map,
  Radio,
  Undo2,
  Redo2,
  RotateCcw,
  X,
  Music,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Volume2,
  BookOpen,
  Settings,
  Check,
  ExternalLink,
  Image as ImageIcon,
} from '@lucide/vue'
import { sound, setSoundVolume } from './foley'
import { setMusicVolume } from './music'
import { loadPreferences, motionPreference, savePreferences } from './preferences'
import Chart from './Chart.vue'
import Logbook from './Logbook.vue'
import { hasLogbookCard } from './logbookCards'
import Coast from './Coast.vue'
import Margin from './Margin.vue'
import Postcards from './Postcards.vue'
import SharedStop from './SharedStop.vue'
import {
  cardTitle,
  collectCard,
  collectVoyage,
  loadPostcards,
  minimums,
  postcardKey,
  savePostcards,
  sharedDestination,
  today,
  type Postcard,
  type SpecialCardId,
} from './postcards'
import { unusualBerth } from './margin'
import RuleGuide from './RuleGuide.vue'
import Board from './Board.vue'
import Cable from './Cable.vue'
import Fleet from './Fleet.vue'
import Bunting from './Bunting.vue'
import Mirror from './Mirror.vue'
import Print from './Print.vue'
import { chapters, stages, storyProgress } from './stages'
import { boardKind, solved, type Board as Position, type Normalize } from './rules'
import { available, chart, voyage, save } from './voyage'

const props = defineProps<{ norm: Normalize }>()
const state = reactive(voyage(stages, props.norm, chapters))
// The developer preview uses a temporary copy of the verified voyage. Neither
// an arbitrary selection nor a preview solve is ever written to the real save.
const development = import.meta.env.DEV
const preview = ref(false)
const previewKey = 'unicodd.crossing.dev-preview'
const previewLastKey = 'unicodd.crossing.dev-preview-last'
let normalSnapshot: ReturnType<typeof voyage> | undefined
function enterPreview(index = state.current) {
  normalSnapshot = JSON.parse(JSON.stringify(state))
  preview.value = true
  state.current = index
  if (index >= 0 && index < stages.length) state.lastPlayed = index
}
if (development) {
  try {
    const saved = sessionStorage.getItem(previewKey)
    const index = Number(saved)
    if (saved !== null && Number.isInteger(index) && index >= -1 && index <= stages.length) {
      enterPreview(index)
      const prior = sessionStorage.getItem(previewLastKey)
      const last = Number(prior)
      if (
        index === -1 &&
        prior !== null &&
        Number.isInteger(last) &&
        last >= 0 &&
        last < stages.length
      )
        state.lastPlayed = last
    }
  } catch {
    // Preview can still be used without session storage.
  }
}
function persistVoyage() {
  if (development && preview.value) {
    try {
      sessionStorage.setItem(previewKey, String(state.current))
      sessionStorage.setItem(previewLastKey, String(state.lastPlayed))
    } catch {
      // The temporary copy remains usable without storage.
    }
    return
  }
  save(state, stages)
}
const stage = computed(() => stages[state.current])
const acts = computed(() => chart(stages, state.logs, chapters, development && preview.value))
const postcards = reactive(loadPostcards())
const pulse = ref(0)
const toastCards = ref<Postcard[]>([])
const toastVisible = ref(false)
let toastTimer: ReturnType<typeof setTimeout> | undefined
const toastText = computed(() =>
  toastCards.value.length === 1
    ? 'New postcard · ' + cardTitle(toastCards.value[0])
    : toastCards.value.length + ' new postcards',
)
const rewardBatch = ref<{
  index: number | null
  knowledge?: number
  cards: Postcard[]
  record?: string
}>()
const postcardRewardMode = ref(false)
let advanceAfterPostcard = false
function clearToast() {
  if (toastTimer !== undefined) clearTimeout(toastTimer)
  toastTimer = undefined
  toastCards.value = []
  toastVisible.value = false
}
function resumeToast() {
  if (!toastCards.value.length || rewardBatch.value || document.querySelector('dialog[open]'))
    return
  if (toastTimer !== undefined) clearTimeout(toastTimer)
  toastVisible.value = true
  toastTimer = setTimeout(clearToast, 2600)
}
function notifySpecial(card: Postcard) {
  toastCards.value.push(card)
  pulse.value++
  resumeToast()
}
function openToast() {
  const card = toastCards.value.length === 1 ? toastCards.value[0] : undefined
  clearToast()
  showPostcards(card, !card)
}
onBeforeUnmount(clearToast)
function collectSpecial(id: SpecialCardId) {
  if (preview.value) return
  const card: Postcard = { kind: 'special', id, date: today(), unread: true }
  if (collectCard(postcards, card)) {
    savePostcards(postcards)
    notifySpecial(card)
  }
}
const unreadPostcards = computed(() => postcards.filter((c) => c.unread).length)
function markPostcardSeen(key: string) {
  const card = postcards.find((c) => postcardKey(c) === key)
  if (rewardBatch.value)
    rewardBatch.value.cards = rewardBatch.value.cards.filter((c) => postcardKey(c) !== key)
  if (card?.unread) {
    delete card.unread
    savePostcards(postcards)
  }
}
function markAllPostcardsSeen() {
  if (!unreadPostcards.value) return
  for (const card of postcards) delete card.unread
  clearToast()
  savePostcards(postcards)
}
const trueLogs = normalSnapshot?.logs ?? state.logs
if (collectVoyage(postcards, chart(stages, trueLogs, chapters), trueLogs)) savePostcards(postcards)
const postcardDialog = ref<HTMLDialogElement>()
const postcardRevision = ref(0)
const postcardsOpen = ref(false)
const openingPostcard = ref<Postcard>()
const openingSpecial = ref(false)
const sharedDialog = ref<HTMLDialogElement>()
const sharedIndex = ref<number>()
const sharedRevision = ref(0)
function showPostcards(card?: Postcard, special = false, reward = false) {
  postcardRewardMode.value = reward
  advanceAfterPostcard = false
  openingSpecial.value = special
  cancelReward()
  openingPostcard.value =
    card && (postcards.find((c) => postcardKey(c) === postcardKey(card)) ?? card)
  postcardRevision.value++
  postcardsOpen.value = true
  nextTick(() => {
    if (!postcardDialog.value?.open) postcardDialog.value?.showModal()
  })
}
function closePostcards() {
  const wasReward = postcardRewardMode.value
  const advance = advanceAfterPostcard
  postcardRewardMode.value = false
  advanceAfterPostcard = false
  postcardsOpen.value = false
  if (wasReward && !rewardBatch.value?.cards.length) {
    const index = rewardBatch.value?.index
    rewardBatch.value = undefined
    if (advance && index === state.current && lit.value) proceed()
  }
  clearShareHash('knowledge')
  clearShareHash('collection')
  afterDialogClosed()
}
function guestCompleted(moves: number) {
  if (sharedIndex.value === undefined) return
  const id = stages[sharedIndex.value].name
  const isNew = !postcards.some((c) => c.kind === 'challenge' && c.id === id)
  if (
    Object.hasOwn(minimums, id) &&
    collectCard(postcards, { kind: 'challenge', id, moves, date: today(), unread: true })
  ) {
    savePostcards(postcards)
    const card = postcards.find((c) => c.kind === 'challenge' && c.id === id)!
    pulse.value++
    rewardBatch.value = {
      index: null,
      cards: [card],
      ...(isNew ? {} : { record: postcardKey(card) }),
    }
    scheduleRewards()
  }
}
function guestPostcard() {
  if (sharedIndex.value !== undefined) {
    const id = stages[sharedIndex.value].name
    const card = postcards.find((c) => c.kind === 'challenge' && c.id === id)
    if (card) showPostcards(card)
  }
}
function clearShareHash(kind: 'challenge' | 'knowledge' | 'voyage' | 'collection') {
  if (sharedDestination(location.hash)?.kind === kind) {
    history.replaceState(history.state, '', location.pathname + location.search)
  }
}
function handleShared() {
  const destination = sharedDestination(location.hash)
  if (!destination) return
  if (destination.kind === 'collection') {
    showPostcards(undefined, true)
    return
  }
  if (destination.kind === 'voyage') {
    showVoyage()
    return
  }
  if (destination.kind === 'knowledge') {
    showPostcards({ kind: 'knowledge', id: stages[destination.index].name })
    return
  }
  cancelReward()
  sharedIndex.value = destination.index
  sharedRevision.value++
  nextTick(() => {
    if (!sharedDialog.value?.open) sharedDialog.value?.showModal()
  })
}
onMounted(() => {
  handleShared()
  window.addEventListener('hashchange', handleShared)
})
onBeforeUnmount(() => window.removeEventListener('hashchange', handleShared))
const act = computed(() => {
  if (state.current === stages.length) return acts.value.find((port) => port.name === 'Fleet')!
  return acts.value.find((port) => port.stops.includes(stage.value)) ?? acts.value[0]
})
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
const veteran = computed(() =>
  acts.value.filter((p) => p.expertOf).every((p) => p.completed === p.stops.length),
)
watch(
  [ending, veteran, preview],
  ([home, expert, dev]) => {
    if (home && expert && !dev) collectSpecial('every-star')
  },
  { immediate: true },
)
const ghost = ref(false)
let ghostSeen = false
let previewGhostSeen = false
let ghostTimer: ReturnType<typeof setTimeout> | undefined
function clearGhost() {
  if (ghostTimer !== undefined) clearTimeout(ghostTimer)
  ghostTimer = undefined
  ghost.value = false
}
onBeforeUnmount(clearGhost)
function noticeBerth(board: Position) {
  if (
    (preview.value ? previewGhostSeen : ghostSeen) ||
    !stage.value ||
    !unusualBerth(stage.value, board)
  )
    return
  if (preview.value) previewGhostSeen = true
  else ghostSeen = true
  collectSpecial('fifth-sail')
  ghost.value = true
  ghostTimer = setTimeout(clearGhost, 8500)
}
const marginDialog = ref<HTMLDialogElement>()
const marginLoaded = ref(false)
function showMargin() {
  cancelReward()
  marginLoaded.value = true
  book.value?.close()
  nextTick(() => marginDialog.value?.showModal())
}
function closeMargin() {
  if (!book.value?.open) book.value?.showModal()
  afterDialogClosed()
}
const home = chapters.find((port) => port.name === 'Fleet')!.stops.at(-1)!
// Sailing is driven by arrival at a new stop, never by solving the current board.
const progress = computed(() => storyProgress(state.current))
const dialog = ref<HTMLDialogElement>()
const book = ref<HTMLDialogElement>()
const cardIndex = ref(-1)
const bookRevision = ref(0)
const chartRevision = ref(0)
const announcement = ref('')
const freshCard = ref(false)
const rewardMode = ref(false)
let rewardTimer: ReturnType<typeof setTimeout> | undefined
function cancelReward() {
  if (rewardTimer !== undefined) clearTimeout(rewardTimer)
  rewardTimer = undefined
}
onBeforeUnmount(cancelReward)
function clearRewards() {
  cancelReward()
  rewardBatch.value = undefined
}
function presentRewards() {
  const batch = rewardBatch.value
  if (!batch || rewardMode.value || postcardRewardMode.value || postcardsOpen.value) return
  if (batch.index !== null && (state.current !== batch.index || !lit.value)) {
    clearRewards()
    return
  }
  // A shared challenge may remain underneath its own reward, but never stack
  // two reward cards or interrupt another dialog.
  if (
    Array.from(document.querySelectorAll('dialog[open]')).some(
      (d) => batch.index !== null || d !== sharedDialog.value,
    )
  )
    return
  if (batch.knowledge !== undefined) {
    const index = batch.knowledge
    delete batch.knowledge
    showBook(index, true)
    return
  }
  const card = batch.cards.shift()
  if (card) showPostcards(card, false, true)
  else {
    rewardBatch.value = undefined
    resumeToast()
  }
}
function scheduleRewards() {
  cancelReward()
  rewardTimer = setTimeout(() => {
    rewardTimer = undefined
    presentRewards()
  }, 420)
}
function afterDialogClosed() {
  nextTick(() => {
    presentRewards()
    resumeToast()
  })
}
function closeChart() {
  clearShareHash('voyage')
  afterDialogClosed()
}
function closeShared() {
  clearShareHash('challenge')
  afterDialogClosed()
}
function closeBook() {
  rewardMode.value = false
  afterDialogClosed()
}
function proceedFromPostcard() {
  advanceAfterPostcard = true
  postcardDialog.value?.close()
}

const hasCard = computed(() => !!stage.value && hasLogbookCard(stage.value.name))
const currentPostcard = computed(
  () =>
    !preview.value &&
    stage.value &&
    postcards.find((c) => c.kind === 'challenge' && c.id === stage.value.name),
)
const earned = computed(() =>
  acts.value.reduce(
    (sum, port) => sum + port.completedStops.filter((stop) => hasLogbookCard(stop.name)).length,
    0,
  ),
)
function showVoyage() {
  cancelReward()
  chartRevision.value++
  nextTick(() => dialog.value?.showModal())
}
function showBook(index = -1, reward = false) {
  cancelReward()
  cardIndex.value = index
  rewardMode.value = reward
  if (rewardBatch.value?.knowledge === index) delete rewardBatch.value.knowledge
  if (index === state.current) freshCard.value = false
  bookRevision.value++
  nextTick(() => {
    if (!book.value?.open) book.value?.showModal()
  })
}
const keyDialog = ref<HTMLDialogElement>()
const heading = ref<HTMLElement>()
const boardViewport = ref<HTMLElement>()
const revision = ref(0)
const preferences = reactive(loadPreferences())
provide(motionPreference, toRef(preferences, 'reduceMotion'))
watch(
  () => preferences.soundVolume,
  (value) => setSoundVolume(value / 100),
  { immediate: true, flush: 'sync' },
)
watch(
  () => preferences.musicVolume,
  (value) => setMusicVolume(value / 100),
  { immediate: true, flush: 'sync' },
)
watch(preferences, () => savePreferences(preferences))
const settingsDialog = ref<HTMLDialogElement>()
function togglePreview() {
  if (!development) return
  clearRewards()
  clearGhost()
  announcement.value = ''
  freshCard.value = false
  rewardMode.value = false
  if (preview.value) {
    if (normalSnapshot) Object.assign(state, normalSnapshot)
    normalSnapshot = undefined
    preview.value = false
    try {
      sessionStorage.removeItem(previewKey)
      sessionStorage.removeItem(previewLastKey)
    } catch {
      // No stored preview to clear.
    }
  } else {
    enterPreview()
    persistVoyage()
  }
  revision.value++
}

function showSettings() {
  cancelReward()
  settingsDialog.value?.showModal()
}
function open(index: number) {
  clearRewards()
  clearGhost()
  if (index !== state.current) sound('sail')
  dialog.value?.close()
  state.current = index
  if (index >= 0 && index < stages.length) state.lastPlayed = index
  announcement.value = ''
  freshCard.value = false
  revision.value++
  persistVoyage()
  nextTick(() => {
    heading.value?.focus({ preventScroll: true })
    boardViewport.value?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  })
}
function sail(from: number, to: number, board: Position) {
  const entry = log.value
  entry.steps.splice(entry.cursor, Infinity, [from, to])
  entry.frames.splice(entry.cursor + 1, Infinity, board)
  entry.cursor++
  noticeBerth(board)
  const newlySolved = lit.value && !entry.proof
  if (newlySolved) {
    const locked = acts.value.filter((port) => !port.unlocked)
    entry.proof = entry.steps.slice(0, entry.cursor)
    freshCard.value = hasCard.value
    announcement.value = locked
      .filter((port) => acts.value.find((p) => p.name === port.name)?.unlocked)
      .map((port) => port.name)
      .join(' · ')
  }
  let newRewards: Postcard[] = []
  let record: string | undefined
  if (lit.value && !preview.value) {
    const before = new Set(postcards.map(postcardKey))
    const date = today()
    let challengeChanged = false
    if (act.value.expertOf) {
      // The verified best replay also keeps the score recoverable from voyage history.
      if (entry.proof && entry.cursor < entry.proof.length)
        entry.proof = entry.steps.slice(0, entry.cursor)
      const card: Postcard = {
        kind: 'challenge',
        id: stage.value.name,
        moves: entry.cursor,
        date,
        unread: true,
      }
      challengeChanged = collectCard(postcards, card)
      if (challengeChanged && before.has(postcardKey(card))) record = postcardKey(card)
    }
    const changed = collectVoyage(postcards, acts.value, state.logs, date) || challengeChanged
    if (changed) {
      savePostcards(postcards)
      newRewards = postcards.filter(
        (c) =>
          (!before.has(postcardKey(c)) || postcardKey(c) === record) &&
          c.kind !== 'knowledge' &&
          c.kind !== 'special',
      )
      if (newRewards.length) pulse.value++
    }
  }
  sound(lit.value ? 'lit' : (stage.value.docks[to]?.kind ?? 'drop'))
  persistVoyage()
  if ((newlySolved && hasCard.value) || newRewards.length) {
    rewardBatch.value = {
      index: state.current,
      ...(newlySolved && hasCard.value ? { knowledge: state.current } : {}),
      cards: newRewards,
      record,
    }
    scheduleRewards()
  }
}
function rewind(cursor: number) {
  clearRewards()
  clearGhost()
  log.value.cursor = cursor
  revision.value++
  persistVoyage()
}
const finalBonus = computed(() => !!act.value.requires && stage.value === act.value.stops.at(-1))
const proceedLabel = computed(() =>
  finalBonus.value ? 'Chart' : stage.value === home ? 'Dock' : 'Sail on',
)
function proceed() {
  cancelReward()
  if (
    rewardBatch.value?.index === state.current &&
    (rewardBatch.value.knowledge !== undefined || rewardBatch.value.cards.length)
  ) {
    presentRewards()
    return
  }
  clearRewards()
  if (finalBonus.value) showVoyage()
  else open(stage.value === home ? stages.length : state.current + 1)
}
// Main-voyage stops are consecutive; branch and expert sequences end at
// the chart instead of stepping into an unrelated branch in the storage array.
function canVisit(index: number) {
  return (
    index >= 0 &&
    index <= stages.length &&
    ((development && preview.value) || available(stages, state.logs, index, chapters))
  )
}
const previousIndex = computed(() =>
  act.value.requires && state.current === act.value.start ? -1 : state.current - 1,
)
const nextIndex = computed(() => (stage.value === home ? stages.length : state.current + 1))
const canPrevious = computed(() => canVisit(previousIndex.value))
const canNext = computed(() => (finalBonus.value ? lit.value : canVisit(nextIndex.value)))
const nextName = computed(() =>
  finalBonus.value ? 'Return to chart' : stage.value === home ? 'Dock' : 'Next level',
)
function previousLevel() {
  if (!canPrevious.value) return
  if (
    rewardBatch.value?.index === state.current &&
    (rewardBatch.value.knowledge !== undefined || rewardBatch.value.cards.length)
  ) {
    presentRewards()
    return
  }
  open(previousIndex.value)
}
function nextLevel() {
  if (!canNext.value) return
  if (lit.value) proceed()
  else open(nextIndex.value)
}
function proceedFromCard() {
  const more = !!rewardBatch.value?.cards.length
  book.value?.close()
  if (!more && lit.value) proceed()
}
const knowledgeContinue = computed(() =>
  rewardBatch.value?.cards.length ? 'Next card' : proceedLabel.value,
)
const postcardContinue = computed(() =>
  rewardBatch.value?.cards.length
    ? 'Next card'
    : rewardBatch.value?.index !== null && rewardBatch.value?.index === state.current && lit.value
      ? proceedLabel.value
      : 'Done',
)

function startWatch() {
  const last = state.lastPlayed
  open(
    last >= 0 &&
      last < stages.length &&
      (preview.value || available(stages, state.logs, last, chapters))
      ? last
      : 0,
  )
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
  <main
    class="sea"
    :class="{
      compact: stage?.docks.length && stage.docks.length > 3,
      intro: state.current < 0,
      playing: !!stage,
      'reduce-motion': preferences.reduceMotion,
    }"
  >
    <Coast
      :progress="progress"
      :lit="lit"
      :ending="ending"
      :ghost="ghost"
      :veteran="veteran"
      :act="act.expertOf ?? act.name"
      :intro="state.current < 0"
      @discovered="collectSpecial('night-signal')"
    />
    <header>
      <div class="brand" aria-label="UNICODD">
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
        <nav v-if="state.current >= 0 && !ending" class="play-links" aria-label="GitHub links">
          <a
            class="project-link"
            href="https://github.com/hsfzxjy/unicodd"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Project on GitHub"
            title="Project on GitHub"
          >
            UNICODD <ExternalLink :size="12" aria-hidden="true" />
          </a>
          <a
            class="author-link"
            href="https://github.com/hsfzxjy"
            target="_blank"
            rel="noopener noreferrer"
            title="Author on GitHub"
          >
            By hsfzxjy <ExternalLink :size="11" aria-hidden="true" />
          </a>
        </nav>
        <span v-else-if="ending">UNICODD</span>
      </div>
      <div class="tools">
        <button aria-label="Settings" title="Settings" @click="showSettings">
          <Settings :size="20" />
        </button>
        <button
          class="logbook"
          aria-label="Logbook"
          :title="'Logbook · ' + earned + (earned === 1 ? ' card' : ' cards')"
          @click="showBook()"
        >
          <BookMarked :size="18" /><span>Logbook</span>
        </button>
        <button
          class="postcards-tool"
          aria-label="Postcards"
          :title="unreadPostcards ? unreadPostcards + ' new postcards' : 'Postcards'"
          @click="showPostcards()"
        >
          <ImageIcon :key="pulse" :class="{ 'postcard-pulse': pulse > 0 }" :size="18" /><span
            >Postcards</span
          >
          <i
            v-if="unreadPostcards"
            class="postcard-badge"
            role="status"
            :aria-label="unreadPostcards + ' new postcards'"
            >{{ unreadPostcards }}</i
          >
        </button>
        <button class="voyage" aria-label="Voyage" title="Voyage" @click="showVoyage">
          <Map :size="18" /><span>Voyage</span>
        </button>
      </div>
    </header>
    <div v-if="toastVisible" :key="pulse" class="postcard-toast" role="status">
      <button type="button" @click="openToast">
        <ImageIcon :size="17" aria-hidden="true" /><span>{{ toastText }}</span
        ><ChevronRight :size="16" />
      </button>
    </div>
    <section v-if="state.current < 0 || ending" class="cover">
      <h1 ref="heading" tabindex="-1">{{ ending ? 'Daybreak' : 'UNICODD' }}</h1>
      <div v-if="!ending" class="cover-subtitle">The Night Crossing</div>
      <p v-if="ending" class="cover-verse">
        <span>UNICODD rests beside the quay.</span>
        <span>Alone, the lighthouse watches the sea.</span>
        <span>Two cups of tea beneath rosy skies.</span>
        <span>With Nell beside you, enjoy the sunrise.</span>
      </p>
      <p v-else class="cover-verse">
        <span>Last watch in the lighthouse.</span>
        <span>Last crossing for your sister Nell.</span>
        <span>No channel lights remain in sight.</span>
        <span>Guide UNICODD through the night.</span>
      </p>
      <p v-if="ending && veteran" class="last-watch">
        Nell: Not even the fog could hide a single light from you.
      </p>
      <button v-if="ending" class="primary" @click="replay">
        Sail again <ChevronRight :size="18" />
      </button>
      <button v-else class="primary" @click="startWatch">
        Take the watch <ChevronRight :size="18" />
      </button>
      <nav class="cover-links" aria-label="GitHub links">
        <a href="https://github.com/hsfzxjy" target="_blank" rel="noopener noreferrer">
          By hsfzxjy <ExternalLink :size="13" aria-hidden="true" />
        </a>
        <span class="cover-link-divider" aria-hidden="true"></span>
        <a href="https://github.com/hsfzxjy/unicodd" target="_blank" rel="noopener noreferrer">
          Project on GitHub <ExternalLink :size="13" aria-hidden="true" />
        </a>
      </nav>
    </section>
    <section v-else class="play">
      <div class="level-navigation" role="group" aria-label="Level navigation">
        <button
          class="level-arrow"
          aria-label="Previous level"
          :title="canPrevious ? 'Previous: ' + stages[previousIndex].name : 'No previous level'"
          :disabled="!canPrevious"
          @click="previousLevel"
        >
          <ChevronLeft :size="24" aria-hidden="true" />
        </button>
        <div class="title">
          <span class="stop-count"
            >{{ act.expertOf ?? act.name }}
            <span
              >{{ act.expertOf ? 'Expert ' : '' }}{{ state.current - act.start + 1 }} /
              {{ act.stops.length }}</span
            ></span
          >
          <h1 ref="heading" tabindex="-1">{{ stage.name }}</h1>
        </div>
        <button
          class="level-arrow"
          :class="{ 'ready-to-sail': lit && canNext }"
          :aria-label="nextName"
          :title="
            canNext
              ? finalBonus
                ? 'Return to chart'
                : stage === home
                  ? 'Dock at Daybreak'
                  : 'Next: ' + stages[nextIndex].name
              : 'Next level locked'
          "
          :disabled="!canNext"
          @click="nextLevel"
        >
          <Map v-if="finalBonus" :size="22" aria-hidden="true" />
          <ChevronRight v-else :size="24" aria-hidden="true" />
        </button>
      </div>
      <div class="radio" aria-live="polite">
        <span class="speaker"><Radio :size="17" /> Nell</span>
        <span>{{
          ghost
            ? 'Tower, I count five boats. There are only four names on the register.'
            : lit
              ? stage.reply
              : stage.radio
        }}</span>
      </div>
      <div class="level-controls" role="group" aria-label="Level controls">
        <button @click="keyDialog?.showModal()"><BookOpen :size="17" /> Rules</button>
        <button :disabled="!log.cursor" @click="rewind(log.cursor - 1)">
          <Undo2 :size="19" /> Undo
        </button>
        <button :disabled="log.cursor === log.steps.length" @click="rewind(log.cursor + 1)">
          <Redo2 :size="19" /> Redo
        </button>
        <button :disabled="!log.cursor" @click="rewind(0)"><RotateCcw :size="17" /> Restart</button>
      </div>
      <div
        ref="boardViewport"
        class="board-viewport"
        role="region"
        aria-label="Puzzle board"
        tabindex="0"
      >
        <div class="board-content">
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
          <div
            v-if="lit && (hasCard || announcement || currentPostcard)"
            class="rewards"
            aria-live="polite"
          >
            <button v-if="hasCard" class="earned" @click="showBook(state.current, freshCard)">
              <BookMarked :size="17" /> {{ freshCard ? 'New card' : 'Read card' }}
            </button>
            <button v-if="currentPostcard" class="earned" @click="showPostcards(currentPostcard)">
              <ImageIcon :size="17" /> Postcard
            </button>
            <button v-if="announcement" class="unlocked" @click="showVoyage">
              {{ announcement }} unlocked <ChevronRight :size="16" />
            </button>
          </div>
        </div>
      </div>
    </section>
    <dialog
      ref="settingsDialog"
      class="settings-dialog"
      aria-labelledby="settings-heading"
      @close="afterDialogClosed"
    >
      <div class="title">
        <h2 id="settings-heading">Settings</h2>
        <button aria-label="Close settings" @click="settingsDialog?.close()">
          <X :size="21" />
        </button>
      </div>
      <div class="settings-controls">
        <label class="volume-control">
          <span><Music :size="18" /> Music</span>
          <output>{{ preferences.musicVolume }}%</output>
          <input
            v-model.number="preferences.musicVolume"
            type="range"
            min="0"
            max="100"
            aria-label="Music volume"
          />
        </label>
        <label class="volume-control">
          <span><Volume2 :size="18" /> Sound effects</span>
          <output>{{ preferences.soundVolume }}%</output>
          <input
            v-model.number="preferences.soundVolume"
            type="range"
            min="0"
            max="100"
            aria-label="Sound effects volume"
            @change="sound('lift')"
          />
        </label>
        <button
          class="motion-toggle"
          role="switch"
          :aria-checked="preferences.reduceMotion"
          @click="preferences.reduceMotion = !preferences.reduceMotion"
        >
          <span>Reduce motion</span>
          <span class="toggle-track" aria-hidden="true"><i></i></span>
        </button>
        <div v-if="development" class="dev-setting">
          <button
            class="motion-toggle"
            role="switch"
            :aria-checked="preview"
            aria-describedby="dev-preview-note"
            @click="togglePreview"
          >
            <span>Unlock all stops (dev)</span>
            <span class="toggle-track" aria-hidden="true"><i></i></span>
          </button>
          <small id="dev-preview-note"
            >Preview all chapters and Daybreak. Progress is temporary.</small
          >
        </div>
      </div>
      <div class="settings-footer">
        <button class="primary" @click="settingsDialog?.close()">Done <Check :size="18" /></button>
      </div>
    </dialog>
    <dialog
      v-if="stage"
      ref="keyDialog"
      class="rules-dialog"
      aria-labelledby="rules-heading"
      @close="afterDialogClosed"
    >
      <div class="title">
        <h2 id="rules-heading">{{ act.name }} · Rules</h2>
        <button aria-label="Close rules" @click="keyDialog?.close()"><X :size="21" /></button>
      </div>
      <RuleGuide :stage="stage" />
    </dialog>
    <dialog ref="dialog" class="voyage-dialog" aria-labelledby="voyage-heading" @close="closeChart">
      <Chart
        :key="chartRevision"
        :ports="acts"
        :current="state.current"
        :ending="(development && preview) || available(stages, state.logs, stages.length, chapters)"
        :preview="development && preview"
        @visit="open"
        @close="dialog?.close()"
      />
    </dialog>
    <dialog
      ref="book"
      class="book-dialog"
      :class="{ 'reward-opening': rewardMode }"
      aria-labelledby="logbook-heading"
      @close="closeBook"
    >
      <Logbook
        :key="bookRevision"
        :ports="acts"
        :initial="cardIndex"
        :continue-label="rewardMode ? knowledgeContinue : undefined"
        @close="book?.close()"
        @proceed="proceedFromCard"
        @margin="showMargin"
        @postcard="(id) => showPostcards({ kind: 'knowledge', id })"
      />
    </dialog>
    <dialog
      ref="postcardDialog"
      class="postcard-dialog"
      :class="{ 'reward-opening': postcardRewardMode }"
      aria-labelledby="postcards-heading"
      @close="closePostcards"
    >
      <Postcards
        v-if="postcardsOpen"
        :key="postcardRevision"
        :cards="postcards"
        :selected="openingPostcard"
        :special="openingSpecial"
        :continue-label="postcardRewardMode ? postcardContinue : undefined"
        :record-reward="
          postcardRewardMode &&
          !!openingPostcard &&
          rewardBatch?.record === postcardKey(openingPostcard)
        "
        @proceed="proceedFromPostcard"
        @seen="markPostcardSeen"
        @seen-all="markAllPostcardsSeen"
        @close="postcardDialog?.close()"
      />
    </dialog>
    <dialog
      ref="sharedDialog"
      class="shared-dialog"
      aria-labelledby="shared-heading"
      @close="closeShared"
    >
      <SharedStop
        v-if="sharedIndex !== undefined"
        :key="sharedRevision"
        :index="sharedIndex"
        :norm="norm"
        @close="sharedDialog?.close()"
        @solved="guestCompleted"
        @postcard="guestPostcard"
      />
    </dialog>
    <dialog
      ref="marginDialog"
      class="margin-dialog"
      aria-labelledby="margin-heading"
      @close="closeMargin"
    >
      <Margin
        v-if="marginLoaded"
        :norm="norm"
        @close="marginDialog?.close()"
        @solved="collectSpecial('unlisted-berth')"
      />
    </dialog>
  </main>
</template>
