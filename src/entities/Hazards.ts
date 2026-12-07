import * as THREE from 'three'
import { difficultyOf, PLAY } from '../game/constants'
import { clamp } from '../game/math'
import { sphereIntersectsBox } from '../systems/collision'

type Kind = 'pillar' | 'wall' | 'bar' | 'spinner'

interface Solid {
  mesh: THREE.Object3D
  half: THREE.Vector3
}

interface LaunchOptions {
  oscAmp?: number
  oscSpeed?: number
  oscAxis?: 'x' | 'y'
  spin?: number
}

const pillarGeo = new THREE.BoxGeometry(1.65, 2.25, 1.65)
const wallGeo = new THREE.BoxGeometry(4.1, 6.2, 0.85)
const barGeo = new THREE.BoxGeometry(13.1, 1.02, 0.8)
const spinGeo = new THREE.BoxGeometry(5.15, 0.36, 0.36)
const pillarHalf = new THREE.Vector3(0.825, 1.125, 0.825)
const wallHalf = new THREE.Vector3(2.05, 3.1, 0.425)
const barHalf = new THREE.Vector3(6.55, 0.51, 0.4)
const spinHalf = new THREE.Vector3(2.575, 0.18, 0.18)

const bodyMat = new THREE.MeshStandardMaterial({
  color: 0x12060c,
  metalness: 0.74,
  roughness: 0.32,
  emissive: 0xff2044,
  emissiveIntensity: 0.22,
})
const edgeMat = new THREE.LineBasicMaterial({ color: 0xffb7c4 })
const coreMat = new THREE.MeshBasicMaterial({ color: 0xffd0d8 })

function withEdges(mesh: THREE.Mesh): void {
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edgeMat))
}

/**
 * 单个障碍。四种外形预先建好，发射时只切换可见性和参数，
 * 避免游玩过程中创建网格。
 */
class Obstacle {
  readonly group = new THREE.Group()
  active = false
  private kind: Kind = 'pillar'
  private solids: Solid[] = []
  private readonly pillar: THREE.Mesh
  private readonly wall: THREE.Mesh
  private readonly bar: THREE.Mesh
  private readonly spinner: THREE.Group
  private readonly spinA: THREE.Mesh
  private readonly spinB: THREE.Mesh
  private baseX = 0
  private baseY = 0
  private oscAmp = 0
  private oscSpeed = 0
  private oscAxis: 'x' | 'y' = 'x'
  private phase = 0
  private spinSpeed = 0

