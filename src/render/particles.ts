import * as THREE from 'three'

const MAX = 240

/**
 * 固定容量的加法混合粒子。收集、受击、冲刺、死亡和尾焰都复用这一块缓冲，
 * 运行过程中不会再分配几何体。
 */
export class Particles {
  readonly points: THREE.Points
  private readonly positions = new Float32Array(MAX * 3)
  private readonly colors = new Float32Array(MAX * 3)
  private readonly base = new Float32Array(MAX * 3)
  private readonly velocities = new Float32Array(MAX * 3)
  private readonly life = new Float32Array(MAX)
  private readonly maxLife = new Float32Array(MAX)
  private readonly positionAttr: THREE.BufferAttribute
  private readonly colorAttr: THREE.BufferAttribute
  private cursor = 0
  private readonly tint = new THREE.Color()

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < MAX; i += 1) this.positions[i * 3 + 1] = -240

    const geometry = new THREE.BufferGeometry()
    this.positionAttr = new THREE.BufferAttribute(this.positions, 3)
    this.colorAttr = new THREE.BufferAttribute(this.colors, 3)
    geometry.setAttribute('position', this.positionAttr)
    geometry.setAttribute('color', this.colorAttr)

    this.points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.42,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        fog: true,
      }),
    )
    this.points.frustumCulled = false
    scene.add(this.points)
  }

  burst(
    origin: THREE.Vector3,
    hex: number,
    count: number,
    speed: number,
    life: number,
    bias?: THREE.Vector3,
  ): void {
    this.tint.setHex(hex)
    for (let n = 0; n < count; n += 1) {
      const i = this.cursor
      this.cursor = (this.cursor + 1) % MAX
      const i3 = i * 3
      this.positions[i3] = origin.x
      this.positions[i3 + 1] = origin.y
      this.positions[i3 + 2] = origin.z
      this.velocities[i3] = (Math.random() - 0.5) * speed + (bias?.x ?? 0)
      this.velocities[i3 + 1] = (Math.random() - 0.5) * speed + (bias?.y ?? 0)
      this.velocities[i3 + 2] = (Math.random() - 0.5) * speed + (bias?.z ?? 0)
      const span = life * (0.55 + Math.random() * 0.55)
      this.life[i] = span
      this.maxLife[i] = span
      this.base[i3] = this.tint.r
      this.base[i3 + 1] = this.tint.g
      this.base[i3 + 2] = this.tint.b
      this.colors[i3] = this.tint.r
      this.colors[i3 + 1] = this.tint.g
      this.colors[i3 + 2] = this.tint.b
    }
    this.positionAttr.needsUpdate = true
    this.colorAttr.needsUpdate = true
  }

  update(dt: number): void {
    for (let i = 0; i < MAX; i += 1) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      const i3 = i * 3
      if (this.life[i] <= 0) {
        this.positions[i3 + 1] = -240
        this.colors[i3] = 0
        this.colors[i3 + 1] = 0
        this.colors[i3 + 2] = 0
        continue
      }
      this.velocities[i3] *= 0.985
      this.velocities[i3 + 1] *= 0.985
      this.velocities[i3 + 2] *= 0.985
      this.positions[i3] += this.velocities[i3] * dt
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt
      const fade = this.life[i] / this.maxLife[i]
      this.colors[i3] = this.base[i3] * fade
      this.colors[i3 + 1] = this.base[i3 + 1] * fade
      this.colors[i3 + 2] = this.base[i3 + 2] * fade
    }
    this.positionAttr.needsUpdate = true
    this.colorAttr.needsUpdate = true
  }

  clear(): void {
    this.life.fill(0)
    for (let i = 0; i < MAX; i += 1) this.positions[i * 3 + 1] = -240
    this.colors.fill(0)
    this.positionAttr.needsUpdate = true
    this.colorAttr.needsUpdate = true
  }
}

interface RingItem {
  mesh: THREE.Mesh
  material: THREE.MeshBasicMaterial
  life: number
  max: number
  grow: number
}

/** 少量可复用的冲击波环，用于收集和冲刺。 */
export class ShockRings {
  private readonly items: RingItem[] = []

  constructor(scene: THREE.Scene, count = 8) {
    const geometry = new THREE.TorusGeometry(0.55, 0.045, 8, 28)
    for (let i = 0; i < count; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xffe38a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.visible = false
      scene.add(mesh)
      this.items.push({ mesh, material, life: 0, max: 1, grow: 4 })
    }
  }

  spawn(position: THREE.Vector3, hex: number, grow: number): void {
    const item = this.items.find((entry) => entry.life <= 0) ?? this.items[0]
    item.life = 0.45
    item.max = 0.45
    item.grow = grow
    item.material.color.setHex(hex)
    item.material.opacity = 0.9
    item.mesh.visible = true
    item.mesh.position.copy(position)
    item.mesh.scale.setScalar(0.4)
    item.mesh.rotation.x = Math.PI / 2
  }

  update(dt: number): void {
    for (const item of this.items) {
      if (item.life <= 0) continue
      item.life -= dt
      if (item.life <= 0) {
        item.mesh.visible = false
        continue
      }
      const k = 1 - item.life / item.max
      item.mesh.scale.setScalar(0.4 + k * item.grow)
      item.material.opacity = (1 - k) * 0.85
    }
  }

  clear(): void {
    for (const item of this.items) {
      item.life = 0
      item.mesh.visible = false
    }
  }
}
