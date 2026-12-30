<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { guideRay, harbourLight } from './light'
import beamTexture from './beam.png?inline'

const props = defineProps<{
  progress: number
  lit: boolean
  ending: boolean
  act: string
  intro: boolean
  ghost?: boolean
  veteran?: boolean
  printing?: boolean
}>()
const emit = defineEmits<{ discovered: [] }>()
const crossing = computed(() => Math.max(0, Math.min(1, props.progress)))
const light = computed(() => harbourLight(crossing.value, props.ending))
const boatPosition = computed(() => 15 + crossing.value * 55)
const lightingStyle = computed(() => ({
  '--boat-progress': crossing.value,
  '--twilight': light.value.twilight,
  '--dawn': light.value.dawn,
  '--stars': light.value.stars,
  '--cloud-light': light.value.clouds,
  '--moon-x': light.value.moonX + '%',
  '--moon-y': light.value.moonY + '%',
  '--moon-opacity': light.value.moonOpacity,
  '--sun-x': light.value.sunX + '%',
  '--sun-y': light.value.sunY + '%',
  '--sun-opacity': light.value.sunOpacity,
  '--ambient': light.value.ambient,
  '--vessel-light': light.value.vesselLight,
  '--lamp': light.value.lamplight,
  '--birds': light.value.birds,
  '--moon-reflection': light.value.moonReflection,
  '--sun-reflection': light.value.sunReflection,
  '--moon-reflection-x': (light.value.moonX - 42) * 12 + 'px',
  '--sun-reflection-x': (light.value.sunX - 42) * 12 + 'px',
}))
const home = computed(() => props.ending)

const panorama = ref<HTMLElement>()
const beamSource = ref<HTMLElement>()
const beamTarget = ref<HTMLElement>()
const beamStyle = ref<Record<string, string>>({})
const signal = ref<boolean | null>(null)
let tapCount = 0
let firstTap = 0
let signalTimer: ReturnType<typeof setTimeout> | undefined
function stopSignal() {
  if (signalTimer !== undefined) clearTimeout(signalTimer)
  signalTimer = undefined
  signal.value = null
  tapCount = 0
}
function tapTower() {
  if (signal.value !== null || props.ending) return
  const now = Date.now()
  if (now - firstTap > 3000) {
    firstTap = now
    tapCount = 0
  }
  if (++tapCount < 5) return
  emit('discovered')
  const frames: [boolean, number][] = []
  for (const [i, letter] of ['-.', '.', '.-..', '.-..'].entries()) {
    for (const [j, mark] of [...letter].entries()) {
      if (j) frames.push([false, 260])
      frames.push([true, mark === '.' ? 260 : 780])
    }
    if (i < 3) frames.push([false, 780])
  }
  let step = 0
  function advance() {
    const frame = frames[step++]
    if (!frame) return stopSignal()
    signal.value = frame[0]
    signalTimer = setTimeout(advance, frame[1])
  }
  signal.value = false
  signalTimer = setTimeout(advance, 520)
}
watch([() => props.ending, () => props.intro], stopSignal)
onBeforeUnmount(stopSignal)
let resizeObserver: ResizeObserver | undefined
function aimLight() {
  const source = beamSource.value
  const target = beamTarget.value
  if (!source || !target) return
  const ray = guideRay([source.offsetLeft, source.offsetTop], [target.offsetLeft, target.offsetTop])
  beamStyle.value = {
    '--beam-height': ray.height.toFixed(2) + 'px',
    '--beam-shear': ray.shear.toFixed(6) + 'rad',
  }
}
// Mobile browsers can discard rendering resources and resize the layout
// while suspended. The static image is re-decodable; remeasure only the
// geometry when the page becomes visible again, without remounting the scene.
let resumeFrame: number | undefined
function resumeLight() {
  if (document.visibilityState !== 'visible') return
  if (resumeFrame !== undefined) cancelAnimationFrame(resumeFrame)
  resumeFrame = requestAnimationFrame(() => {
    resumeFrame = undefined
    aimLight()
  })
}
onMounted(() => {
  aimLight()
  document.addEventListener('visibilitychange', resumeLight)
  window.addEventListener('pageshow', resumeLight)
  if (panorama.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(aimLight)
    resizeObserver.observe(panorama.value)
  }
})
watch([crossing, () => props.intro, () => props.ending], aimLight, { flush: 'post' })
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  document.removeEventListener('visibilitychange', resumeLight)
  window.removeEventListener('pageshow', resumeLight)
  if (resumeFrame !== undefined) cancelAnimationFrame(resumeFrame)
})

