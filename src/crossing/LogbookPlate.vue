<script setup lang="ts">
import { regionalCode, flagImage, isFlag } from './flagArt'

function pieces(text: string) {
  return text.split(/(\p{Regional_Indicator}{1,2})/u).filter(Boolean)
}

defineProps<{
  plate?: [string, string, string]
  port: string
  index: number
  compact?: boolean
  thumbnail?: boolean
  printing?: boolean
}>()
</script>

<template>
  <span
    class="plate"
    :class="[port, { compact, thumbnail, printing }]"
    :aria-hidden="compact || thumbnail || undefined"
  >
    <svg
      v-if="!thumbnail"
      class="plate-lines"
      viewBox="0 0 360 112"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <g stroke="currentColor">
        <path d="M0 88Q34 75 60 88T120 88T180 88T240 88T300 88T360 88" opacity=".5" />
        <path d="M0 95Q30 84 60 95T120 95T180 95T240 95T300 95T360 95" opacity=".35" />
        <path d="M0 102Q30 91 60 102T120 102T180 102T240 102T300 102T360 102" opacity=".25" />
        <path d="M5 8H132M228 8H355" opacity=".38" />
      </g>
    </svg>
    <svg v-if="!thumbnail" class="plate-compass" viewBox="0 0 44 44" fill="none" aria-hidden="true">
      <circle cx="22" cy="22" r="20" stroke="currentColor" opacity=".22" />
      <path d="M22 6L26 18L38 22L26 26L22 38L18 26L6 22L18 18Z" fill="currentColor" opacity=".35" />
    </svg>
    <span v-if="plate" class="engraving">
      <template v-for="(text, position) in plate" :key="position">
        <span v-if="position === 1" class="operator" :class="{ symbol: /^[→⇄]$/u.test(text) }">{{
          text
        }}</span>
        <bdi v-else-if="port === 'Signs' && index < 4" class="operand cells" dir="ltr">
          <bdi v-for="(glyph, i) in text" :key="i">{{ glyph }}</bdi>
        </bdi>
        <bdi v-else class="operand">
          <template v-for="(piece, i) in pieces(text)" :key="i">
            <img
              v-if="isFlag(piece) && flagImage(piece)"
              :src="flagImage(piece)"
              :alt="regionalCode(piece)"
              class="flag-art"
            />
            <span v-else-if="isFlag(piece)" class="regional-code">{{ regionalCode(piece) }}</span>
            <template v-else>{{ piece }}</template>
          </template>
        </bdi>
      </template>
    </span>
  </span>
</template>

<style scoped>
.plate {
  position: relative;
  display: grid;
  align-items: center;
  min-width: 0;
  min-height: 104px;
  margin: 0;
  color: #3c7376;
  container-type: inline-size;
}
.plate-lines {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
  opacity: 0.55;
}
.plate-compass {
  position: absolute;
  top: 2px;
  left: 50%;
  transform: translateX(-50%);
  width: 34px;
  height: 34px;
  opacity: 0.55;
}
.engraving {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, max-content) minmax(0, 1fr);
  align-items: center;
  gap: clamp(4px, 1.8cqi, 12px);
  padding: 12px 0;
}
.operand {
  display: block;
  min-width: 0;
  padding: 9px 3px;
  text-align: center;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: #123543;
  font:
    600 clamp(13px, 5.3cqi, 26px)/1.45 Georgia,
    'Segoe UI Emoji',
    'Noto Color Emoji',
    serif;
  background: #fff1d5;
  border: 1px solid #b7a071;
  border-radius: 5px;
  box-shadow: 0 2px #be996544;
}
.operator {
  max-width: 9em;
  padding: 4px 2px;
  background: transparent;
  color: #80522b;
  font: 700 clamp(9px, 2.65cqi, 13px)/1.25 system-ui;
  text-align: center;
  text-wrap: balance;
}
.operator.symbol {
  font-size: clamp(15px, 4.8cqi, 24px);
  line-height: 1;
}
.Lights .operand,
.Print .operand {
  border-color: #aa8553;
}
.Bunting .operand,
.Narrows .operand,
.Radio .operand {
  background: #dce9de;
  border-color: #88a69a;
}
.Fleet .operand,
.Registry .operand {
  border-bottom: 3px solid #a34a34;
  background: #ffe5b6;
}
.Signs .operand {
  border-block: 2px solid #997156;
}
.cells {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 1px;
}
.flag-art {
  width: 1.25em;
  height: auto;
  margin-inline: 0.12em;
  vertical-align: -0.08em;
}
.regional-code {
  font: inherit;
  color: inherit;
}
.cells bdi {
  border: none;
  padding: 0;
}
.compact {
  min-height: 64px;
  flex: 1;
}
.compact .plate-compass {
  width: 20px;
  height: 20px;
}
.compact .engraving {
  gap: 3px;
  padding: 6px 0;
}
.compact .operand {
  font-size: clamp(10px, 8cqi, 17px);
  padding: 4px 1px;
}
.compact .operator {
  font-size: clamp(8px, 5cqi, 10px);
  max-width: 5.5em;
}
.compact .operator.symbol {
  font-size: 14px;
}
/* Collection tiles show the knowledge itself, without the decorative scene.
   Longer operation labels sit above the two examples on narrow cards. */
.thumbnail {
  width: 100%;
  min-height: 72px;
  background: #e9dcbd;
  border: 1px solid #c6b38c;
  border-radius: 3px;
  padding: 4px;
}
.thumbnail .engraving {
  gap: 3px;
  padding: 0;
}
.thumbnail .operand {
  font-size: clamp(12px, 9cqi, 19px);
  line-height: 1.3;
  padding: 5px 2px;
  align-self: stretch;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-content: center;
  align-items: center;
  box-shadow: none;
}
.thumbnail .operator {
  font-size: clamp(10px, 6cqi, 12px);
  padding: 1px;
  max-width: none;
}
.thumbnail .operator.symbol {
  font-size: clamp(15px, 10cqi, 21px);
}
.thumbnail .engraving:has(.operator:not(.symbol)) {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: auto 1fr;
}
.thumbnail .operator:not(.symbol) {
  grid-row: 1;
  grid-column: 1 / -1;
}
.thumbnail .engraving:has(.operator:not(.symbol)) .operand:first-child {
  grid-row: 2;
  grid-column: 1;
}
.thumbnail .engraving:has(.operator:not(.symbol)) .operand:last-child {
  grid-row: 2;
  grid-column: 2;
}
.printing {
  width: 470px;
  height: 86px;
  min-height: 86px;
}
.printing .plate-compass {
  width: 29px;
  height: 29px;
}
.printing .engraving {
  padding: 8px 0;
  gap: 10px;
}
.printing .operand {
  font-size: 24px;
  line-height: 1.3;
}
.printing .operator {
  font-size: 13px;
}
.printing .operator.symbol {
  font-size: 24px;
}
</style>
