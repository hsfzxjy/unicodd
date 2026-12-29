<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowLeft, ChevronLeft, ChevronRight, Share2, X } from '@lucide/vue'
import type { Port } from './voyage'
import LogbookPlate from './LogbookPlate.vue'
import { hasLogbookCard, logbookCards } from './logbookCards'

const props = defineProps<{ ports: Port[]; initial: number; continueLabel?: string }>()
const emit = defineEmits<{ close: []; proceed: []; margin: []; postcard: [id: string] }>()
const current = ref(props.initial)
const groups = computed(() =>
  props.ports.map((port) => {
    const discoveries = port.stops.filter((stage) => hasLogbookCard(stage.name))
    return {
      port,
      total: discoveries.length,
      items: discoveries
        .filter((stage) => port.completedStops.includes(stage))
        .map((stage) => {
          const index = port.stops.indexOf(stage)
          return {
            stage,
            port,
            index,
            ordinal: discoveries.indexOf(stage) + 1,
            id: port.start + index,
          }
        }),
    }
  }),
)
const cards = computed(() => groups.value.flatMap((group) => group.items))
const card = computed(() => cards.value.find((item) => item.id === current.value))
const total = computed(() => groups.value.reduce((sum, group) => sum + group.total, 0))
const number = computed(() => cards.value.findIndex((item) => item.id === current.value))
const book = ref<HTMLElement>()
const focus = ref<HTMLButtonElement>()
let galleryScroll = 0
function read(id: number) {
  if (current.value < 0) galleryScroll = book.value?.closest('dialog')?.scrollTop ?? 0
  current.value = id
  nextTick(() => {
    book.value?.closest('dialog')?.scrollTo(0, 0)
    focus.value?.focus({ preventScroll: true })
  })
}
function closeCard() {
  const id = current.value
  current.value = -1
  nextTick(() => {
    book.value?.closest('dialog')?.scrollTo(0, galleryScroll)
    book.value?.querySelector<HTMLButtonElement>('[data-card="' + id + '"]')?.focus()
  })
}

const detail = computed(() => card.value && logbookCards[card.value.stage.name])
</script>