// Keep the print texture fixed as the ferry crosses the water.
function scatter(count: number, seed: number) {
  let state = seed
  function next() {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
  return Array.from({ length: count }, () => ({
    x: next(),
    y: next(),
    length: next(),
    opacity: next(),
  }))
}

const stars = scatter(104, 13)
const waves = scatter(230, 29)
const glints = scatter(92, 83)
const guideGlints = scatter(48, 19)
const ferryGlints = scatter(58, 47)
const towerGlints = scatter(31, 61)
const shoreGlints = scatter(82, 117)
const trawlerGlints = [scatter(22, 127), scatter(22, 139)]
const pines = scatter(66, 77)
const birds = [
  [0, 0, 1],
  [23, -10, 0.6],
  [36, -4, 0.78],
  [63, -19, 0.46],
  [78, -14, 0.36],
]
</script>

<template>
  <div
    class="coast"
    :class="[
      act,
      { lit, ending, intro, printing, signalling: signal !== null, 'signal-on': signal === true },
    ]"
    :style="lightingStyle"
    aria-hidden="true"
  >
    <div ref="panorama" class="panorama">
      <div class="sky"></div>
      <div class="twilight"></div>
      <div class="dawn"></div>
      <div class="haze"></div>
      <div class="stars">
        <i
          v-for="(star, i) in stars"
          :key="i"
          :style="{
            left: star.x * 100 + '%',
            top: star.y * 49.3 + '%',
            width: 0.7 + star.length * 2.3 + 'px',
            opacity: 0.35 + star.opacity * 0.62,
          }"
        ></i>
        <i
          v-for="([x, y], i) in [
            [28, 25],
            [59.6, 22],
            [11.8, 32],
          ]"
          :key="'sparkle-' + i"
          class="sparkle"
          :style="{ left: x + '%', top: y + '%' }"
        ></i>
      </div>
      <svg class="landscape" viewBox="0 0 1200 300" preserveAspectRatio="none">
        <defs>
          <linearGradient id="coast-sea" x2="0" y2="1">
            <stop stop-color="#51909c" />
            <stop offset=".18" stop-color="#226478" />
            <stop offset=".5" stop-color="#124356" />
            <stop offset="1" stop-color="#091f30" />
          </linearGradient>
        </defs>
        <g fill="#e1a79a" class="clouds">
          <path
            d="M0 104Q143 88 199 98L333 110 190 109 118 114 0 118zM557 127L637 117Q669 107 716 117L860 121 790 127 721 125 690 131zM649 97L811 90 971 93 1136 101 803 99z"
          />
          <path d="M55 140L328 137 420 146 245 144 168 150zM829 138L1086 123 1198 126 1165 139z" />
        </g>
      </svg>
      <div class="moon"></div>
      <div class="sun"></div>
      <svg class="landscape terrain" viewBox="0 0 1200 300" preserveAspectRatio="none">
        <defs>
          <path
            id="far-ridge"
            d="M0 139L93 131 107 144 137 143 164 153 197 155 243 166 293 169 339 181 385 185 405 195 460 199 487 207H0zM590 210L618 195 670 190 707 178 736 180 787 159 825 157 908 126 967 133 1023 105 1120 95 1200 78V210z"
          />
          <path
            id="near-ridge"
            d="M0 130L44 133 89 144 121 144 172 168 205 165 271 186 312 190 359 204 403 207H0zM744 205L799 190 849 186 916 162 986 161 1000 142 1067 122 1098 128 1152 93 1200 104V206z"
          />
          <linearGradient
            id="mountain-water-fade"
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="204"
            x2="0"
            y2="252"
          >
            <stop stop-color="white" stop-opacity=".6" />
            <stop offset=".43" stop-color="white" stop-opacity=".28" />
            <stop offset="1" stop-color="white" stop-opacity="0" />
          </linearGradient>
          <mask
            id="mountain-water-mask"
            maskUnits="userSpaceOnUse"
            x="0"
            y="204"
            width="1200"
            height="48"
          >
            <rect x="0" y="204" width="1200" height="48" fill="url(#mountain-water-fade)" />
          </mask>
          <filter id="shore-shadow-soften" x="-10%" y="-15%" width="120%" height="140%">
            <feGaussianBlur stdDeviation="2.5 1.8" />
          </filter>
          <linearGradient
            id="shore-bank"
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="207"
            x2="0"
            y2="258"
          >
            <stop stop-color="#0b253c" />
            <stop offset=".64" stop-color="#102a3d" />
            <stop offset="1" stop-color="#173848" />
          </linearGradient>
          <linearGradient id="right-shore-rock" x2="0" y2="1">
            <stop stop-color="#345267" stop-opacity=".64" />
            <stop offset="1" stop-color="#233c50" stop-opacity=".22" />
          </linearGradient>
        </defs>
        <g fill="#ffd7a3" class="horizon-light">
          <path
            d="M182 153L391 147 457 149 515 146 595 151 706 151 482 154 367 152zM614 162L791 157 848 164 727 161zM348 165L465 159 514 161 556 159 614 164 425 163z"
          />
        </g>
        <use href="#far-ridge" fill="#675e7f" />
        <use href="#near-ridge" fill="#41486e" />
        <path fill="url(#coast-sea)" d="M0 204H1200V300H0z" />
        <g class="mountain-reflection" mask="url(#mountain-water-mask)">
          <g transform="translate(0 263.16) scale(1 -.29)" opacity=".48">
            <use href="#far-ridge" fill="#4d4d66" />
            <use href="#near-ridge" fill="#283a53" />
          </g>
        </g>
        <path
          class="horizon-light"
          fill="#dfad98"
          d="M335 204h341l-57 2H363zM596 209h137l-52 2h-49zM458 219h88l-39 2z"
        />
        <g class="moon-reflection" fill="#b6dbf5">
          <g class="glints">
            <path
              v-for="(glint, i) in glints"
              :key="i"
              :transform="`translate(${504 + (glint.x - 0.5) * (92 + glint.y * 184)} ${205 + glint.y * 85})`"
              :d="`M0 0l${7 + glint.length * 49} 0 -${10 + glint.length * 42} ${1 + glint.opacity * 2}z`"
              :opacity="(1 - glint.y) * 0.78"
            />
          </g>
        </g>
        <g class="sun-reflection" fill="#f3bd81">
          <g class="glints">
            <path
              v-for="(glint, i) in glints"
              :key="i"
              :transform="`translate(${504 + (glint.x - 0.5) * (92 + glint.y * 184)} ${205 + glint.y * 85})`"
              :d="`M0 0l${7 + glint.length * 49} 0 -${10 + glint.length * 42} ${1 + glint.opacity * 2}z`"
              :opacity="(1 - glint.y) * 0.78"
            />
          </g>
        </g>
        <g class="shore-reflection">
          <path
            fill="none"
            stroke="#102c43"
            stroke-opacity=".42"
            stroke-width="12"
            stroke-linecap="round"
            stroke-linejoin="round"
            filter="url(#shore-shadow-soften)"
            d="M0 249L53 244Q77 241 83 236T108 228L149 234Q168 230 195 225L231 229Q244 228 254 222L309 219M1200 254L1159 252Q1143 246 1130 241L1075 245Q1060 241 1049 232L1004 233Q986 229 971 221L941 222 862 218"
          />
          <g class="reflection-ripples" fill="none" stroke="#7fa5aa" stroke-linecap="round">
            <path
              v-for="(glint, i) in shoreGlints"
              :key="i"
              :transform="`translate(${i < 41 ? glint.x * 265 : 949 + glint.x * 235} ${(i < 41 ? 248 - glint.x * 10 : 240 + glint.x * 13) + glint.y * 29})`"
              :d="`M0 0h${6 + glint.length * 23}`"
              :opacity="(1 - glint.y) ** 1.6 * (0.14 + glint.opacity * 0.26)"
              :stroke-width="0.65 + glint.length * 0.6"
            />
          </g>
        </g>
        <g fill="#172c49">
          <path
            d="M0 98L25 106 54 112 74 129 103 130 127 150 179 158 188 171 215 174 224 189 257 191 278 205 302 210 309 219 254 222 208 216 181 227 131 220 107 226 76 211 0 221zM1200 114L1155 132 1128 139 1108 156 1070 158 1024 174 997 174 961 191 934 193 908 201 885 212 862 218 941 222 988 218 1039 227 1073 215 1122 224 1155 213 1200 231z"
          />
        </g>
        <g fill="#0b253c">
          <path
            v-for="(tree, i) in pines"
            :key="i"
            :transform="`translate(${i < 34 ? tree.x * 203 : 1200 - tree.x * 129} ${i < 34 ? 124 + tree.x * 61 : 137 + tree.x * 35}) scale(${0.55 + tree.length * 0.95})`"
            d="M0-29L-5-15 -2-16 -8-8 -4-9 -10-1 -1-3 -1 9H1V-3L9-1 4-9 7-8 2-16 5-15z"
          />
          <path
            fill="url(#shore-bank)"
            d="M0 116L108 161 124 157 155 182 181 182 219 207 245 208 254 221Q242 228 231 229L195 225Q168 232 149 234L108 228Q93 228 83 236T53 244L0 249zM1200 123L1160 147 1123 172 1096 180 1078 203 1036 202 999 215 971 221Q986 229 1004 233L1049 232Q1060 241 1075 245L1130 241Q1143 246 1159 252L1200 254z"
          />
        </g>
        <g fill="#426276" opacity=".6">
          <path
            d="M5 212L29 205 43 211 38 215 15 217zM49 218L66 211 82 217 72 220zM153 225L174 217 191 219 183 225zM196 221L208 216 219 222 208 225z"
          />
        </g>
        <g fill="url(#right-shore-rock)">
          <path
            d="M1096 212L1117 198 1130 195 1126 205 1114 212zM1147 208L1161 202 1172 204 1164 209z"
          />
        </g>
      </svg>
      <svg v-if="home && veteran" class="morning-gulls" viewBox="0 0 104 35" aria-hidden="true">
        <path
          d="M3 12Q15 0 28 12Q40 2 53 14M58 22Q68 12 79 22Q88 13 99 25"
          fill="none"
          stroke="#634b58"
          stroke-width="2.5"
          stroke-linecap="round"
        />
      </svg>
      <svg v-if="!home" class="gulls" viewBox="0 -22 88 28">
        <path
          v-for="([x, y, s], i) in birds"
          :key="i"
          :transform="`translate(${x} ${y}) scale(${s})`"
          d="M0 0Q5-3 10 1Q15-5 22-4Q16-2 10 4Q6 1 0 0"
          fill="#15243f"
        />
      </svg>
      <svg class="village" viewBox="0 0 193 74">
        <path
          fill="#102b42"
          d="M0 48L19 49 34 31 51 35 65 21 86 31 102 28 113 37 159 35 178 53 193 55 171 66 66 64 18 58z"
        />
        <g
          v-for="(house, i) in [
            [12, 43, 1],
            [39, 32, 0.8],
            [61, 18, 1.3],
            [88, 33, 1],
            [113, 25, 0.75],
            [137, 39, 1.1],
            [162, 43, 0.62],
          ]"
          :key="i"
          :transform="`translate(${house[0]} ${house[1]}) scale(${house[2]})`"
        >
          <path fill="#bb726c" d="M0 0H19V18H0z" />
          <path fill="#e9b08a" d="M0 0L6-8 12 0V18H0z" />
          <path fill="#182846" d="M-2 1L5-9 18-9 23 0H12L6-7 0 1zM3 9H8V18H3z" />
          <path
            fill="#ffd383"
            class="windows"
            :style="{ animationDelay: -i * 1.8 + 's' }"
            d="M4 2h4v4H4zM14 4h3v6h-3z"
          />
        </g>
        <path
          fill="#0b2439"
          d="M0 58L39 49 79 45 97 52 151 55 193 55 173 64 153 62 136 67 116 64 95 69 0 69z"
        />
      </svg>
      <div
        class="guiding-light"
        :class="{ ready: !!beamStyle['--beam-height'] }"
        :style="beamStyle"
      >
        <i ref="beamSource" class="beam-marker source"></i>
        <i ref="beamTarget" class="beam-marker target"></i>
        <div class="light-ray">
          <img :src="beamTexture" class="beam" width="320" height="320" alt="" draggable="false" />
          <div class="beam-spot">
            <svg class="beam-ripples" viewBox="0 0 140 30" preserveAspectRatio="none" fill="none">
              <g stroke="#ffe1a1" stroke-linecap="round">
                <path
                  v-for="(glint, i) in guideGlints"
                  :key="i"
                  :transform="`translate(${8 + glint.x * 118} ${3 + glint.y * 24})`"
                  :d="`M0 0h${2 + glint.length * 13}`"
                  :opacity="0.18 + glint.opacity * 0.65"
                  :stroke-width="0.65 + glint.length * 0.5"
                />
              </g>
            </svg>
          </div>
        </div>
      </div>
      <svg class="tower" viewBox="0 0 170 178">
        <defs>
          <radialGradient id="coast-glow">
            <stop stop-color="#ffedac" stop-opacity=".94" />
            <stop offset=".35" stop-color="#ffb569" stop-opacity=".35" />
            <stop offset="1" stop-color="#ff9e59" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="tower-rock-face" x2="0" y2="1">
            <stop stop-color="#3a546a" stop-opacity=".78" />
            <stop offset=".54" stop-color="#2c465c" stop-opacity=".62" />
            <stop offset="1" stop-color="#122841" stop-opacity=".12" />
          </linearGradient>
          <radialGradient id="tower-water-glow">
            <stop stop-color="#f5c880" stop-opacity=".16" />
            <stop offset=".55" stop-color="#e7ad69" stop-opacity=".06" />
            <stop offset="1" stop-color="#e7ad69" stop-opacity="0" />
          </radialGradient>
        </defs>
        <g class="tower-reflection">
          <ellipse cx="85" cy="172" rx="64" ry="8" fill="url(#tower-water-glow)" />
          <g class="reflection-ripples" fill="none" stroke="#efc88e" stroke-linecap="round">
            <path
              v-for="(glint, i) in towerGlints"
              :key="i"
              :transform="`translate(${85 + (glint.x - 0.5) * (86 + glint.y * 28)} ${166 + glint.y * 11})`"
              :d="`M0 0h${3 + glint.length * 10}`"
              :opacity="(1 - glint.y) * (0.16 + glint.opacity * 0.45)"
              :stroke-width="0.5 + glint.length * 0.55"
            />
          </g>
        </g>
        <path
          fill="#122841"
          d="M0 156L19 142 29 144 41 130 53 131 64 119 100 118 116 130 131 129 153 149 170 157 147 162 118 160 110 166 84 163 66 168 31 163z"
        />
        <path
          fill="url(#tower-rock-face)"
          d="M10 154L21 142 29 144 33 139 30 147 23 151zM32 147L42 131 53 131 61 125 57 134 45 140zM58 148L72 128 81 126 77 134 69 141zM106 131L116 130 131 129 135 136 124 135z"
        />
        <path fill="#cda592" d="M49 130V117L57 111 71 116V130zM99 130V115L120 115V130z" />
        <path fill="#a84744" d="M45 118L55 108H74V117zM97 116L106 106 122 114V117z" />
        <path fill="#ffe59e" d="M54 120h5v6h-5zM111 119h5v6h-5z" />
        <path fill="#ffefc2" d="M69 51H101L110 128H60z" />
        <path
          fill="#e45d49"
          d="M69 52H101L103 69H67zM65 87H105L107 105H63zM61 122H109L110 129H60z"
        />
        <path fill="#302d48" opacity=".35" d="M91 52H101L110 129H96z" />
        <path
          fill="#242b40"
          d="M82 60h5v9h-5zM79 88h5v9h-5zM79 116q0-7 6-7t6 7v12H79zM63 47H107L104 54H66z"
        />
        <path
          fill="none"
          stroke="#1b3043"
          stroke-width="2"
          d="M62 47V39H108V47M68 40V48M76 40V48M94 40V48M102 40V48M68 28H102V47H68z"
        />
        <path class="lantern-pane" fill="#ffce78" d="M69 29H101V46H69z" />
        <circle class="glow" cx="85" cy="37" r="48" fill="url(#coast-glow)" />
        <path
          fill="#374253"
          d="M69 29h3v18h-3zM82 29h3v18h-3zM98 29h3v18h-3zM63 29L82 17V11H88V17L107 29z"
        />
        <path fill="#f47154" d="M65 27L82 17H88L99 27z" />
        <path fill="none" stroke="#ffd99d" stroke-width="1.5" d="M69 53L61 128M63 47H106" />
        <g fill="#0b2437">
          <path
            d="M135 130L141 108 137 108 143 98 140 98 147 78 152 98 149 98 156 109 152 109 160 130 149 127V145H145V127zM26 144L34 121 30 121 38 99 42 122 40 122 47 143 39 140V148H37V140z"
          />
        </g>
      </svg>
      <div v-if="crossing >= 4 / 40" class="trawlers" :style="{ left: boatPosition + '%' }">
        <svg viewBox="0 0 64 34">
          <path fill="#102b40" d="M5 22L17 23 22 17H34L37 22H47L58 18 52 27 42 29H11z" />
          <path
            stroke="#102b40"
            fill="none"
            stroke-width="1.5"
            d="M27 17V3L9 22M27 7L42 22M16 13H31M42 22V14"
          />
          <path fill="#ffca75" d="M23 18H27V21H23zM29 18H33V21H29z" />
          <g
            class="trawler-reflection reflection-ripples"
            fill="none"
            stroke="#c9c3a2"
            stroke-linecap="round"
          >
            <path
              v-for="(glint, i) in trawlerGlints[0]"
              :key="i"
              :transform="`translate(${9 + glint.x * 46} ${29.2 + glint.y * 4.2})`"
              :d="`M0 0h${1.5 + glint.length * 5}`"
              :opacity="(1 - glint.y) * (0.15 + glint.opacity * 0.5)"
              :stroke-width="0.35 + glint.length * 0.3"
            />
          </g>
          <circle cx="56" cy="18" r="2.1" fill="#fffde7" />
        </svg>
        <svg viewBox="0 0 64 34">
          <path fill="#102b40" d="M3 19L23 22 27 15H39L42 22 60 19 54 28 12 28z" />
          <path
            stroke="#102b40"
            fill="none"
            stroke-width="1.5"
            d="M36 15V4M36 7L18 22M9 19V8H20V21M6 9H22M43 22V14H54"
          />
          <path fill="#ffca75" d="M28 17H32V20H28zM34 17H38V20H34z" />
          <g
            class="trawler-reflection reflection-ripples"
            fill="none"
            stroke="#c9c3a2"
            stroke-linecap="round"
          >
            <path
              v-for="(glint, i) in trawlerGlints[1]"
              :key="i"
              :transform="`translate(${9 + glint.x * 46} ${29.2 + glint.y * 4.2})`"
              :d="`M0 0h${1.5 + glint.length * 5}`"
              :opacity="(1 - glint.y) * (0.15 + glint.opacity * 0.5)"
              :stroke-width="0.35 + glint.length * 0.3"
            />
          </g>
          <circle cx="58" cy="19" r="2.1" fill="#fffde7" />
        </svg>
      </div>
      <svg v-if="ghost" class="distant-sail" viewBox="0 0 90 65" aria-hidden="true">
        <path
          d="M44 6V48M42 10L17 42H42ZM48 14L70 42H48Z"
          fill="#d6ebe6"
          stroke="#9cbfca"
          stroke-width="1.2"
        />
        <path d="M10 48H78L68 57H25Z" fill="#91b3bd" />
        <path d="M16 61H72M30 64H82" stroke="#b7d9dd" stroke-linecap="round" opacity=".35" />
      </svg>
      <div class="ferry">
        <svg class="ferry-reflection" viewBox="0 0 238 120">
          <defs>
            <radialGradient id="ferry-water-glow">
              <stop stop-color="#f4ca86" stop-opacity=".19" />
              <stop offset=".6" stop-color="#e8af72" stop-opacity=".08" />
              <stop offset="1" stop-color="#e8af72" stop-opacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="119" cy="110" rx="111" ry="11" fill="url(#ferry-water-glow)" />
          <g class="reflection-ripples" fill="none" stroke="#efcb94" stroke-linecap="round">
            <path
              v-for="(glint, i) in ferryGlints"
              :key="i"
              :transform="`translate(${119 + (glint.x - 0.5) * (160 + glint.y * 32)} ${103 + glint.y * 16})`"
              :d="`M0 0h${5 + glint.length * (18 - glint.y * 9)}`"
              :opacity="(1 - glint.y) ** 1.3 * (0.16 + glint.opacity * 0.52)"
              :stroke-width="0.6 + glint.length * 0.65"
            />
          </g>
        </svg>
        <svg class="ferry-art" viewBox="0 0 238 120">
          <path fill="#172d40" d="M6 80H182L199 77 236 73 221 97Q183 103 88 100L19 99z" />
          <path fill="#ffdb9c" d="M16 79H175L194 75 234 73 231 79 195 82 18 83z" />
          <path fill="#b94337" d="M19 94H224L221 97Q183 103 88 100L24 100z" />
          <path fill="#f26647" d="M19 94H224L222 97H21z" />
          <text
            class="ferry-name"
            x="120"
            y="92"
            text-anchor="middle"
            textLength="82"
            lengthAdjust="spacingAndGlyphs"
            fill="#fff0cd"
          >
            UNICODD
          </text>
          <path
            fill="#fbe8bf"
            d="M41 57H183L196 79H41zM73 40H152L160 56H73zM141 31H175L187 52H141z"
          />
          <path fill="#fc6748" d="M33 53H189V58H33zM135 29H178L181 33H135zM49 35H70L68 53H53z" />
          <path
            fill="#1b3044"
            d="M48 32H71V37H48zM45 61H180L186 74H45zM78 40H134V51H78zM145 35H174L180 47H145z"
          />
          <g fill="#ffcc72">
            <path v-for="i in 11" :key="i" :d="`M${35 + i * 12} 63h8v9h-8z`" />
            <path
              d="M80 42h10v7H80zM93 42h10v7H93zM106 42h10v7H106zM119 42h12v7H119zM147 37h10v8h-10zM160 37h11l4 8h-15z"
            />
          </g>
          <path fill="#e04b3d" d="M108 5L132 9 108 15z" />
          <path
            fill="none"
            stroke="#f8dca0"
            stroke-width="1.6"
            d="M107 4V38M97 19H113M34 61H15L20 77M195 72H224L229 62H195M209 63V73M22 64V78M30 64V78M197 63V73M118 27L170 14 178 29M170 14V30"
          />
          <circle cx="206" cy="86" r="2" fill="#ffce78" />
          <circle cx="212" cy="86" r="2" fill="#ffce78" />
        </svg>
      </div>
    </div>
    <svg class="water" viewBox="0 0 1200 600" preserveAspectRatio="none">
      <g fill="#2c5d6e" class="ripples">
        <path
          v-for="(wave, i) in waves"
          :key="i"
          :transform="`translate(${wave.x * 1200} ${wave.y * 600})`"
          :d="`M0 0h${9 + wave.length * 80}l-9 1.5z`"
          :opacity="(0.38 - wave.y * 0.32) * wave.opacity"
        />
      </g>
      <path
        fill="#081725"
        d="M0 30L23 50 12 88 33 104 37 128 11 158 20 253 40 267 15 317 0 394zM1200 47L1181 92 1167 106 1192 158 1182 198 1168 241 1187 268 1200 372z"
      />
    </svg>
  </div>
  <div v-if="!ending && !printing" class="tower-hit-region">
    <button class="tower-target" aria-label="Lighthouse" @click="tapTower"></button>
  </div>
