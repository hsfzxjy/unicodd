<script setup lang="ts">
import type { ScenarioEntry } from '../lib/content'

defineProps<{ levels: readonly ScenarioEntry[]; busy: boolean }>()
const emit = defineEmits<{ enter: [string] }>()
</script>

<template>
  <ul v-if="levels.length" class="level-updates" aria-label="Updated cases" role="list">
    <li v-for="{ id, label } in levels" :key="id">
      <button type="button" :disabled="busy" @click="emit('enter', id)">
        <bdi>{{ label }}</bdi>
        <span class="update-sign">Update</span>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.level-updates {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin: var(--space-1) 0 0;
  padding: 0;
  list-style: none;
}
.level-updates button {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-2);
  padding-inline: var(--space-2);
}
</style>
