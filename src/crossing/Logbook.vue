<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowLeft, ChevronLeft, ChevronRight, BookOpen, X } from '@lucide/vue'
import type { Port } from './voyage'

const props = defineProps<{ ports: Port[]; initial: number; continueLabel?: string }>()
const emit = defineEmits<{ close: []; proceed: [] }>()
const current = ref(props.initial)
const cards = computed(() =>
  props.ports.flatMap((port) =>
    port.stops.slice(0, port.completed).map((stage, index) => ({
      stage,
      port,
      index,
      id: port.start + index,
    })),
  ),
)
const card = computed(() => cards.value.find((item) => item.id === current.value))
const total = computed(() => props.ports.reduce((sum, port) => sum + port.stops.length, 0))
const number = computed(() => cards.value.findIndex((item) => item.id === current.value))
const book = ref<HTMLElement>()
const focus = ref<HTMLButtonElement>()
function read(id: number) {
  current.value = id
  nextTick(() => {
    book.value?.closest('dialog')?.scrollTo(0, 0)
    focus.value?.focus({ preventScroll: true })
  })
}
function closeCard() {
  const id = current.value
  current.value = -1
  nextTick(() => book.value?.querySelector<HTMLButtonElement>('[data-card="' + id + '"]')?.focus())
}

type Example = [string, string, string]
const plates: Record<string, Example[]> = {
  Lights: [
    ['E + ◌́', '→', 'É'],
    ['◌̀', '← →', '◌́'],
    ['É', '⇄', 'E + ◌́'],
    ['A + ◌̂', '→', 'Â'],
    ['Â + ◌̣', '→', 'Ậ'],
    ['◌̂', '→', 'Ê  Ô'],
    ['O + ◌̣', '⇄', 'Ọ'],
    ['Ậ', '→', 'A  ◌̣  ◌̂'],
  ],
  Radio: [
    ['🐟 · ·', 'UTF-16', 'A ·'],
    ['🐟 ·', 'UTF-32', 'A ·'],
    ['灯 ···', 'UTF-8', 'A ·'],
    ['Å ··', 'UTF-8 / 16', 'Å ·'],
    ['灯 ·', 'UTF-32', '🐟 ·'],
    ['É ·', 'UTF-16', 'E ◌́ ··'],
    ['E + ◌́', '⇄', 'É'],
  ],
  Bunting: [
    ['🧑 ⛓ 🔧', '→', '🧑‍🔧'],
    ['👩🏽 ⛓ 🍳', '→', '👩🏽‍🍳'],
    ['C  A', '→', 'CA'],
    ['CA  US  MX', '→', 'AU  SM  X'],
    ['👩 ⛓ 🍳', '↔', '👩  🍳'],
    ['🧑 ··', 'UTF-16', '🔧 ··'],
  ],
  Signs: [
    ['<', 'RTL', '>'],
    ['12', 'RTL', '12'],
    ['דנה12', 'RTL', '12הנד'],
    ['< 12 >', 'RTL', '< 12 >'],
    ['RED ↵ CUP', '→', 'RED⛓CUP'],
    ['A ↵ SEAT FOR', '→', 'A SEAT FOR'],
  ],
  Print: [
    ['Ⅳ', '→', 'IV'],
    ['ß', '→', 'SS'],
    ['ΟΣ', '→', 'ος'],
    ['I  İ', '→', 'ı  i'],
    ['m', '→', 'rn'],
    ['σ  ς', '→', 'σ  σ'],
  ],
  Fleet: [
    ['A = Å', 'EN / SV', 'Z < Å'],
    ['A = Å = Ä', 'EN / SV', 'A < Å < Ä'],
    ['Å  Ä  Ö', 'SV / DE', 'A = Ä'],
    ['I = ı', 'TR', 'İ = i'],
    ['10 < 2', '→', '2 = 02'],
    ['Å2 = A02', 'EN', 'A10 < Z3'],
    ['⑩', '→', '10'],
    ['A02 = Å2', 'EN / SV', 'A02 < Å2'],
  ],
  Narrows: [
    ['AU  S', '→', 'US'],
    ['👨 ⛓ 🔧', '→', '👨‍🔧'],
    ['E + ◌́', '→', 'É'],
  ],
  Registry: [
    ['⑩', '→', '10'],
    ['I', '→', 'i'],
    ['⑩ I', '→', '10 i'],
  ],
}
const notes: Record<string, string[]> = {
  Lights: [
    'The acute is U+0301. The dotted circle shows where a letter would sit.',
    'U+0300 leans left. U+0301 leans right.',
    'U+00C9 and the pair U+0045 U+0301 are canonically equivalent.',
    'A circumflex is U+0302. The single character Â is U+00C2.',
    'The dot has combining class 220. The circumflex has class 230. The smaller class sorts first.',
    'Ê and Ô share U+0302 when you split them.',
    'The dot below is U+0323. Ọ is U+1ECC.',
    'Unicode calls this order NFD. Its composed counterpart is NFC.',
  ],
  Radio: [
    'The fish is U+1F41F. UTF-16 stores it as the pair D83D DC1F.',
    'Each UTF-32 slot holds four bytes. Even A needs all four.',
    '灯 is U+706F. The letter A uses a single byte in UTF-8.',
    'The Å on the wire is U+00C5. A separate ring would take two more UTF-8 bytes after A.',
    'In UTF-8 the fish takes four bytes and the lamp takes three.',
    'In UTF-8 the same two spellings take two and three bytes.',
    'The receiver changes the spelling only after the gate measures the packet.',
  ],
  Bunting: [
    'The chain stands for U+200D, the zero-width joiner. It has no picture of its own.',
    'The tone U+1F3FD follows the person. The joiner U+200D comes next.',
    'The regional C and A have their own code points, U+1F1E8 and U+1F1E6.',
    'Each new view starts pairing from its own first visible letter.',
    'U+200B opens a break. U+200D can keep its neighbours together.',
    'The joiner occupies just one UTF-16 unit. The person and wrench take two each.',
  ],
  Signs: [
    'The two angle signs form a mirror pair. The source remains U+003C.',
    'A right-to-left panel can move the seat number without turning 12 into 21.',
    'The panel reads from the right. The two digits travel as a unit.',
    'A panel isolates the direction of its contents from the next panel.',
    'U+00A0 keeps the words together. The chain marks this invisible space.',
    'A space at the end of a full line can become a break. A protected space keeps the whole group moving.',
  ],
  Print: [
    'The numeral Ⅳ is U+2163. Its compatibility spelling needs two code points.',
    'A single U+00DF can print as two copies of U+0053.',
    'The final form ς is U+03C2. The ordinary σ is U+03C3.',
    'English lowercasing of İ produces i followed by U+0307, a separate dot above.',
    'The zero-width space is U+200B. A skeleton can also turn Cyrillic А into Latin A.',
    'Folding serves comparison. Ordinary lowercase keeps the final form of sigma.',
  ],
  Fleet: [
    'The English pier ignores the ring at its first level of comparison.',
    'A tie leaves the earlier arrival in front.',
    'In Swedish the three letters follow Z in that order.',
    'The Turkish alphabet has separate places for dotless and dotted I.',
    'The leading zero changes the spelling but leaves the number unchanged.',
    'Once the leading letters tie, the numeric pier compares 2 with 10.',
    'U+2469 is a single circled number. The plain spelling uses two decimal digits.',
    'Swedish distinguishes the ring before the numeric suffix can break a tie.',
  ],
  Narrows: [
    'At a grapheme gate two regional letters can fill one slot together.',
    'The joiner U+200D attaches to the preceding picture. The wrench can then join it.',
    'An accent and a letter form one grapheme even when they occupy two code points.',
  ],
  Registry: [
    'The circled ten is U+2469. The compatibility press unpacks it into 1 and 0.',
    'English lowercasing produces U+0069. Turkish lowercasing of I produces U+0131.',
    'Each pier compares the new name using its own order. A tie keeps the earlier arrival in front.',
  ],
}
const plate = computed(() => card.value && plates[card.value.port.name][card.value.index])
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
          {{ card.port.name }} <span>{{ String(card.index + 1).padStart(2, '0') }}</span>
        </div>
        <h3>{{ card.stage.name }}</h3>
        <figure>
          <svg viewBox="0 0 360 112" fill="none" aria-hidden="true" preserveAspectRatio="none">
            <g stroke="currentColor">
              <path d="M0 88Q34 75 60 88T120 88T180 88T240 88T300 88T360 88" opacity=".5" />
              <path d="M0 95Q30 84 60 95T120 95T180 95T240 95T300 95T360 95" opacity=".35" />
              <path d="M0 102Q30 91 60 102T120 102T180 102T240 102T300 102T360 102" opacity=".25" />
              <path
                d="M180 11L184 21L196 25L184 28L180 39L176 28L164 25L176 21Z"
                fill="currentColor"
                opacity=".35"
              />
              <circle cx="180" cy="25" r="20" opacity=".22" />
              <path d="M5 8H132M228 8H355" opacity=".38" />
            </g>
          </svg>
          <div v-if="plate" class="engraving">
            <template v-for="(text, position) in plate" :key="position">
              <span v-if="position === 1">{{ text }}</span>
              <bdi
                v-else-if="card.port.name === 'Signs' && card.index === 2"
                class="cells"
                dir="ltr"
              >
                <bdi v-for="(glyph, i) in text" :key="i">{{ glyph }}</bdi>
              </bdi>
              <bdi v-else>{{ text }}</bdi>
            </template>
          </div>
        </figure>
        <p>{{ card.stage.fact }}</p>
        <p class="note">{{ notes[card.port.name][card.index] }}</p>
      </article>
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
    <p v-else-if="!cards.length" class="blank">Every solved stop leaves a card in your logbook.</p>
    <template v-else>
      <section v-for="port in ports.filter((p) => p.completed)" :key="port.name">
        <h3>
          {{ port.name }} <span>{{ port.completed }} / {{ port.stops.length }}</span>
        </h3>
        <div class="leaves">
          <button
            v-for="(stage, i) in port.stops.slice(0, port.completed)"
            :key="stage.name"
            :data-card="port.start + i"
            @click="read(port.start + i)"
          >
            <BookOpen :size="15" /><span>{{ stage.name }}</span
            ><ChevronRight :size="15" />
          </button>
        </div>
      </section>
    </template>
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
figure {
  position: relative;
  margin: 0;
  color: #3c7376;
  min-height: 130px;
  display: grid;
  align-items: center;
}
figure svg {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
}
.engraving {
  position: relative;
  display: grid;
  grid-template-columns: 1fr max-content 1fr;
  align-items: center;
  gap: 6px;
  padding: 8px 0 14px;
}
.engraving bdi {
  font:
    700 clamp(19px, 4vw, 28px)/1.3 Georgia,
    serif;
  text-align: center;
  white-space: pre-wrap;
  color: #123543;
}
.engraving span {
  font: 700 13px/1.2 system-ui;
  color: #835130;
}
.engraving span,
.engraving bdi {
  background: #fff0d3;
  padding-block: 6px;
}
.Lights bdi,
.Print bdi {
  border: 1px solid #aa8553;
  box-shadow: 0 3px #be9965;
  border-radius: 4px;
}
.Bunting bdi,
.Narrows bdi {
  background: #d6e5d4;
  padding: 8px 3px 20px;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%);
}
.Fleet bdi,
.Registry bdi {
  border-bottom: 5px solid #a34a34;
  border-radius: 0 12px 10px 0;
  background: #ffe5b6;
}
.Radio bdi {
  background: #d4e4d7;
  border: 1px solid #80aba0;
}
.Signs bdi {
  border-block: 2px solid #997156;
}
.cells {
  display: flex;
  justify-content: center;
  gap: 1px;
}
.cells bdi {
  border: none;
  padding: 0;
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
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}
.leaves button {
  justify-content: flex-start;
  background: #173c4b;
  padding-inline: 10px;
  text-align: left;
  color: #e3efea;
}
.leaves button svg {
  flex-shrink: 0;
  color: #78c7b9;
}
.leaves button svg:last-child {
  margin-left: auto;
}
.leaves button:hover {
  color: #ffda92;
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
    grid-template-columns: 1fr;
  }
  .page p {
    font-size: 17px;
  }
  .engraving bdi {
    font-size: 19px;
  }
  .engraving span {
    font-size: 11px;
  }
}
</style>