</template>

<style scoped>
.coast {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  background: rgb(calc(9 * var(--ambient)) calc(31 * var(--ambient)) calc(48 * var(--ambient)));
  transition: background-color 1.6s ease-in-out;
  --height: 32%;
}
.tower-hit-region {
  position: absolute;
  z-index: 0;
  top: 0;
  left: 0;
  width: 100%;
  height: var(--panorama-height);
  pointer-events: none;
  overflow: hidden;
}
.panorama,
.tower-hit-region {
  --tower-height: min(70%, max(48%, calc(100% - 85px)));
  --tower-base: 16%;
}
.tower-target {
  position: absolute;
  left: 83%;
  bottom: var(--tower-base);
  width: clamp(40px, 7vw, 85px);
  height: var(--tower-height);
  pointer-events: auto;
  transform: translateX(-50%);
  min-height: 0;
  padding: 0;
  background: transparent;
  border: 0;
  box-shadow: none;
  touch-action: manipulation;
}
.tower-target:hover {
  background: transparent;
}
.tower-target:focus-visible {
  outline: 1px dashed #e9d5a5;
  outline-offset: 2px;
}
.coast.signalling .guiding-light,
.coast.signalling .glow {
  opacity: 0.08;
  transition: opacity 100ms linear;
}
.coast.signalling.signal-on .guiding-light {
  opacity: calc(0.9 * var(--lamp));
}
.coast.signalling.signal-on .glow {
  opacity: 0.85;
}
.coast.signalling .lantern-pane {
  fill: #835e34;
}
.coast.signalling.signal-on .lantern-pane {
  fill: #fff2bc;
}
.distant-sail {
  position: absolute;
  width: clamp(27px, 6vw, 72px);
  left: 38%;
  bottom: 31%;
  opacity: 0.42;
  filter: blur(0.4px);
  animation: distant-sail 8.5s ease-in-out both;
}
@keyframes distant-sail {
  0% {
    opacity: 0;
    transform: translateX(-14px);
  }
  20%,
  70% {
    opacity: 0.42;
  }
  100% {
    opacity: 0;
    transform: translateX(23px);
  }
}
.morning-gulls {
  position: absolute;
  left: 57%;
  top: 34%;
  width: clamp(34px, 7vw, 105px);
  opacity: 0.75;
  animation: glide 32s ease-in-out infinite alternate;
}
.panorama {
  position: absolute;
  width: 100%;
  height: var(--height);
  /* The upper illustration and lower water meet on the flat sea colour.
     Fade both layers at the join so fractional rasterisation cannot leave
     a one-pixel bright seam, even at the cover's capped panorama height. */
  mask-image: linear-gradient(to bottom, #000 calc(100% - 16px), transparent calc(100% - 2px));
  --ferry-width: min(22vw, 220px, calc(var(--height) * 0.72));
  --ferry-start: 15%;
  --ferry-end: min(
    70%,
    calc(100% - var(--ferry-width) * 0.5 - var(--beam-gap) - var(--footprint-min) * 0.92 - 4px)
  );
  --ferry-left: calc(
    var(--ferry-start) + (var(--ferry-end) - var(--ferry-start)) * var(--boat-progress)
  );
  --ferry-bottom: 11%;
  /* The lamp is centred at (85,37) in the tower drawing. Leave open water ahead of the
     shared ferry's bow at its waterline, regardless of responsive size. */
  --lamp-y: calc(100% - var(--tower-base) - var(--tower-height) * 0.792);
  /* The illuminated patch contracts as the ferry approaches the lantern.
     Anchor its visible near edge, rather than its centre, ahead of the bow. */
  --footprint-max: clamp(76px, 18vw, 290px);
  --footprint-min: clamp(36px, 6vw, 76px);
  --footprint-width: calc(
    var(--footprint-max) + (var(--footprint-min) - var(--footprint-max)) * var(--boat-progress)
  );
  --beam-gap: clamp(9px, 1.2vw, 20px);
  --beam-lead: calc(var(--footprint-width) * 0.42 + var(--beam-gap));
  --beam-x: calc(var(--ferry-left) + var(--ferry-width) * 0.5 + var(--beam-lead));
  --beam-y: calc(100% - var(--ferry-bottom) - var(--ferry-width) * 0.085);
}
.sky,
.twilight,
.dawn,
.haze,
.landscape,
.water {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.sky {
  background: linear-gradient(#070f26 3%, #121f3e 30%, #253a57 53%, #53667c 68%, #65788b 73%);
}
.twilight {
  background: linear-gradient(#111c38 3%, #293459 30%, #685d85 49%, #cc8d9b 65%, #f8bb9b 72%);
  opacity: var(--twilight);
  transition: opacity 1.6s ease-in-out;
}
.dawn {
  background: linear-gradient(#1b3652 0%, #39778d 32%, #82c1c6 44%, #f8b989 63%, #ffe1a6 70%);
  opacity: var(--dawn);
  transition: opacity 1.6s ease-in-out;
}
.haze {
  background: linear-gradient(transparent 27%, #819ea6aa 57%, transparent 76%);
  opacity: 0;
  transition: opacity 1.5s;
}
.Radio .haze {
  opacity: 0.55;
}
.Fleet .haze {
  opacity: 0.12;
}
.stars {
  position: absolute;
  inset: 0;
  opacity: var(--stars);
  transition: opacity 1.6s ease-in-out;
}
.stars i {
  position: absolute;
  display: block;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #e2edff;
}
.stars .sparkle {
  width: 7px;
  border-radius: 0;
  clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);
}
@media (max-width: 500px) {
  .stars i:nth-child(3n):not(.sparkle) {
    display: none;
  }
}
.clouds {
  opacity: var(--cloud-light);
  transition: opacity 1.6s ease-in-out;
}
.terrain {
  filter: brightness(var(--ambient));
  transition: filter 1.6s ease-in-out;
}
.horizon-light {
  opacity: var(--sun-reflection);
  transition: opacity 1.6s ease-in-out;
}
.moon-reflection,
.sun-reflection {
  transition:
    opacity 1.6s ease-in-out,
    transform 1.6s ease-in-out;
}
.moon-reflection {
  opacity: var(--moon-reflection);
  transform: translateX(var(--moon-reflection-x));
}
.sun-reflection {
  opacity: var(--sun-reflection);
  transform: translateX(var(--sun-reflection-x));
}
.glints {
  animation: glimmer 5s ease-in-out infinite;
}
.clouds path:first-child {
  animation: drift 48s ease-in-out infinite alternate;
}
.clouds path:last-child {
  animation: drift 67s -19s ease-in-out infinite alternate-reverse;
}
@keyframes drift {
  from {
    transform: translateX(-8px);
  }
  to {
    transform: translateX(24px);
  }
}
.windows {
  animation: lamplight 8s ease-in-out infinite;
}
@keyframes lamplight {
  0%,
  85%,
  100% {
    opacity: 1;
  }
  60% {
    opacity: 0.73;
  }
}
.ripples {
  animation: ripples 11s ease-in-out infinite;
}
@keyframes ripples {
  50% {
    transform: translateX(-6px);
    opacity: 0.65;
  }
}
@keyframes glimmer {
  50% {
    opacity: 0.68;
    transform: translateX(4px);
  }
}
.moon,
.sun {
  position: absolute;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  transition:
    left 1.6s ease-in-out,
    top 1.6s ease-in-out,
    opacity 1.6s ease-in-out;
}
.moon {
  left: var(--moon-x);
  top: var(--moon-y);
  height: 22%;
  opacity: var(--moon-opacity);
  background:
    radial-gradient(circle at 32% 36%, #a6bacb55 0 13%, transparent 15%),
    radial-gradient(circle at 60% 68%, #afc4d855 0 10%, transparent 12%),
    radial-gradient(circle at 43% 23%, #b2c7d855 0 9%, transparent 11%),
    linear-gradient(135deg, #f3f5e7, #c5d9ed);
  box-shadow:
    0 0 21px #a2c6f577,
    0 0 60px #89b1e42c;
}
.sun {
  left: var(--sun-x);
  top: var(--sun-y);
  height: 31%;
  opacity: var(--sun-opacity);
  background: linear-gradient(#fff4c4 15%, #ffcf84);
  box-shadow:
    0 0 28px #ffae6680,
    0 0 75px #ffaf524d;
}
.gulls,
.tower,
.village,
.ferry {
  position: absolute;
  transform: translateX(-50%);
}
.gulls {
  height: 10%;
  left: 58%;
  top: 41%;
  opacity: var(--birds);
  transition: opacity 1.6s ease-in-out;
  animation: glide 32s ease-in-out infinite alternate;
}
@keyframes glide {
  0% {
    transform: translateX(-50%);
  }
  35% {
    transform: translate(-13%, -10%);
  }
  100% {
    transform: translate(80%, -27%);
  }
}

@keyframes kindle {
  from {
    opacity: 0;
  }
}
.tower {
  height: var(--tower-height);
  left: 83%;
  bottom: var(--tower-base);
}
.guiding-light {
  position: absolute;
  inset: 0;
  transform-origin: 83% var(--lamp-y);
  animation: guide-sway 6.8s ease-in-out infinite;
  opacity: calc(0.85 * var(--lamp));
  transition: opacity 1.6s ease-in-out;
  pointer-events: none;
}
.guiding-light:not(.ready) {
  visibility: hidden;
}
/* On the cover, aim first and reveal the beam along that fixed axis.
   Do not interpolate its angle from the unmeasured initial layout. */
.intro .guiding-light {
  animation: none;
}
.intro .light-ray,
.intro .beam-spot {
  transition: none;
}
.intro .guiding-light.ready .beam {
  /* Move a feathered alpha edge along the already-shaped cone. The oversized
     mask is fully clear at the start and fully opaque at the end. */
  mask-image: linear-gradient(
    to bottom,
    #000 44%,
    #000e 45%,
    #0008 47%,
    #0001 49%,
    transparent 50%
  );
  mask-size: 100% 240%;
  mask-repeat: no-repeat;
  mask-position: 0 0;
  animation: beam-arrival 1.2s cubic-bezier(0.25, 0.55, 0.45, 1) both;
}
.intro .guiding-light.ready .beam-spot {
  /* The eased mask first reaches the water at about 0.65s. Crossfade the
     footprint with the descending light instead of waiting for the mask
     animation to finish and leaving an unlit seam. */
  animation: reflected-arrival 0.56s 0.64s ease-out both;
}
@keyframes beam-arrival {
  from {
    mask-position: 0 100%;
  }
  to {
    mask-position: 0 0;
  }
}
@keyframes reflected-arrival {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.beam-marker {
  position: absolute;
  width: 0;
  height: 0;
  visibility: hidden;
}
.beam-marker.source {
  left: 83%;
  top: var(--lamp-y);
}
.beam-marker.target {
  left: var(--beam-x);
  top: var(--beam-y);
}
.light-ray {
  position: absolute;
  left: 83%;
  top: var(--lamp-y);
  width: var(--footprint-width);
  height: var(--beam-height, 0px);
  transform-origin: 50% 0;
  transform: translateX(-50%) skewX(var(--beam-shear, 0rad));
  transition:
    width 1.5s cubic-bezier(0.27, 0.5, 0.21, 1),
    height 1.5s cubic-bezier(0.27, 0.5, 0.21, 1),
    transform 1.5s cubic-bezier(0.27, 0.5, 0.21, 1);
}
.beam {
  display: block;
  width: 100%;
  height: 100%;
}
.beam-spot {
  position: absolute;
  left: 50%;
  top: 100%;
  width: var(--footprint-width);
  height: clamp(6px, calc(var(--footprint-width) * 0.13), 24px);
  border-radius: 50%;
  /* The spot is the bottom cross-section of the cone, counter-sheared so
     the footprint and broken reflection lines stay horizontal. */
  transform: translate(-50%, -50%) skewX(calc(-1 * var(--beam-shear, 0rad)));
  background: radial-gradient(ellipse closest-side, #ffe4a529, #ffd57e11 52%, transparent 100%);
  transition:
    width 1.5s cubic-bezier(0.27, 0.5, 0.21, 1),
    height 1.5s cubic-bezier(0.27, 0.5, 0.21, 1),
    transform 1.5s cubic-bezier(0.27, 0.5, 0.21, 1);
}
.beam-ripples {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  mask-image: radial-gradient(ellipse, #000 30%, #000b 61%, transparent 85%);
  animation: light-on-water 4.5s ease-in-out infinite;
}
@keyframes light-on-water {
  50% {
    opacity: 0.6;
    transform: translateX(2px);
  }
}
@keyframes guide-sway {
  0%,
  100% {
    transform: skewX(-0.9deg);
  }
  50% {
    transform: skewX(0.9deg);
  }
}
.lit .guiding-light {
  opacity: var(--lamp);
}
.village {
  height: 26%;
  left: 10%;
  top: 48%;
}
.glow {
  opacity: calc(0.6 * var(--lamp));
  transition: opacity 1.6s ease-in-out;
}
.lit .glow {
  opacity: var(--lamp);
}
.village,
.tower,
.trawlers,
.ferry {
  filter: brightness(var(--vessel-light));
  transition: filter 1.6s ease-in-out;
}
.trawlers {
  position: absolute;
  bottom: 18%;
  transition:
    left 1.5s cubic-bezier(0.27, 0.5, 0.21, 1),
    filter 1.6s ease-in-out;
  animation: kindle 1s ease-out both;
}
.trawlers svg {
  position: absolute;
  right: min(17vw, 18vh);
  bottom: 0;
  width: min(8vw, 8vh);
  overflow: visible;
}
.trawlers svg + svg {
  right: min(12vw, 12vh);
  bottom: 1.2vh;
  width: min(5.5vw, 6vh);
}
.trawler-reflection {
  opacity: calc(0.72 - var(--dawn) * 0.35);
}
.trawlers svg + svg .trawler-reflection {
  animation-delay: -2s;
}
.trawlers circle {
  filter: drop-shadow(0 0 3px #fffada);
}
.ferry {
  width: var(--ferry-width);
  left: var(--ferry-left);
  bottom: var(--ferry-bottom);
  transition:
    left 1.5s cubic-bezier(0.27, 0.5, 0.21, 1),
    filter 1.6s ease-in-out;
}
.ferry svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
}
.ferry-art {
  animation: float 6s ease-in-out infinite;
}
.ferry-reflection {
  position: absolute;
  bottom: 0;
  left: 0;
  opacity: calc(0.92 - var(--dawn) * 0.5);
  transition: opacity 1.6s ease-in-out;
}
.tower-reflection {
  opacity: calc(0.22 + var(--lamp) * 0.7);
  transition: opacity 1.6s ease-in-out;
}
.reflection-ripples {
  animation: reflection-shimmer 5.5s ease-in-out infinite;
}
.shore-reflection .reflection-ripples {
  animation-duration: 9s;
  animation-delay: -3s;
}
.tower-reflection .reflection-ripples {
  animation-delay: -2.1s;
}
@keyframes reflection-shimmer {
  50% {
    opacity: 0.72;
    transform: translateX(2px);
  }
}
.ferry-name {
  font:
    750 13px/1 system-ui,
    sans-serif;
  letter-spacing: 0.1em;
}
.ending .panorama {
  --ferry-left: 70%;
}
.intro .panorama {
  --ferry-width: min(54vw, 520px, calc(var(--height) * 1.3));
  --ferry-left: 50%;
  --ferry-bottom: 6%;
}
.intro .ferry-art {
  animation-duration: 8s;
}
@keyframes float {
  50% {
    transform: translateY(2px) rotate(0.65deg);
  }
}
.water {
  top: var(--height);
  height: calc(100% - var(--height));
  mask-image: linear-gradient(to bottom, transparent 2px, #000 16px);
  filter: brightness(var(--ambient));
  transition: filter 1.6s ease-in-out;
}
@media (max-aspect-ratio: 4/5) {
  .panorama,
  .tower-hit-region {
    --tower-height: min(56%, 28vw, max(46px, calc(100% - 68px)));
    --tower-base: 17%;
  }
  .panorama {
    --ferry-width: min(clamp(92px, 35vw, 145px), calc(var(--height) * 0.85));
    --ferry-start: 22%;
    --ferry-bottom: 12%;
  }
  .intro .panorama {
    --ferry-width: min(68vw, 310px, calc(var(--height) * 1.1));
    --ferry-left: 50%;
    --ferry-bottom: 8%;
  }
  .village {
    height: min(23%, 12vw);
    top: auto;
    bottom: 26%;
  }
  .moon {
    height: min(22%, 13vw);
  }
  .sun {
    height: min(28%, 17vw);
  }
  .gulls {
    height: 7%;
  }
}
@media (max-height: 520px) {
  .moon {
    height: 20%;
  }
  .sun {
    height: 25%;
  }
  .panorama,
  .tower-hit-region {
    --tower-height: min(56%, 28vw, max(42px, calc(100% - 62px)));
    --tower-base: 19%;
  }
}

/* The postcard is a stationary impression of the actual scene, at a fixed
   print viewport rather than the size or motion settings of the device. */
.printing {
  --height: 100%;
}
.printing *,
.printing *::before,
.printing *::after {
  animation: none !important;
  transition: none !important;
}
.printing .panorama {
  --tower-height: 66%;
  --tower-base: 16%;
  --ferry-width: 235px;
  --ferry-start: 15%;
  --ferry-bottom: 11%;
  --footprint-max: 220px;
  --footprint-min: 57px;
  --beam-gap: 15px;
}
.printing .moon {
  height: 22%;
}
.printing .sun {
  height: 31%;
}
.printing .village {
  height: 26%;
  top: 48%;
  bottom: auto;
}
.printing .gulls {
  height: 10%;
}
.printing .trawlers svg {
  width: 64px;
  right: 158px;
}
.printing .trawlers svg + svg {
  width: 48px;
  right: 112px;
  bottom: 5px;
}
</style>
