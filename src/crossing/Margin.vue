<script setup lang="ts">
import { computed, ref } from 'vue'
import { X, Undo2, Redo2, RotateCcw } from '@lucide/vue'
import { initial, solved, type Board, type Normalize } from './rules'
import { margin } from './margin'
import Fleet from './Fleet.vue'
import { sound } from './foley'

const props = defineProps<{ norm: Normalize }>()
const emit = defineEmits<{ close: []; solved: [] }>()
const frames = ref<Board[]>([initial(margin)])
const cursor = ref(0)
const revision = ref(0)
const board = computed(() => frames.value[cursor.value])
const lit = computed(() => solved(margin, board.value, props.norm))
function sail(_from: number, _to: number, next: Board) {
  frames.value.splice(cursor.value + 1, Infinity, next)
  cursor.value++
  sound(lit.value ? 'lit' : 'drop')
  if (lit.value) emit('solved')
}
function rewind(index: number) {
  cursor.value = index
  revision.value++
}
</script>

<template>
  <div class="margin-board">
    <div class="margin-title">
      <h2 id="margin-heading">{{ margin.name }}</h2>
      <button aria-label="Close margin" @click="emit('close')"><X :size="21" /></button>
    </div>
    <p>{{ lit ? margin.reply : margin.radio }}</p>
    <div class="level-controls" role="group" aria-label="Margin controls">
      <button :disabled="!cursor" @click="rewind(cursor - 1)"><Undo2 :size="17" /> Undo</button>
      <button :disabled="cursor === frames.length - 1" @click="rewind(cursor + 1)">
        <Redo2 :size="17" /> Redo
      </button>
      <button :disabled="!cursor" @click="rewind(0)"><RotateCcw :size="17" /> Restart</button>
    </div>
    <Fleet
      :key="revision"
      :stage="margin"
      :board="board"
      :norm="norm"
      :lit="lit"
      @sail="sail"
      @lift="sound('lift')"
    />
    <button v-if="lit" class="primary" @click="emit('close')">Back to logbook</button>
  </div>
</template>

<style scoped>
.margin-board {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.margin-title {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.margin-title h2 {
  font-size: clamp(22px, 5vw, 32px);
}
.margin-board > p {
  margin: 2px 0;
  color: #c5e1df;
  font: 14px/1.35 system-ui;
  text-align: center;
}
</style>
