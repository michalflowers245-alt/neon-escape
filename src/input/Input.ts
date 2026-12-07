/**
 * 键盘输入。只在玩家手势之后由游戏逻辑读取，本身不触发音频。
 * 使用 code 而不是 key，避免不同键盘布局下方向失效。
 */
export class Input {
  private readonly down = new Set<string>()
  private dashQueued = false

  constructor(signal: AbortSignal) {
    window.addEventListener('keydown', this.onDown, { signal })
    window.addEventListener('keyup', this.onUp, { signal })
    window.addEventListener('blur', this.clear, { signal })

    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-input-code]')) {
      const code = button.dataset.inputCode
      if (!code) continue
      const press = (event: PointerEvent): void => {
        event.preventDefault()
        if (event.button !== 0) return
        this.pressVirtual(code)
        button.classList.add('is-pressed')
        try {
          button.setPointerCapture(event.pointerId)
        } catch {
          // Pointer capture is not available in every embedded browser.
        }
      }
      const release = (): void => {
        this.releaseVirtual(code)
        button.classList.remove('is-pressed')
      }
      button.addEventListener('pointerdown', press, { signal })
      button.addEventListener('pointerup', release, { signal })
      button.addEventListener('pointercancel', release, { signal })
      button.addEventListener('lostpointercapture', release, { signal })
      button.addEventListener('contextmenu', (event) => event.preventDefault(), { signal })
    }
  }

  private pressVirtual(code: string): void {
    if (this.down.has(code)) return
    this.down.add(code)
    if (code === 'ShiftLeft' || code === 'ShiftRight') this.dashQueued = true
  }

  private releaseVirtual(code: string): void {
    this.down.delete(code)
  }

  horizontal(): number {
    const left = this.down.has('KeyA') || this.down.has('ArrowLeft')
    const right = this.down.has('KeyD') || this.down.has('ArrowRight')
    return (right ? 1 : 0) - (left ? 1 : 0)
  }

  vertical(): number {
    const up = this.down.has('KeyW') || this.down.has('ArrowUp')
    const down = this.down.has('KeyS') || this.down.has('ArrowDown')
    return (up ? 1 : 0) - (down ? 1 : 0)
  }

  consumeDash(): boolean {
    const queued = this.dashQueued
    this.dashQueued = false
    return queued
  }

  private onDown = (event: KeyboardEvent): void => {
    if (event.repeat) return
    this.pressVirtual(event.code)
    if (event.key === 'Shift' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      this.dashQueued = true
    }
    if (
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight' ||
      event.code === 'Space'
    ) {
      event.preventDefault()
    }
  }

  private onUp = (event: KeyboardEvent): void => {
    this.down.delete(event.code)
  }

  private clear = (): void => {
    this.down.clear()
    this.dashQueued = false
  }
}
