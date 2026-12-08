import * as THREE from 'three'
import { AudioBus } from '../audio/AudioBus'
import { Hazards } from '../entities/Hazards'
import { Ship } from '../entities/Ship'
import { Track } from '../entities/Track'
import { difficultyOf, PLAY } from './constants'
import { approach, clamp } from './math'
import { Atmosphere } from '../render/atmosphere'
import { Particles, ShockRings } from '../render/particles'
import { SpeedLines } from '../render/speedLines'
import { Stage } from '../render/stage'
import { loadHighScore, saveHighScore } from '../systems/scoreStore'
import type { GameState } from './types'
import { Input } from '../input/Input'
import { Overlay } from '../ui/overlay'

/**
 * 游戏状态机。运动全部乘以 delta time，重开时会把飞船、航道、
 * 对象池、粒子和计时器恢复到初始值，避免上一局残留。
 */
export class Game {
  private readonly abort = new AbortController()
  private readonly stage: Stage
  private readonly input: Input
  private readonly audio = new AudioBus()
  private readonly overlay: Overlay
  private readonly ship: Ship
  private readonly track: Track
  private readonly hazards: Hazards
  private readonly particles: Particles
  private readonly rings: ShockRings
  private readonly speedLines: SpeedLines
  private readonly atmosphere: Atmosphere

  private state: GameState = 'menu'
  private time = 0
  private runTime = 0
  private distance = 0
  private speed: number = PLAY.baseSpeed
  private score = 0
  private best = 0
  private hp: number = PLAY.maxHp
  private energy: number = PLAY.startEnergy
  private vx = 0
  private vy = 0
  private dashLeft = 0
  private dashCd = 0
  private hurtTimer = 0
  private trauma = 0
  private bestDirty = false
  private lastSave = 0

  private readonly camDesired = new THREE.Vector3()
  private readonly camLook = new THREE.Vector3()
  private readonly leftEngine = new THREE.Vector3()
  private readonly rightEngine = new THREE.Vector3()
  private readonly trailBias = new THREE.Vector3()
  private readonly burstBias = new THREE.Vector3()
  private readonly pickup = new THREE.Vector3()

  constructor(host: HTMLElement) {
    const signal = this.abort.signal
    this.stage = new Stage(host)
    this.input = new Input(signal)
    this.overlay = new Overlay(signal, {
      onStart: () => this.start(),
      onPause: () => this.pause(),
      onResume: () => this.resume(),
      onMenu: () => this.backToMenu(),
    })
    this.ship = new Ship(this.stage.scene)
    this.track = new Track(this.stage.scene)
    this.hazards = new Hazards(this.stage.scene)
    this.particles = new Particles(this.stage.scene)
    this.rings = new ShockRings(this.stage.scene)
    this.speedLines = new SpeedLines(this.stage.camera)
    this.atmosphere = new Atmosphere(this.stage.scene)

    this.best = loadHighScore()
    this.resetWorld()
    this.snapCamera()
    this.overlay.showMenu(this.best)

    window.addEventListener('resize', () => this.stage.resize(), { signal })
    window.addEventListener('keydown', this.onKey, { signal })
    window.addEventListener('pagehide', () => this.commitBest(true), { signal })
  }

  frame(dt: number): void {
    this.time += dt
    if (this.state !== 'playing') this.input.consumeDash()

    if (this.state === 'playing') this.applyMotion(dt)
    else if (this.state === 'gameover') {
      this.ship.root.position.y = Math.max(0.7, this.ship.root.position.y - dt * 0.4)
    }

    const simulating = this.state === 'playing'
    this.hazards.update(dt, this.time, this.ship.root.position.z, this.distance, simulating)
    this.ship.update(dt, this.time, {
      vx: this.vx,
      vy: this.vy,
      speed: simulating ? this.speed : 10,
      energy: this.energy,
      dashing: this.dashLeft > 0,
      hurting: this.hurtTimer > 0,
    })
    this.stage.scene.updateMatrixWorld(true)

    if (simulating) this.resolveContacts(dt)
    if (this.state !== 'gameover') this.emitTrail()

    this.track.update(this.ship.root.position.z, dt, this.time)
    const focusZ = this.ship.root.position.z
    const scroll = this.state === 'menu' ? this.time * 3.4 : focusZ * 0.11
    this.atmosphere.update(dt, focusZ, scroll)
    this.particles.update(dt)
    this.rings.update(dt)
    this.speedLines.update(dt, this.dashLeft > 0 && simulating)
    this.updateCamera(dt)
    this.audio.setEngine(this.speed, simulating)
    this.syncHud()
    this.stage.render()
  }

  destroy(): void {
    this.audio.stopEngine()
    this.abort.abort()
    this.stage.dispose()
  }

  private start(): void {
    if (this.state === 'playing') return
    this.audio.unlock()
    this.audio.stopEngine()
    this.resetWorld()
    this.state = 'playing'
    this.snapCamera()
    this.audio.startEngine()
    this.audio.playStart()
    this.overlay.showPlaying()
  }

