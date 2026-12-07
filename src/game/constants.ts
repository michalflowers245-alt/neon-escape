/** 玩法数值集中在这里，方便平衡手感，避免散落在各个系统里。 */
export const PLAY = {
  boundX: 5.45,
  boundYMin: 1.15,
  boundYMax: 6.0,
  shipRadius: 0.78,
  baseSpeed: 22,
  maxSpeed: 48,
  strafe: 17,
  accel: 120,
  dashDuration: 0.38,
  dashCooldown: 2.3,
  dashMultiplier: 2.3,
  hurtTime: 0.78,
  maxHp: 100,
  startEnergy: 28,
  maxEnergy: 100,
  orbEnergy: 22,
  orbScore: 100,
  hitDamage: 28,
  hitEnergyDrain: 14,
  /** 能量越高，受到的生命伤害越低，最高减免该比例。 */
  energyArmor: 0.42,
  segmentLength: 56,
  segmentCount: 10,
  firstSpawn: 42,
  spawnAhead: 150,
  recycleBehind: 32,
} as const

export const STORAGE_KEY = 'neon-escape:high-score'

/** 距离越远难度越接近 1，但不会突然跳变。 */
export function difficultyOf(distance: number): number {
  return 1 - Math.exp(-Math.max(0, distance) / 1350)
}
