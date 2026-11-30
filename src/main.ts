import { createApp } from 'vue'
import App from './App.vue'
import { createContentLoader } from './lib/content'
import { engine } from './lib/engine'
import './styles.css'

const deskPrototype = import.meta.env.DEV && location.pathname === '/__desk-019/'
const contentRoot = deskPrototype ? '/__desk-019/content/' : `${import.meta.env.BASE_URL}content/`
const content = createContentLoader(async (path) => {
  const response = await fetch(contentRoot + path, { cache: 'no-cache' })
  if (!response.ok) throw new Error(`HTTP ${response.status} while loading content.`)
  return response.arrayBuffer()
}, engine)

createApp(App, { content, engine, sessionOnly: deskPrototype }).mount('#app')
