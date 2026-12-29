<script setup lang="ts">
import { computed, ref } from 'vue'
import { BookOpen, Image as ImageIcon, Redo2, Undo2, RotateCcw, X } from '@lucide/vue'
import { stages, chapters } from './stages'
import { boardKind, initial, solved, type Board as Position, type Normalize } from './rules'
import { minimums } from './postcards'
import { sound } from './foley'
import Board from './Board.vue'
import Cable from './Cable.vue'
import Bunting from './Bunting.vue'
import Mirror from './Mirror.vue'
import Print from './Print.vue'
import Fleet from './Fleet.vue'
import RuleGuide from './RuleGuide.vue'

const props = defineProps<{ index: number; norm: Normalize }>()
const emit = defineEmits<{ close: []; solved: [moves: number]; postcard: [] }>()
const stage = stages[props.index]
const chapter = chapters.find((c) => c.stops.includes(stage))!
const views = {
  lights: Board,
  cable: Cable,
  bunting: Bunting,
  mirror: Mirror,
  print: Print,
  fleet: Fleet,
}
const frames = ref<Position[]>([initial(stage)])
const cursor = ref(0)
const revision = ref(0)
const rule = ref(false)
const board = computed(() => frames.value[cursor.value])
const lit = computed(() => solved(stage, board.value, props.norm))
const expert = Object.hasOwn(minimums, stage.name)
function sail(_from: number, _to: number, next: Position) {
  frames.value.splice(cursor.value + 1, Infinity, next)
  cursor.value++
  sound(lit.value ? 'lit' : 'drop')
  if (lit.value) emit('solved', cursor.value)
}
function rewind(to: number) {
  cursor.value = to
  revision.value++
}
</script>
<template>
  <div class="shared-stop">
    <div class="shared-heading">
      <div>
        <span>SHARED CHALLENGE · {{ chapter.expertOf ?? chapter.name }}</span>
        <h2 id="shared-heading">{{ stage.name }}</h2>
      </div>
      <button aria-label="Close shared challenge" @click="emit('close')"><X :size="21" /></button>
    </div>
    <div class="shared-dialogue">{{ lit ? stage.reply : stage.radio }}</div>
    <div class="level-controls" role="group" aria-label="Challenge controls">
      <button @click="rule = !rule"><BookOpen :size="17" /> Rules</button>
      <button :disabled="!cursor" @click="rewind(cursor - 1)"><Undo2 :size="17" /> Undo</button>
      <button :disabled="cursor === frames.length - 1" @click="rewind(cursor + 1)">
        <Redo2 :size="17" /> Redo
      </button>
      <button :disabled="!cursor" @click="rewind(0)"><RotateCcw :size="17" /> Restart</button>
    </div>
    <RuleGuide v-if="rule" :stage="stage" />
    <component
      :is="views[boardKind(stage)]"
      :key="revision"
      :stage="stage"
      :board="board"
      :norm="norm"
      :lit="lit"
      @sail="sail"
      @lift="sound('lift')"
    />
    <div v-if="lit" class="shared-result">
      <span>{{ cursor }} moves{{ expert ? ' · optimal ' + minimums[stage.name] : '' }}</span>
      <button v-if="expert" class="primary" @click="emit('postcard')">
        <ImageIcon :size="17" /> Postcard
      </button>
    </div>
    <p class="shared-note">This is a separate challenge. Your voyage progress is unchanged.</p>
  </div>
</template>
<style scoped>
.shared-stop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  min-height: min(540px, 75dvh);
  text-align: center;
}
.shared-heading {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
}
.shared-heading span {
  color: #ffda92;
  font: 700 11px/1.2 system-ui;
  letter-spacing: 0.06em;
}
.shared-heading h2 {
  font-size: clamp(23px, 5vw, 34px);
}
.shared-heading button {
  padding-inline: 4px;
}
.shared-dialogue {
  font-size: 14px;
  color: #c5e1df;
  max-width: 38em;
  margin: 5px auto;
}
.shared-result {
  display: flex;
  gap: 10px;
  align-items: center;
  color: #ffda92;
  font-weight: 650;
}
.shared-note {
  font-size: 11px;
  color: #a9c9cd;
  margin: 4px 0;
}
</style>
