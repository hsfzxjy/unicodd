import { createApp } from 'vue'
import Game from './Game.vue'
import { loadNormalizer } from './rules'
import './crossing.css'

loadNormalizer().then(
  (norm) => createApp(Game, { norm }).mount('#app'),
  () => {
    document.querySelector('.loading')!.textContent =
      'The chart could not load. Reload to try again.'
  },
)