  constructor() {
    this.pillar = new THREE.Mesh(pillarGeo, bodyMat)
    this.wall = new THREE.Mesh(wallGeo, bodyMat)
    this.bar = new THREE.Mesh(barGeo, bodyMat)
    withEdges(this.pillar)
    withEdges(this.wall)
    withEdges(this.bar)

    this.spinner = new THREE.Group()
    this.spinA = new THREE.Mesh(spinGeo, bodyMat)
    this.spinB = new THREE.Mesh(spinGeo, bodyMat)
    this.spinB.rotation.z = Math.PI / 2
    withEdges(this.spinA)
    withEdges(this.spinB)
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), coreMat)
    this.spinner.add(this.spinA, this.spinB, core)

    this.group.add(this.pillar, this.wall, this.bar, this.spinner)
    this.deactivate()
  }

  launch(kind: Kind, x: number, y: number, z: number, options: LaunchOptions): void {
    this.active = true
    this.kind = kind
    this.group.visible = true
    this.group.position.set(x, y, z)
    this.group.rotation.set(0, 0, 0)
    this.baseX = x
    this.baseY = y
    this.oscAmp = options.oscAmp ?? 0
    this.oscSpeed = options.oscSpeed ?? 0
    this.oscAxis = options.oscAxis ?? 'x'
    this.phase = Math.random() * Math.PI * 2
    this.spinSpeed = options.spin ?? 0
    this.spinner.rotation.z = Math.random() * Math.PI

    this.pillar.visible = kind === 'pillar'
    this.wall.visible = kind === 'wall'
    this.bar.visible = kind === 'bar'
    this.spinner.visible = kind === 'spinner'

    if (kind === 'pillar') this.solids = [{ mesh: this.pillar, half: pillarHalf }]
    else if (kind === 'wall') this.solids = [{ mesh: this.wall, half: wallHalf }]
    else if (kind === 'bar') this.solids = [{ mesh: this.bar, half: barHalf }]
    else this.solids = [
      { mesh: this.spinA, half: spinHalf },
      { mesh: this.spinB, half: spinHalf },
    ]
  }

  update(dt: number, time: number): void {
    if (this.kind === 'spinner') this.spinner.rotation.z += dt * this.spinSpeed
    if (this.oscAmp <= 0) return
    const wave = Math.sin(time * this.oscSpeed + this.phase) * this.oscAmp
    if (this.oscAxis === 'x') this.group.position.x = this.baseX + wave
    else this.group.position.y = this.baseY + wave
  }

  hits(worldPoint: THREE.Vector3, radius: number, scratch: THREE.Vector3): boolean {
    if (!this.active) return false
    for (const solid of this.solids) {
      scratch.copy(worldPoint)
      solid.mesh.worldToLocal(scratch)
      if (sphereIntersectsBox(scratch, solid.half, radius)) return true
    }
    return false
  }

  deactivate(): void {
    this.active = false
    this.group.visible = false
    this.group.position.set(0, -40, -4000)
    this.solids = []
  }
}

class Orb {
  readonly group = new THREE.Group()
  active = false
  private baseY = 0
  private readonly phase = Math.random() * Math.PI * 2
  private readonly ring: THREE.Mesh

  constructor() {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff1b0 }),
    )
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0x9dfff0,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.03, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0x7dfff2 }),
    )
    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.025, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xffe38a }),
    )
    ringB.rotation.x = Math.PI / 2
    this.group.add(core, shell, this.ring, ringB)
    this.deactivate()
  }

  launch(x: number, y: number, z: number): void {
    this.active = true
    this.baseY = y
    this.group.visible = true
    this.group.position.set(x, y, z)
  }

  update(dt: number, time: number): void {
    this.group.position.y = this.baseY + Math.sin(time * 3.1 + this.phase) * 0.28
    this.group.rotation.y += dt * 1.6
    this.ring.rotation.z += dt * 2.2
  }

  deactivate(): void {
    this.active = false
    this.group.visible = false
    this.group.position.set(0, -40, -4000)
  }
}

/**
 * 障碍和能量球对象池。生成节奏由飞行距离决定，池耗尽时跳过该次生成，
 * 而不是无上限地 new 出新物体。
 */
