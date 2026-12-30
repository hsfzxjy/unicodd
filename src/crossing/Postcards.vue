<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { renderPostcard } from './postcardRender'
import LogbookPlate from './LogbookPlate.vue'
import { logbookCards } from './logbookCards'
import { harbourLight } from './light'
import { stages, storyProgress } from './stages'
import { ArrowLeft, CheckCheck, ChevronRight, Download, Link, Share2, X } from '@lucide/vue'
import {
  cardTitle,
  chapterForCard,
  stageForCard,
  postcardOptimal,
  postcardKey,
  shareURL,
  specialCards,
  type Postcard,
  type PostcardKind,
} from './postcards'

const props = defineProps<{
  cards: Postcard[]
  selected?: Postcard
  special?: boolean
  continueLabel?: string
  recordReward?: boolean
}>()
const emit = defineEmits<{ close: []; seen: [key: string]; seenAll: []; proceed: [] }>()
const selected = ref<Postcard | undefined>(props.selected)
const active = ref<PostcardKind>(props.selected?.kind ?? (props.special ? 'special' : 'voyage'))
const categories: { kind: PostcardKind; title: string }[] = [
  { kind: 'voyage', title: 'Voyage' },
  { kind: 'challenge', title: 'Challenges' },
  { kind: 'knowledge', title: 'Knowledge' },
  { kind: 'special', title: 'Secrets' },
]
const visible = computed(() => props.cards.filter((c) => c.kind === active.value))
const url = computed(() => (selected.value ? shareURL(selected.value, location.href) : ''))
const image = ref('')
const blob = ref<Blob>()
const busy = ref(false)
const status = ref('')
let revision = 0
function clearImage() {
  if (image.value) URL.revokeObjectURL(image.value)
  image.value = ''
  blob.value = undefined
}
watch(
  selected,
  async (card) => {
    const turn = ++revision
    clearImage()
    status.value = ''
    busy.value = !!card
    if (!card) return
    try {
      const canvas = document.createElement('canvas')
      await renderPostcard(canvas, card, shareURL(card, location.href))
      const value = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Could not render PNG'))), 'image/png'),
      )
      if (turn !== revision) return
      blob.value = value
      image.value = URL.createObjectURL(value)
      emit('seen', postcardKey(card))
    } catch {
      if (turn === revision)
        status.value = 'Could not render this postcard. Open it again to retry.'
    } finally {
      if (turn === revision) busy.value = false
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  revision++
  clearImage()
})
// Miniatures are lightweight CSS scenes driven by the same story position
// as the printable card; the full PNG is still rendered only when opened.
function thumbnailScene(card: Postcard) {
  const final = card.id === 'crossing' || card.id === 'all-stops'
  const stop = stageForCard(card) ?? chapterForCard(card)?.stops.at(-1)
  const progress = final ? 1 : stop ? storyProgress(stages.indexOf(stop)) : 0
  const light = harbourLight(progress, final)
  const sun = light.sunOpacity > light.moonOpacity
  return {
    '--mini-dawn': `${light.dawn * 100}%`,
    '--mini-twilight': `${Math.max(light.twilight, light.dawn) * 100}%`,
    '--mini-disc-x': `${sun ? light.sunX : light.moonX}%`,
    '--mini-disc-y': `${Math.min(54, sun ? light.sunY : light.moonY)}%`,
    '--mini-disc-opacity': sun ? light.sunOpacity : light.moonOpacity,
    '--mini-disc-color': sun ? '#ffe1a6' : '#dce7ed',
    '--mini-boat-x': `${9 + 53 * progress}%`,
  }
}
function read(card: Postcard) {
  active.value = card.kind
  selected.value = card
}
function filename() {
  return (
    'unicodd-' +
    (selected.value
      ? cardTitle(selected.value)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
      : 'postcard') +
    '.png'
  )
}
function download() {
  if (!image.value) return
  const a = document.createElement('a')
  a.href = image.value
  a.download = filename()
  a.click()
}
async function copyLink() {
  if (!url.value) return
  try {
    if (!navigator.clipboard) throw Error('Clipboard unavailable')
    await navigator.clipboard.writeText(url.value)
    status.value = 'Link copied.'
  } catch {
    const input = document.createElement('textarea')
    input.value = url.value
    input.style.position = 'fixed'
    input.style.opacity = '0'
    document.body.append(input)
    input.select()
    try {
      status.value = document.execCommand('copy')
        ? 'Link copied.'
        : 'Select and copy the link below.'
    } catch {
      status.value = 'Select and copy the link below.'
    } finally {
      input.remove()
    }
  }
}
async function share() {
  if (!blob.value) return
  const file = new File([blob.value], filename(), { type: 'image/png' })
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: cardTitle(selected.value!),
        ...(url.value ? { url: url.value } : {}),
      })
      return
    }
    download()
    status.value = 'Image saved. Share the PNG wherever you like.'
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return
    download()
  }
}
function subtitle(card: Postcard) {
  if (card.kind === 'special') return 'A rare discovery'
  if (card.kind === 'challenge') return card.moves + ' moves · optimal ' + postcardOptimal(card)
  const c = chapterForCard(card)
  return card.kind === 'knowledge'
    ? (c?.name ?? 'Knowledge')
    : c?.stops.length
      ? c.stops.length + ' stops completed'
      : 'Voyage completed'
}
</script>