  private resume(): void {
    if (this.state !== 'paused') return
    this.audio.unlock()
    this.state = 'playing'
    this.overlay.showPlaying()
  }

  private pause(): void {
    if (this.state !== 'playing') return
    this.state = 'paused'
    this.overlay.showPaused()
  }

  private backToMenu(): void {
    this.commitBest(true)
    this.audio.stopEngine()
    this.resetWorld()
    this.state = 'menu'
    this.snapCamera()
    this.overlay.showMenu(this.best)
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.repeat) return
    if (event.code === 'Enter' && (this.state === 'menu' || this.state === 'gameover')) this.start()
    else if (event.code === 'KeyR' && this.state === 'gameover') this.start()
    else if (event.code === 'Escape' && this.state === 'playing') this.pause()
    else if (event.code === 'Escape' && this.state === 'paused') this.resume()
  }

  private applyMotion(dt: number): void {
    this.vx = approach(this.vx, this.input.horizontal() * PLAY.strafe, PLAY.accel * dt)
    this.vy = approach(this.vy, this.input.vertical() * PLAY.strafe, PLAY.accel * dt)

    const position = this.ship.root.position
    // 追尾相机朝 +Z 看时，Three.js 的屏幕右方向是世界 -X。
    // vx 正值表示玩家想往屏幕右侧移动，所以要减到世界坐标上。
    position.x -= this.vx * dt
    position.y += this.vy * dt
    if (position.x < -PLAY.boundX || position.x > PLAY.boundX) this.vx = 0
    if (position.y < PLAY.boundYMin || position.y > PLAY.boundYMax) this.vy = 0
    position.x = clamp(position.x, -PLAY.boundX, PLAY.boundX)
    position.y = clamp(position.y, PLAY.boundYMin, PLAY.boundYMax)

    const difficulty = difficultyOf(this.distance)
    const target = PLAY.baseSpeed + (PLAY.maxSpeed - PLAY.baseSpeed) * difficulty
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * 0.45))

    if (this.input.consumeDash() && this.dashLeft <= 0 && this.dashCd <= 0) this.beginDash()
    if (this.dashLeft > 0) this.dashLeft = Math.max(0, this.dashLeft - dt)
    else if (this.dashCd > 0) this.dashCd = Math.max(0, this.dashCd - dt)

    const moving = this.currentSpeed()
    position.z += moving * dt
    this.distance += moving * dt
    this.runTime += dt
    this.score += moving * dt * 1.45 * this.multiplier()
    this.commitBest(false)
  }

  private beginDash(): void {
    this.dashLeft = PLAY.dashDuration
    this.dashCd = PLAY.dashCooldown
    this.audio.playDash()
    this.overlay.flash('dash')
    this.rings.spawn(this.ship.root.position, 0x7ef6ff, 5.5)
    this.burstBias.set(0, 0.4, 14)
    this.particles.burst(this.ship.root.position, 0xd9ffff, 24, 8, 0.32, this.burstBias)
  }

  private resolveContacts(dt: number): void {
    const center = this.ship.root.position
    this.hazards.collect(center, PLAY.shipRadius, (x, y, z) => this.onCollect(x, y, z))

    if (this.hurtTimer > 0) this.hurtTimer -= dt
    const vulnerable = this.hurtTimer <= 0 && this.dashLeft <= 0
    if (vulnerable && this.hazards.hits(center, PLAY.shipRadius)) this.onDamage()
  }

  private onCollect(x: number, y: number, z: number): void {
    this.energy = Math.min(PLAY.maxEnergy, this.energy + PLAY.orbEnergy)
    const gain = Math.round(PLAY.orbScore * this.multiplier())
    this.score += gain
    this.audio.playCollect()
    this.overlay.pop(`+${gain}`)
    this.pickup.set(x, y, z)
    this.rings.spawn(this.pickup, 0xffe38a, 3.4)
    this.particles.burst(this.pickup, 0xfff1b0, 20, 6.5, 0.42)
    this.commitBest(false)
  }

  private onDamage(): void {
    const reduction = (this.energy / PLAY.maxEnergy) * PLAY.energyArmor
    this.hp = Math.max(0, this.hp - PLAY.hitDamage * (1 - reduction))
    this.energy = Math.max(0, this.energy - PLAY.hitEnergyDrain)
    this.hurtTimer = PLAY.hurtTime
    this.trauma = 1
    this.ship.playHit()
    this.audio.playHit()
    this.overlay.flash('hit')
    this.burstBias.set((Math.random() - 0.5) * 4, 3, -9)
    this.particles.burst(this.ship.root.position, 0xff3355, 36, 10, 0.48, this.burstBias)
    if (this.hp <= 0) this.finish()
  }

  private finish(): void {
    if (this.state !== 'playing') return
    this.state = 'gameover'
    this.dashLeft = 0
    this.audio.stopEngine()
    this.audio.playGameOver()
    this.ship.explode()
    this.trauma = 1.4
    this.overlay.flash('death')
    this.particles.burst(this.ship.root.position, 0xffffff, 42, 16, 0.75)
    this.particles.burst(this.ship.root.position, 0xff3ec8, 50, 13, 0.9)
    this.commitBest(true)
    this.overlay.showGameOver(Math.floor(this.score), this.best)
  }

  private emitTrail(): void {
    this.ship.enginePositions(this.leftEngine, this.rightEngine)
    const dashing = this.dashLeft > 0
    this.trailBias.set(0, 0, dashing ? -this.speed * 0.2 : -Math.max(2, this.speed * 0.08))
    const tint = Math.sin(this.time * 9) > 0 ? 0x8cf8ff : 0xff4ad8
    const count = dashing ? 3 : 1
    const life = dashing ? 0.42 : 0.2
    this.particles.burst(this.leftEngine, tint, count, dashing ? 4 : 1.5, life, this.trailBias)
    this.particles.burst(this.rightEngine, tint, count, dashing ? 4 : 1.5, life, this.trailBias)
  }

  private updateCamera(dt: number): void {
    const ship = this.ship.root.position
    const menu = this.state === 'menu'
    // 镜头在转弯方向上稍微落后，飞船会先滑向屏幕一侧，手感才像在飞。
    const steer = menu ? Math.sin(this.time * 0.32) * 3.5 : this.vx * 0.075
    this.camDesired.set(
      ship.x + steer,
      ship.y + (menu ? 3.6 : 2.7) + (menu ? Math.sin(this.time * 0.55) * 0.35 : 0),
      ship.z - (menu ? 14.5 : 11.4),
    )
    const blend = 1 - Math.exp(-dt * (menu ? 1.5 : 4.2))
    this.stage.camera.position.lerp(this.camDesired, blend)

    if (this.trauma > 0) {
      const shake = this.trauma * this.trauma
      this.stage.camera.position.x += (Math.random() - 0.5) * shake * 1.2
      this.stage.camera.position.y += (Math.random() - 0.5) * shake * 0.75
      this.trauma = Math.max(0, this.trauma - dt * 1.55)
    }

    this.camLook.set(ship.x, ship.y + 0.05, ship.z + 14)
    this.stage.camera.lookAt(this.camLook)
    // 不要写 rotation.z。这台相机朝 +Z 时欧拉角的 z 不是自由滚转，直接赋值会把画面翻过来。
    if (!menu) this.stage.camera.rotateZ(-this.vx * 0.02)

    const targetFov = this.dashLeft > 0 ? 72 : menu ? 62 : 56
    this.stage.camera.fov += (targetFov - this.stage.camera.fov) * (1 - Math.exp(-dt * 6))
    this.stage.camera.updateProjectionMatrix()
  }

  private snapCamera(): void {
    const ship = this.ship.root.position
    const menu = this.state === 'menu'
    this.stage.camera.position.set(ship.x, ship.y + (menu ? 3.6 : 2.7), ship.z - (menu ? 14.5 : 11.4))
    this.stage.camera.lookAt(ship.x, ship.y + 0.05, ship.z + 14)
    this.stage.camera.fov = menu ? 62 : 56
    this.stage.camera.updateProjectionMatrix()
  }

  private syncHud(): void {
    if (this.state !== 'playing' && this.state !== 'paused') return
    const ready = this.dashCd <= 0
    this.overlay.setStats({
      score: this.score,
      best: this.best,
      speed: Math.round(this.currentSpeed() * 6),
      hp: this.hp,
      energy: this.energy,
      dashRatio: this.dashLeft > 0 || ready ? 1 : 1 - this.dashCd / PLAY.dashCooldown,
      dashLabel: this.dashLeft > 0 ? '冲刺中' : ready ? '就绪' : `${this.dashCd.toFixed(1)}s`,
      multiplier: this.multiplier(),
      danger: this.hp < 36,
      showHint: this.state === 'playing' && this.runTime < 6.5,
    })
  }

  private resetWorld(): void {
    this.hp = PLAY.maxHp
    this.energy = PLAY.startEnergy
    this.score = 0
    this.distance = 0
    this.speed = PLAY.baseSpeed
    this.vx = 0
    this.vy = 0
    this.dashLeft = 0
    this.dashCd = 0
    this.hurtTimer = 0
    this.trauma = 0
    this.runTime = 0
    this.ship.reset()
    this.track.reset()
    this.hazards.reset(this.ship.root.position.z)
    this.particles.clear()
    this.rings.clear()
    this.input.consumeDash()
  }

  private commitBest(force: boolean): void {
    const shown = Math.floor(this.score)
    if (shown > this.best) {
      this.best = shown
      this.bestDirty = true
    }
    if (!this.bestDirty) return
    if (!force && this.time - this.lastSave < 0.45) return
    saveHighScore(this.best)
    this.bestDirty = false
    this.lastSave = this.time
  }

  private currentSpeed(): number {
    return this.speed * (this.dashLeft > 0 ? PLAY.dashMultiplier : 1)
  }

  private multiplier(): number {
    return 1 + this.energy / 220
  }
}
