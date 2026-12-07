import './style.css'
import { Game } from './game/Game'

const host = document.getElementById('app')
if (!host) throw new Error('找不到 #app')

const game = new Game(host)
let last = performance.now()

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  game.frame(dt)
  requestAnimationFrame(frame)
}

requestAnimationFrame(frame)

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    game.destroy()
  })
}
