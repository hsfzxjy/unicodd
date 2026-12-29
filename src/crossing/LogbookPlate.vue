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
}>()
</script>

<template>
  <span class="plate" :class="[port, { compact }]" :aria-hidden="compact || undefined">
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
    <span v-if="plate" class="engraving">
      <template v-for="(text, position) in plate" :key="position">
        <span v-if="position === 1">{{ text }}</span>
        <bdi v-else-if="port === 'Signs' && index < 4" class="cells" dir="ltr">
          <bdi v-for="(glyph, i) in text" :key="i">{{ glyph }}</bdi>
        </bdi>
        <bdi v-else>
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
  margin: 0;
  color: #3c7376;
  min-height: 130px;
  display: grid;
  align-items: center;
}
.plate svg {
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
  flex-wrap: wrap;
  justify-content: center;
  gap: 1px;
}
.flag-art {
  width: 1.3em;
  height: auto;
  margin-inline: 1px;
  vertical-align: -0.1em;
}
.engraving .regional-code {
  font: inherit;
  color: inherit;
  background: none;
  padding: 0;
}
.cells bdi {
  border: none;
  padding: 0;
}

.compact {
  min-height: 72px;
  flex: 1;
}
.compact .engraving {
  grid-template-columns: minmax(0, 1fr) max-content minmax(0, 1fr);
  gap: 3px;
  padding: 8px 0 9px;
}
.compact .engraving bdi {
  font-size: clamp(12px, 2.1vw, 17px);
  padding-block: 4px;
  overflow-wrap: anywhere;
}
.compact .engraving span {
  font-size: 10px;
  padding-block: 4px;
}
.compact.Bunting bdi,
.compact.Narrows bdi {
  padding: 4px 2px 12px;
}
.compact.Fleet bdi,
.compact.Registry bdi {
  border-bottom-width: 3px;
}
.compact .cells bdi {
  padding: 0;
}
@media (max-width: 500px) {
  .engraving bdi {
    font-size: 19px;
  }
  .engraving span {
    font-size: 11px;
  }
  .compact .engraving bdi {
    font-size: 12px;
  }
  .compact .engraving span {
    font-size: 9px;
  }
}
</style>
