import { STORAGE_KEY } from '../game/constants'

export function loadHighScore(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const value = raw ? Number(raw) : 0
    if (!Number.isFinite(value) || value <= 0) return 0
    return Math.floor(value)
  } catch {
    return 0
  }
}

export function saveHighScore(score: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(Math.floor(score)))
  } catch {
    // 隐私模式或禁用存储时静默失败，游戏本身仍可继续。
  }
}
