import { createApp } from 'vue'
import App from './App.vue'
import './styles/tokens.css'
import './styles/base.css'
import './styles/cards.css'
import './styles/battle.css'
import './styles/campaign.css'
import './styles/rituals.css'
import { audioManager } from './sound'

window.addEventListener('pointerdown', audioManager.unlock, { passive: true })
window.addEventListener('keydown', audioManager.unlock)
createApp(App).mount('#app')