<template>
  <div ref="book" class="book">
    <div class="toolbar">
      <button v-if="card && !continueLabel" ref="focus" @click="closeCard">
        <ArrowLeft :size="17" /> Index
      </button>
      <h2 id="logbook-heading">{{ continueLabel ? 'New card' : 'Logbook' }}</h2>
      <span v-if="!continueLabel" class="count">{{ cards.length }} / {{ total }}</span>
      <button aria-label="Close logbook" @click="emit('close')"><X :size="21" /></button>
    </div>
    <template v-if="card">
      <article class="page" :class="card.port.name">
        <div class="running">
          {{ card.port.name }} <span>{{ String(card.ordinal).padStart(2, '0') }}</span>
        </div>
        <h3>{{ card.stage.name }}</h3>
        <LogbookPlate :plate="detail?.plate" :port="card.port.name" :index="card.index" />
        <p>{{ card.stage.fact }}</p>
        <p class="note">{{ detail?.note }}</p>
        <button
          v-if="card.stage.name === 'A new number'"
          class="printer-mark"
          aria-label="Printer’s mark"
          @click="emit('margin')"
        >
          ⁂
        </button>
      </article>
      <button class="card-share" @click="emit('postcard', card.stage.name)">
        <Share2 :size="16" /> Share card
      </button>
      <div v-if="continueLabel" class="reward-actions">
        <button class="primary" autofocus @click="emit('proceed')">
          {{ continueLabel }} <ChevronRight :size="18" />
        </button>
      </div>
      <div v-else class="turn">
        <button :disabled="number === 0" @click="read(cards[number - 1].id)">
          <ChevronLeft :size="17" /> Previous
        </button>
        <span>{{ number + 1 }} / {{ cards.length }}</span>
        <button :disabled="number === cards.length - 1" @click="read(cards[number + 1].id)">
          Next <ChevronRight :size="17" />
        </button>
      </div>
    </template>
    <p v-else-if="!cards.length" class="blank">New discoveries leave cards in your logbook.</p>
    <div v-else class="book-gallery">
      <section
        v-for="{ port, total, items } in groups.filter((group) => group.items.length)"
        :key="port.name"
        :data-chapter="port.name"
      >
        <h3>
          {{ port.name }} <span>{{ items.length }} / {{ total }}</span>
        </h3>
        <div class="leaves">
          <button
            v-for="{ stage, index, ordinal, id } in items"
            :key="stage.name"
            :data-card="id"
            :aria-label="stage.name"
            class="thumbnail"
            @click="read(id)"
          >
            <span class="thumbnail-number">{{ String(ordinal).padStart(2, '0') }}</span>
            <span class="thumbnail-title">{{ stage.name }}</span>
            <LogbookPlate
              :plate="logbookCards[stage.name]?.plate"
              :port="port.name"
              :index="index"
              compact
            />
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
<style scoped>
.toolbar,
.turn,
h3,
.running {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: space-between;
}
.toolbar {
  margin-bottom: 14px;
}
.toolbar h2 {
  flex: 1;
}
.book:has(.book-gallery) .toolbar {
  position: sticky;
  top: -14px;
  z-index: 2;
  margin: -14px -18px 8px;
  padding: 14px 18px 4px;
  background: #102f40;
}
.toolbar button {
  padding-inline: 6px;
  color: #c5e1df;
}
.count,
.turn span,
h3 span {
  font: 600 13px/1.2 system-ui;
  color: #b1d5d5;
}
.page {
  position: relative;
  background: linear-gradient(115deg, #f3dab0, #fff0cf 22%, #fff5df 57%, #f6dfb9);
  color: #112f40;
  padding: clamp(16px, 4vw, 30px);
  border-radius: 4px;
  box-shadow:
    inset 0 0 0 2px #f1d599,
    inset 0 0 0 6px #fff3d4,
    inset 0 0 0 7px #c28959;
}
.running {
  font: 700 12px/1.25 system-ui;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: #6b4828;
}
.page h3 {
  font:
    500 clamp(26px, 5vw, 36px)/1.2 Georgia,
    serif;
  margin: 7px 0 14px;
}
.page p {
  color: #143445;
  font:
    500 18px/1.5 Georgia,
    serif;
  margin: 12px 0 0;
}
.page .note {
  font: 500 14px/1.5 system-ui;
  color: #455f62;
  border-top: 1px solid #cbad78;
  padding-top: 10px;
}
.printer-mark {
  display: block;
  margin: 4px -4px -8px auto;
  min-width: 30px;
  min-height: 30px;
  padding: 0;
  color: #987346;
  background: transparent;
  box-shadow: none;
  font:
    19px/1 Georgia,
    serif;
}
.printer-mark:hover,
.printer-mark:focus-visible {
  color: #5b3923;
}
.card-share {
  min-height: 32px;
  display: flex;
  margin: 5px auto 0;
  color: #b5d7d4;
  font-size: 12px;
}
.turn {
  margin-top: 8px;
}
.turn button {
  padding-inline: 4px;
}
.reward-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
.blank {
  padding-block: 26px;
}
section h3 {
  font:
    600 18px/1.35 Georgia,
    serif;
  color: #ffda92;
  margin: 16px 0 6px;
}
.leaves {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.thumbnail {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: stretch;
  gap: 3px;
  min-width: 0;
  min-height: 137px;
  text-align: left;
  padding: 11px 12px 8px;
  background: linear-gradient(115deg, #f3dab0, #fff0cf 24%, #fff5df 58%, #f6dfb9);
  color: #112f40;
  border-radius: 4px;
  box-shadow:
    inset 0 0 0 2px #e6c78b,
    inset 0 0 0 4px #fff3d4,
    inset 0 0 0 5px #c28959,
    0 3px 0 #071820;
  transition:
    transform 150ms ease,
    box-shadow 150ms ease;
}
.thumbnail:not(:disabled):hover {
  color: #112f40;
  transform: translateY(-2px);
  box-shadow:
    inset 0 0 0 2px #e6c78b,
    inset 0 0 0 4px #fff3d4,
    inset 0 0 0 5px #a77545,
    0 5px 0 #071820;
}
.thumbnail-number {
  font: 700 10px/1.25 system-ui;
  letter-spacing: 0.12em;
  color: #835130;
}
.thumbnail-title {
  display: block;
  font:
    600 17px/1.18 Georgia,
    serif;
  color: #112f40;
  min-height: 2.36em;
  text-wrap: balance;
}
@media (max-width: 850px) {
  .leaves {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 650px) {
  .leaves {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 480px) {
  .book:has(.book-gallery) .toolbar {
    top: -10px;
    margin: -10px -11px 8px;
    padding: 10px 11px 4px;
  }
}
@media (max-width: 500px) {
  .toolbar h2 {
    font-size: 26px;
  }
  .reward-actions .primary {
    width: 100%;
  }
  .toolbar {
    gap: 4px;
  }
  .toolbar button {
    font-size: 12px;
    gap: 3px;
  }
  .count {
    font-size: 12px;
  }
  .leaves {
    gap: 8px;
  }
  .thumbnail {
    min-height: 124px;
    padding: 9px 8px 6px;
  }
  .thumbnail-title {
    font-size: 14px;
  }
  .page p {
    font-size: 17px;
  }
}
</style>
