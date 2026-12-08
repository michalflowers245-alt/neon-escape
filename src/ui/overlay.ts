export interface HudStats {
  score: number
  best: number
  speed: number
  hp: number
  energy: number
  dashRatio: number
  dashLabel: string
  multiplier: number
  danger: boolean
  showHint: boolean
}

interface OverlayHandlers {
  onStart: () => void
  onPause: () => void
  onResume: () => void
  onMenu: () => void
}

function must<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id)
  if (!element) throw new Error(`缺少界面节点 #${id}`)
  return element as T
}

/** 开始、暂停、结束和 HUD 都走 DOM，避免在三维场景里再做一套文字渲染。 */
export class Overlay {
  private readonly menu = must<HTMLElement>('menu')
  private readonly pause = must<HTMLElement>('pause')
  private readonly gameover = must<HTMLElement>('gameover')
  private readonly hud = must<HTMLElement>('hud')
  private readonly menuBest = must<HTMLElement>('menu-best')
  private readonly score = must<HTMLElement>('score')
  private readonly best = must<HTMLElement>('best')
  private readonly speed = must<HTMLElement>('speed')
  private readonly hpFill = must<HTMLElement>('hp-fill')
  private readonly energyFill = must<HTMLElement>('en-fill')
  private readonly dashFill = must<HTMLElement>('dash-fill')
  private readonly dashLabel = must<HTMLElement>('dash-label')
  private readonly multiplier = must<HTMLElement>('mult')
  private readonly hint = must<HTMLElement>('hint')
  private readonly scorePop = must<HTMLElement>('score-pop')
  private readonly touchPause = must<HTMLButtonElement>('touch-pause-btn')
  private readonly flashEl = must<HTMLElement>('flash')
  private readonly danger = must<HTMLElement>('danger')
  private readonly finalScore = must<HTMLElement>('final-score')
  private readonly finalBest = must<HTMLElement>('final-best')

  constructor(signal: AbortSignal, handlers: OverlayHandlers) {
    must<HTMLButtonElement>('start-btn').addEventListener('click', handlers.onStart, { signal })
    this.touchPause.addEventListener('click', handlers.onPause, { signal })
    must<HTMLButtonElement>('resume-btn').addEventListener('click', handlers.onResume, { signal })
    must<HTMLButtonElement>('pause-menu-btn').addEventListener('click', handlers.onMenu, { signal })
    must<HTMLButtonElement>('retry-btn').addEventListener('click', handlers.onStart, { signal })
    must<HTMLButtonElement>('over-menu-btn').addEventListener('click', handlers.onMenu, { signal })
  }

  showMenu(best: number): void {
    this.menuBest.textContent = formatScore(best)
    this.menu.classList.remove('is-hidden')
    this.pause.classList.add('is-hidden')
    this.gameover.classList.add('is-hidden')
    this.hud.classList.add('is-hidden')
    this.danger.classList.remove('is-on')
  }

  showPlaying(): void {
    this.menu.classList.add('is-hidden')
    this.pause.classList.add('is-hidden')
    this.gameover.classList.add('is-hidden')
    this.hud.classList.remove('is-hidden')
    this.touchPause.classList.remove('is-hidden')
    this.scorePop.textContent = ''
    this.scorePop.classList.remove('is-on')
  }

  showPaused(): void {
    this.pause.classList.remove('is-hidden')
    this.hud.classList.remove('is-hidden')
    this.touchPause.classList.add('is-hidden')
  }

  showGameOver(score: number, best: number): void {
    this.finalScore.textContent = formatScore(score)
    this.finalBest.textContent = formatScore(best)
    this.gameover.classList.remove('is-hidden')
    this.pause.classList.add('is-hidden')
    this.menu.classList.add('is-hidden')
    this.hud.classList.add('is-hidden')
    this.danger.classList.remove('is-on')
  }

  setStats(stats: HudStats): void {
    this.score.textContent = formatScore(stats.score)
    this.best.textContent = formatScore(stats.best)
    this.speed.textContent = String(stats.speed)
    this.hpFill.style.width = `${clampPercent(stats.hp)}%`
    this.energyFill.style.width = `${clampPercent(stats.energy)}%`
    this.dashFill.style.width = `${clampPercent(stats.dashRatio * 100)}%`
    this.dashLabel.textContent = stats.dashLabel
    this.dashFill.parentElement?.classList.toggle('is-ready', stats.dashRatio >= 1)
    this.hpFill.parentElement?.classList.toggle('is-low', stats.hp < 36)
    this.multiplier.textContent = `x${stats.multiplier.toFixed(2)}`
    this.hint.classList.toggle('is-hidden', !stats.showHint)
    this.danger.classList.toggle('is-on', stats.danger)
  }

  flash(kind: 'hit' | 'death' | 'dash'): void {
    this.flashEl.className = ''
    void this.flashEl.offsetWidth
    this.flashEl.classList.add(`flash-${kind}`)
  }

  pop(text: string): void {
    this.scorePop.textContent = text
    this.scorePop.classList.remove('is-on')
    void this.scorePop.offsetWidth
    this.scorePop.classList.add('is-on')
  }
}

function formatScore(value: number): string {
  return Math.floor(value).toLocaleString('zh-CN')
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value))
}
