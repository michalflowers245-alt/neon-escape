export type GameState = 'menu' | 'playing' | 'paused' | 'gameover'

export interface ShipMotion {
  vx: number
  vy: number
  speed: number
  energy: number
  dashing: boolean
  hurting: boolean
}
