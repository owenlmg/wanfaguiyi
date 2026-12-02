import { createApp } from 'vue'
import App from './App.vue'
import './styles/v4-theme.css'
import './styles/ornament.css'
import { audioManager } from './sound'

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', audioManager.unlock, { passive: true })
  window.addEventListener('keydown', audioManager.unlock, { passive: true })
}

createApp(App).mount('#app')