export class Hazards {
  private readonly obstacles: Obstacle[] = []
  private readonly orbs: Orb[] = []
  private nextZ: number = PLAY.firstSpawn
  private readonly scratch = new THREE.Vector3()

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < 20; i += 1) {
      const obstacle = new Obstacle()
      scene.add(obstacle.group)
      this.obstacles.push(obstacle)
    }
    for (let i = 0; i < 16; i += 1) {
      const orb = new Orb()
      scene.add(orb.group)
      this.orbs.push(orb)
    }
  }

  reset(playerZ: number): void {
    this.nextZ = playerZ + PLAY.firstSpawn
    for (const obstacle of this.obstacles) obstacle.deactivate()
    for (const orb of this.orbs) orb.deactivate()
  }

  update(dt: number, time: number, playerZ: number, distance: number, spawning: boolean): void {
    if (spawning) {
      const difficulty = difficultyOf(distance)
      let guard = 0
      while (this.nextZ < playerZ + PLAY.spawnAhead && guard < 12) {
        this.spawnWave(this.nextZ, difficulty)
        this.nextZ += Math.max(20, 44 - difficulty * 16)
        guard += 1
      }
    }

    for (const obstacle of this.obstacles) {
      if (!obstacle.active) continue
      obstacle.update(dt, time)
      if (obstacle.group.position.z < playerZ - PLAY.recycleBehind) obstacle.deactivate()
    }
    for (const orb of this.orbs) {
      if (!orb.active) continue
      orb.update(dt, time)
      if (orb.group.position.z < playerZ - 18) orb.deactivate()
    }

    bodyMat.emissiveIntensity = 0.16 + Math.sin(time * 5) * 0.08
  }

  hits(center: THREE.Vector3, radius: number): boolean {
    for (const obstacle of this.obstacles) {
      if (obstacle.hits(center, radius, this.scratch)) return true
    }
    return false
  }

  collect(center: THREE.Vector3, radius: number, onPickup: (x: number, y: number, z: number) => void): number {
    let count = 0
    const reach = radius + 0.9
    const reachSq = reach * reach
    for (const orb of this.orbs) {
      if (!orb.active) continue
      const dx = orb.group.position.x - center.x
      const dy = orb.group.position.y - center.y
      const dz = orb.group.position.z - center.z
      if (dx * dx + dy * dy + dz * dz > reachSq) continue
      const x = orb.group.position.x
      const y = orb.group.position.y
      const z = orb.group.position.z
      orb.deactivate()
      onPickup(x, y, z)
      count += 1
    }
    return count
  }

  private spawnWave(z: number, difficulty: number): void {
    const roll = Math.random()
    if (difficulty > 0.34 && roll < 0.16 + difficulty * 0.28) this.spawnSpinner(z, difficulty)
    else if (difficulty > 0.22 && roll < 0.42) this.spawnGate(z)
    else if (roll < 0.62) this.spawnPillar(z, difficulty)
    else if (roll < 0.82) this.spawnBar(z)
    else this.spawnWall(z, difficulty)

    if (Math.random() < 0.9) {
      this.launchOrb(
        clamp((Math.random() - 0.5) * 7.4, -4.6, 4.6),
        clamp(2.3 + Math.random() * 2.4, 1.7, 5.3),
        z - 8,
      )
    }
  }

  private spawnPillar(z: number, difficulty: number): void {
    const side = Math.random() < 0.5 ? -1 : 1
    const high = Math.random() < 0.5
    const moving = difficulty > 0.42 && Math.random() < 0.55
    this.launch('pillar', side * (2.1 + Math.random() * 2.1), high ? 5.0 : 2.15, z, {
      oscAmp: moving ? 1.45 : 0,
      oscSpeed: 1.1 + difficulty,
      oscAxis: 'x',
    })
  }

  private spawnBar(z: number): void {
    const top = Math.random() < 0.5
    this.launch('bar', 0, top ? 6.05 : 1.5, z, {})
  }

  private spawnWall(z: number, difficulty: number): void {
    const side = Math.random() < 0.5 ? -1 : 1
    const moving = difficulty > 0.5 && Math.random() < 0.4
    this.launch('wall', side * 4.05, 3.65, z, {
      oscAmp: moving ? 0.7 : 0,
      oscSpeed: 0.9,
      oscAxis: 'x',
    })
  }

  private spawnGate(z: number): void {
    this.launch('pillar', -2.7, 3.45, z, {})
    this.launch('pillar', 2.7, 3.45, z, {})
  }

  private spawnSpinner(z: number, difficulty: number): void {
    this.launch(
      'spinner',
      (Math.random() - 0.5) * 1.6,
      3.15 + Math.random() * 0.7,
      z,
      { spin: 0.75 + difficulty * 0.9 },
    )
  }

  private launch(kind: Kind, x: number, y: number, z: number, options: LaunchOptions): void {
    const obstacle = this.obstacles.find((item) => !item.active)
    if (!obstacle) return
    obstacle.launch(kind, x, y, z, options)
  }

  private launchOrb(x: number, y: number, z: number): void {
    const orb = this.orbs.find((item) => !item.active)
    if (!orb) return
    orb.launch(x, y, z)
  }
}