<template>
  <div class="postcards" :class="{ 'postcard-reward': continueLabel }">
    <header class="postcard-heading">
      <button
        v-if="selected && !continueLabel"
        aria-label="Postcard collection"
        @click="selected = undefined"
      >
        <ArrowLeft :size="20" />
      </button>
      <h2 id="postcards-heading">
        {{ continueLabel ? (recordReward ? 'New record' : 'New postcard') : 'Postcards' }}
      </h2>
      <span v-if="!selected" class="postcard-count">{{ cards.length }}</span>
      <button
        v-if="!selected"
        class="mark-all-read"
        aria-label="Mark all as read"
        title="Mark all as read"
        :disabled="!cards.some((c) => c.unread)"
        @click="emit('seenAll')"
      >
        <CheckCheck :size="19" aria-hidden="true" /><span>Mark all read</span>
      </button>
      <button aria-label="Close postcards" @click="emit('close')"><X :size="21" /></button>
    </header>
    <div
      v-if="selected"
      class="postcard-scroll postcard-detail"
      tabindex="0"
      aria-label="Postcard details"
    >
      <div class="postcard-preview" :class="{ loading: busy }">
        <img v-if="image" :src="image" :alt="cardTitle(selected) + ' postcard'" />
        <span v-else-if="busy" role="status">Printing your postcard…</span>
      </div>
      <div v-if="continueLabel" class="postcard-continue">
        <button class="primary" @click="emit('proceed')">
          {{ continueLabel }} <ChevronRight :size="17" />
        </button>
      </div>
      <div class="postcard-actions">
        <button :disabled="!image" @click="download"><Download :size="18" /> Save PNG</button>
        <button :disabled="!url" @click="copyLink"><Link :size="17" /> Copy link</button>
        <button class="primary" :disabled="!image" @click="share">
          <Share2 :size="18" /> Share
        </button>
      </div>
      <p v-if="status" class="postcard-status" role="status">{{ status }}</p>
      <div v-if="url" class="postcard-url">
        <input
          :value="url"
          readonly
          aria-label="Postcard link"
          @focus="($event.target as HTMLInputElement).select()"
        /><a :href="url" target="_blank" rel="noopener noreferrer">Open ↗</a>
      </div>
      <p v-else class="postcard-status">
        Offline copy. Open the hosted game to include a shareable QR code.
      </p>
    </div>
    <template v-else>
      <div class="postcard-tabs" role="group" aria-label="Postcard categories">
        <button
          v-for="category in categories"
          :key="category.kind"
          :aria-pressed="active === category.kind"
          @click="active = category.kind"
        >
          {{ category.title }}
          <small
            >{{ cards.filter((c) => c.kind === category.kind).length
            }}{{ category.kind === 'special' ? ' / 4' : '' }}</small
          >
          <i
            v-if="cards.some((c) => c.kind === category.kind && c.unread)"
            class="category-dot"
            aria-label="New postcards"
          ></i>
        </button>
      </div>
      <div
        :key="active"
        class="postcard-scroll postcard-collection"
        tabindex="0"
        aria-label="Postcard collection contents"
      >
        <template v-if="active === 'special'">
          <p class="secret-note">
            Four postcards lie beyond the charted voyage. Find them in your own way.
          </p>
          <div class="secret-grid">
            <template v-for="slot in specialCards" :key="slot.id">
              <button
                v-if="visible.find((c) => c.id === slot.id)"
                class="secret-tile"
                :class="'secret-' + slot.mark"
                @click="read(visible.find((c) => c.id === slot.id)!)"
              >
                <span class="secret-face">
                  <svg class="secret-mini" viewBox="0 0 80 64" aria-hidden="true">
                    <g v-if="slot.mark === 'I'">
                      <path
                        d="M5 11Q23 5 40 14Q57 5 75 11V51Q57 46 40 55Q23 46 5 51Z"
                        fill="#e5cc98"
                        stroke="#f7e4ba"
                      />
                      <path
                        d="M40 14V55M12 22L32 26M12 30L32 34M48 26L68 22M48 34L68 30"
                        stroke="#79513a"
                        fill="none"
                      />
                      <circle cx="65" cy="48" r="8" fill="#a84e42" stroke="#dbbb7c" />
                    </g>
                    <g v-else-if="slot.mark === 'II'">
                      <circle cx="56" cy="15" r="10" fill="#c7dcdf" opacity=".5" />
                      <path
                        d="M40 10V43M36 12L15 41H36ZM44 18L63 41H44ZM11 43H69L59 50H22Z"
                        fill="#c7dcdf"
                        stroke="#d8ebea"
                      />
                      <path d="M5 56H28M35 54H65M25 60H58" stroke="#c7dcdf" opacity=".5" />
                    </g>
                    <g v-else-if="slot.mark === 'III'">
                      <path d="M41 17L2 38H78Z" fill="#ffe3a5" opacity=".3" />
                      <path d="M33 23H47L53 53H27Z" fill="#f3d6a3" />
                      <path d="M32 24H48L50 33H30ZM29 43H51L53 50H27Z" fill="#b45b4d" />
                      <path d="M32 15H48V23H32Z" fill="#ffedb6" />
                      <path d="M30 15L40 7L50 15Z" fill="#b45b4d" />
                    </g>
                    <g v-else>
                      <circle cx="40" cy="30" r="20" fill="#f6d7a5" stroke="#f8e9c3" />
                      <path d="M7 43H73M7 50H73M15 57H65" stroke="#f8e9c3" opacity=".7" />
                      <path
                        d="M18 23Q28 16 39 25Q50 16 61 23M35 35Q42 30 50 36Q57 31 65 35"
                        stroke="#754d47"
                        stroke-width="2"
                        fill="none"
                      />
                    </g>
                  </svg>
                  <small v-if="visible.find((c) => c.id === slot.id)?.unread" class="secret-new"
                    >New</small
                  >
                </span>
                <strong>{{ slot.title }}</strong>
                <small>Discovered</small>
              </button>
              <div v-else class="secret-tile sealed" aria-label="Undiscovered special postcard">
                <span class="secret-face">
                  <svg viewBox="0 0 64 64" aria-hidden="true">
                    <circle
                      cx="32"
                      cy="32"
                      r="25"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1"
                    />
                    <path
                      d="M32 6L37 27L58 32L37 37L32 58L27 37L6 32L27 27Z"
                      fill="none"
                      stroke="currentColor"
                    />
                    <path
                      d="M32 16L35 29L48 32L35 35L32 48L29 35L16 32L29 29Z"
                      fill="currentColor"
                      opacity=".45"
                    />
                  </svg>
                </span>
                <strong>Sealed postcard</strong>
                <small>Undiscovered</small>
              </div>
            </template>
          </div>
        </template>
        <p v-else-if="!visible.length" class="postcard-empty">
          {{
            active === 'voyage'
              ? 'Complete a passage to collect a postcard.'
              : active === 'challenge'
                ? 'Solve an expert stop to record your best crossing.'
                : 'Discover Unicode knowledge to collect cards.'
          }}
        </p>
        <div v-else class="postcard-grid">
          <button
            v-for="card in visible"
            :key="postcardKey(card)"
            class="postcard-thumbnail"
            :class="card.kind"
            @click="read(card)"
          >
            <LogbookPlate
              v-if="card.kind === 'knowledge'"
              :plate="logbookCards[card.id]?.plate"
              :port="logbookCards[card.id]?.chapter ?? ''"
              :index="chapterForCard(card)?.stops.findIndex((stop) => stop.name === card.id) ?? 0"
              thumbnail
            />
            <span v-else class="mini-sky" :style="thumbnailScene(card)"
              ><i></i><b></b><em></em><small v-if="card.unread" class="new-mark">New</small></span
            >
            <strong>{{ cardTitle(card) }}</strong>
            <span v-if="card.kind === 'knowledge'" class="knowledge-caption">
              {{ subtitle(card) }}<small v-if="card.unread" class="new-mark">New</small>
            </span>
            <span v-else>{{ subtitle(card) }}</span>
            <small v-if="card.date">{{ card.date }}</small>
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.postcards {
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-height: calc(92dvh - 30px);
  overflow: hidden;
}
.postcard-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-bottom: 5px;
}
.postcard-scroll:focus-visible {
  outline: 1px solid #93f4e3;
  outline-offset: -1px;
}
.postcard-heading {
  flex: 0 0 auto;
  position: static;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 0 12px;
}
.postcard-heading h2 {
  flex: 1;
  font-size: var(--dialog-heading);
}
.postcard-heading button {
  padding: 0 5px;
  min-width: 32px;
}
.mark-all-read {
  white-space: nowrap;
  font-size: 12px;
  color: #ffda92;
  gap: 5px;
}
.mark-all-read:disabled {
  color: #79999e;
}
.postcard-count {
  color: var(--text-secondary);
  font-size: var(--ui-label);
  font-weight: var(--weight-label);
}
.postcard-tabs {
  flex: 0 0 auto;
  display: flex;
  border-bottom: 1px solid #3e626e;
  gap: 5px;
}
.postcard-tabs button {
  position: relative;
  flex: 1;
  min-width: 0;
  padding: 4px 3px;
  gap: 4px;
  border-radius: 0;
  border-bottom: 2px solid transparent;
  font-size: var(--ui-label);
  color: var(--text-muted);
}
.postcard-tabs button[aria-pressed='true'] {
  color: #ffda92;
  border-bottom-color: #ffda92;
}
.postcard-tabs small {
  white-space: nowrap;
  font-size: 11px;
  color: #a9c9cd;
}
.postcard-empty {
  margin: 30px 0;
  color: #c2dbd9;
  text-align: center;
  font-size: 14px;
}
.postcard-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}
.postcard-thumbnail {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 5px;
  min-width: 0;
  background: #fff0d1;
  color: #163a48;
  border-radius: 4px;
  text-align: left;
  padding: 8px 8px 11px;
  box-shadow: 0 3px #061c26;
}
.postcard-thumbnail:not(:disabled):hover {
  color: #163a48;
  background: #fff6e1;
}
.postcard-thumbnail strong {
  font: 500 17px/1.2 var(--font-display);
}
.postcard-thumbnail > span:not(.mini-sky):not(.plate) {
  font-size: 11px;
  color: #536b67;
  font-weight: var(--weight-normal);
}
.postcard-thumbnail small {
  font-size: 10px;
  color: #7f7a67;
  margin-top: auto;
}
.mini-sky {
  position: relative;
  display: block;
  width: 100%;
  height: 52px;
  overflow: hidden;
  border-radius: 2px;
  background: linear-gradient(#182743, #657083 67%, #2f6370 68%, #193a4c);
  background: linear-gradient(
    color-mix(in srgb, #15243d, #39778d var(--mini-dawn, 0%)),
    color-mix(
        in srgb,
        color-mix(in srgb, #435573, #936e81 var(--mini-twilight, 0%)),
        #f8b989 var(--mini-dawn, 0%)
      )
      66%,
    #315b65 67%,
    #183a4a
  );
}
.category-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
  background: #ffda92;
}
.knowledge-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 4px;
}
.knowledge-caption .new-mark {
  margin: 0;
  padding: 1px 4px;
  border-radius: 3px;
  background: #ffd990;
  color: #123341;
  font: 750 10px/1.2 system-ui;
}
.mini-sky .new-mark {
  position: absolute;
  z-index: 1;
  right: 4px;
  top: 4px;
  padding: 2px 4px;
  font: 750 10px/1.2 system-ui;
  border-radius: 3px;
  color: #123341;
  background: #ffda92;
}
.mini-sky i {
  position: absolute;
  left: var(--mini-disc-x, 25%);
  top: var(--mini-disc-y, 10%);
  width: 11px;
  height: 11px;
  transform: translate(-50%, -50%);
  background: var(--mini-disc-color, #f8e3b2);
  opacity: var(--mini-disc-opacity, 1);
  border-radius: 100%;
}
.mini-sky b {
  position: absolute;
  bottom: 17%;
  right: 14%;
  width: 11px;
  height: 27px;
  background: repeating-linear-gradient(#d5bfa7 0 6px, #ab6558 6px 10px);
  clip-path: polygon(22% 0, 78% 0, 100% 100%, 0 100%);
}
.mini-sky em {
  position: absolute;
  bottom: 12%;
  left: var(--mini-boat-x, 42%);
  height: 13px;
  width: 25%;
}
.mini-sky em::before {
  content: '';
  position: absolute;
  inset: 8px 0 0;
  background: #c47758;
  clip-path: polygon(0 0, 100% 0, 88% 100%, 13% 100%);
}
.mini-sky em::after {
  content: '';
  position: absolute;
  inset: 1px 18% 5px 13%;
  background: repeating-linear-gradient(90deg, #ecd7ae 0 3px, #8b7459 3px 5px);
  border-top: 2px solid #b9634d;
  border-radius: 2px 2px 0 0;
}
.secret-note {
  color: #d4c59b;
  font:
    14px/1.5 Georgia,
    serif;
  margin: 14px 0 10px;
  text-align: center;
}
.secret-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.secret-tile {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: stretch;
  gap: 5px;
  padding: 8px;
  border-radius: 4px;
  background: #fff0d1;
  color: #163a48;
  text-align: left;
}
.secret-tile:not(.sealed):hover {
  background: #fff6e1;
  color: #163a48;
}
.secret-tile strong {
  min-height: 2.4em;
  font:
    600 15px/1.2 Georgia,
    serif;
}
.secret-tile small {
  font: 11px/1.2 system-ui;
}
.secret-face {
  display: grid;
  place-items: center;
  position: relative;
  width: 100%;
  height: 92px;
  background: #243e43;
  color: #ebcb86;
  border: 1px solid currentColor;
  outline: 1px solid #a79a7744;
  outline-offset: -5px;
}
.secret-face svg {
  width: 47px;
  height: 47px;
}
.secret-face .secret-mini {
  width: 76px;
  height: 64px;
}
.secret-I .secret-face {
  background: #715034;
  color: #ffe6b3;
}
.secret-II .secret-face {
  background: #233d51;
  color: #b7d7db;
}
.secret-III .secret-face {
  background: #111c36;
  color: #ffe7ab;
}
.secret-IV .secret-face {
  background: #b86e56;
  color: #fff0c5;
}
.sealed {
  background: #183746;
  color: #b6c9c6;
  border: 1px solid #5a7779;
}
.sealed .secret-face {
  background: #142d39;
  color: #ab9269;
  border-color: #796a50;
}
.secret-new {
  position: absolute;
  top: 4px;
  right: 4px;
  background: #ffda92;
  color: #123341;
  padding: 2px 4px;
  border-radius: 3px;
}
.postcard-preview {
  display: grid;
  place-items: center;
  min-height: 160px;
}
.postcard-preview img {
  display: block;
  width: min(100%, 480px);
  height: auto;
  border-radius: 3px;
  box-shadow: 0 3px 12px #061820;
}
.postcard-reward .postcard-preview img {
  width: auto;
  max-width: 100%;
  max-height: min(49dvh, 540px);
  object-fit: contain;
}
.postcard-continue {
  display: flex;
  justify-content: center;
  margin-top: 10px;
}
.postcard-preview.loading {
  color: #b5d7d4;
}
.postcard-actions {
  display: flex;
  justify-content: center;
  gap: 5px;
  margin: 12px 0 5px;
  flex-wrap: wrap;
}
.postcard-actions button {
  padding-inline: 8px;
  font-size: 13px;
}
.postcard-status {
  font-size: 13px;
  color: #c6e0df;
  text-align: center;
}
.postcard-url {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 10px 0;
  color: #b5d7d4;
  font-size: 12px;
}
.postcard-url input {
  width: 0;
  flex: 1;
  background: #173a4a;
  border: 1px solid #557b84;
  color: #cee5e4;
  padding: 7px;
  border-radius: 4px;
  font: inherit;
}
.postcard-url a {
  color: #ffda92;
  white-space: nowrap;
}
@media (max-width: 600px) {
  .secret-grid,
  .postcard-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .postcard-tabs button {
    flex-direction: column;
    gap: 2px;
    font-size: 12px;
    padding: 4px 1px;
    min-height: 42px;
  }
  .postcard-tabs small {
    font-size: 10px;
  }
  .postcard-tabs .category-dot {
    position: absolute;
    right: 3px;
    top: 3px;
    width: 5px;
    height: 5px;
  }
  .postcard-thumbnail strong {
    font-size: 16px;
  }
  .postcard-thumbnail {
    padding: 6px;
  }
  .postcard-actions button {
    font-size: 12px;
    gap: 4px;
    padding-inline: 6px;
  }
}
@media (max-width: 420px) {
  .mark-all-read span {
    display: none;
  }
}
@media (max-width: 355px) {
  .postcard-tabs button {
    font-size: 10px;
  }
}
</style>
