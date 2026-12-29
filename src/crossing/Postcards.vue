<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { renderPostcard } from './postcardRender'
import { ArrowLeft, Download, Link, Share2, X } from '@lucide/vue'
import {
  cardTitle,
  chapterForCard,
  minimums,
  postcardKey,
  shareURL,
  type Postcard,
  type PostcardKind,
} from './postcards'

const props = defineProps<{ cards: Postcard[]; selected?: Postcard }>()
const emit = defineEmits<{ close: []; seen: [key: string] }>()
const selected = ref<Postcard | undefined>(props.selected)
const active = ref<PostcardKind>(props.selected?.kind ?? 'voyage')
const categories: { kind: PostcardKind; title: string }[] = [
  { kind: 'voyage', title: 'Voyage' },
  { kind: 'challenge', title: 'Challenges' },
  { kind: 'knowledge', title: 'Knowledge' },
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
  if (card.kind === 'challenge') return card.moves + ' moves · optimal ' + minimums[card.id]
  const c = chapterForCard(card)
  return card.kind === 'knowledge'
    ? (c?.name ?? 'Knowledge')
    : c?.stops.length
      ? c.stops.length + ' stops completed'
      : 'Voyage completed'
}
</script>

<template>
  <div class="postcards">
    <header class="postcard-heading">
      <button v-if="selected" aria-label="Postcard collection" @click="selected = undefined">
        <ArrowLeft :size="20" />
      </button>
      <h2 id="postcards-heading">Postcards</h2>
      <span v-if="!selected" class="postcard-count">{{ cards.length }}</span>
      <button aria-label="Close postcards" @click="emit('close')"><X :size="21" /></button>
    </header>
    <template v-if="selected">
      <div class="postcard-preview" :class="{ loading: busy }">
        <img v-if="image" :src="image" :alt="cardTitle(selected) + ' postcard'" />
        <span v-else-if="busy" role="status">Printing your postcard…</span>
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
    </template>
    <template v-else>
      <div class="postcard-tabs" role="group" aria-label="Postcard categories">
        <button
          v-for="category in categories"
          :key="category.kind"
          :aria-pressed="active === category.kind"
          @click="active = category.kind"
        >
          {{ category.title }}
          <small>{{ cards.filter((c) => c.kind === category.kind).length }}</small>
          <i
            v-if="cards.some((c) => c.kind === category.kind && c.unread)"
            class="category-dot"
            aria-label="New postcards"
          ></i>
        </button>
      </div>
      <p v-if="!visible.length" class="postcard-empty">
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
          <span class="mini-sky"
            ><i></i><b></b><em></em><small v-if="card.unread" class="new-mark">New</small></span
          >
          <strong>{{ cardTitle(card) }}</strong>
          <span>{{ subtitle(card) }}</span>
          <small v-if="card.date">{{ card.date }}</small>
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.postcard-heading {
  position: static;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 0 12px;
}
.postcard-heading h2 {
  flex: 1;
  font-size: clamp(26px, 5vw, 36px);
}
.postcard-heading button {
  padding: 0 5px;
  min-width: 32px;
}
.postcard-count {
  color: #b5d7d4;
  font-size: 14px;
  font-weight: 600;
}
.postcard-tabs {
  display: flex;
  border-bottom: 1px solid #52757d;
  gap: 5px;
}
.postcard-tabs button {
  flex: 1;
  min-width: 0;
  padding: 4px 3px;
  gap: 4px;
  border-radius: 0;
  border-bottom: 2px solid transparent;
  font-size: 13px;
}
.postcard-tabs button[aria-pressed='true'] {
  color: #ffda92;
  border-bottom-color: #ffda92;
}
.postcard-tabs small {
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
  font:
    600 18px/1.12 Georgia,
    serif;
}
.postcard-thumbnail > span:not(.mini-sky) {
  font-size: 11px;
  color: #536b67;
  font-weight: 600;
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
  background: linear-gradient(#182743, #657083 67%, #2f6370 68%, #193a4c);
}
.category-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
  background: #ffda92;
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
  left: 25%;
  top: 10%;
  width: 13px;
  height: 13px;
  background: #f8e3b2;
  border-radius: 100%;
}
.mini-sky b {
  position: absolute;
  bottom: 17%;
  right: 14%;
  width: 12px;
  height: 32px;
  background: repeating-linear-gradient(#d8b89a 0 7px, #af6250 7px 11px);
  clip-path: polygon(22% 0, 78% 0, 100% 100%, 0 100%);
}
.mini-sky em {
  position: absolute;
  bottom: 12%;
  left: 42%;
  height: 11px;
  width: 33%;
  background: #f3d2a0;
  border-bottom: 4px solid #b9634d;
  clip-path: polygon(0 0, 100% 0, 90% 100%, 12% 100%);
}
.voyage .mini-sky {
  background: linear-gradient(#2a4d62, #e3aa80 67%, #357780 68%, #193a4c);
}
.knowledge .mini-sky {
  background: linear-gradient(#234f5d, #426f70 67%, #2f6370 68%, #193a4c);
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
  .postcard-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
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
</style>
