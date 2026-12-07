import * as THREE from 'three'
import { damp } from '../game/math'
import type { ShipMotion } from '../game/types'

/**
 * 程序化悬浮战机。root 只记逻辑位置，滚转和偏航做在 visual 上，碰撞盒不跟着晃。
 * vx 的正方向是屏幕右侧，不是世界 +X。
 */
export class Ship {
  readonly root = new THREE.Group()
  private readonly visual = new THREE.Group()
  private readonly hullMat: THREE.MeshStandardMaterial
  private readonly shieldMat: THREE.MeshBasicMaterial
  private readonly hoverMat: THREE.MeshBasicMaterial
  private readonly flames: THREE.Mesh[] = []
  private readonly engineAnchors: THREE.Object3D[] = []
  private readonly light: THREE.PointLight
  private readonly shield: THREE.Mesh
  private readonly hover: THREE.Mesh
  private hitMix = 0
  private exploded = false

  constructor(scene: THREE.Scene) {
    scene.add(this.root)
    this.root.add(this.visual)
    this.visual.scale.setScalar(1.38)

    this.hullMat = new THREE.MeshStandardMaterial({
      color: 0x8f7aa6,
      metalness: 0.48,
      roughness: 0.38,
      emissive: 0x3a1838,
      emissiveIntensity: 0.28,
    })
    const magenta = new THREE.MeshBasicMaterial({ color: 0xff4ad8 })
    const cyan = new THREE.MeshBasicMaterial({ color: 0x7ef6ff })
    const glass = new THREE.MeshStandardMaterial({
      color: 0x062028,
      metalness: 0.05,
      roughness: 0.04,
      emissive: 0x7ef6ff,
      emissiveIntensity: 0.7,
    })
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xe8fffb,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 2.15), this.hullMat)
    body.position.set(0, 0.02, 0.12)
    this.visual.add(body)

    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.08, 1.35), this.hullMat)
    belly.position.set(0, -0.12, -0.08)
    this.visual.add(belly)

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.82, 6), this.hullMat)
    nose.rotation.x = Math.PI / 2
    nose.position.set(0, 0.02, 1.42)
    this.visual.add(nose)

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), glass)
    canopy.scale.set(0.78, 0.62, 1.35)
    canopy.position.set(0, 0.22, 0.38)
    this.visual.add(canopy)

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.028, 1.7), cyan)
    spine.position.set(0, 0.16, 0.05)
    this.visual.add(spine)

    this.addWing(-1, cyan, magenta)
    this.addWing(1, cyan, magenta)
    this.addFin(-0.2, magenta)
    this.addFin(0.2, magenta)

    for (const side of [-0.36, 0.36]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.92, 16), this.hullMat)
      pod.rotation.x = Math.PI / 2
      pod.position.set(side, -0.04, -0.78)
      this.visual.add(pod)

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.028, 8, 20), magenta)
      band.position.set(side, -0.04, -1.22)
      this.visual.add(band)

      const glow = new THREE.Mesh(
        new THREE.CircleGeometry(0.15, 18),
        new THREE.MeshBasicMaterial({
          color: 0xd8ffff,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      )
      glow.position.set(side, -0.04, -1.24)
      this.visual.add(glow)

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.85, 12), flameMat)
      flame.rotation.x = -Math.PI / 2
      flame.position.set(side, -0.04, -1.62)
      this.visual.add(flame)
      this.flames.push(flame)

      const anchor = new THREE.Object3D()
      anchor.position.set(side, -0.04, -1.35)
      this.visual.add(anchor)
      this.engineAnchors.push(anchor)
    }

    this.shieldMat = new THREE.MeshBasicMaterial({
      color: 0x9af8ff,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    this.shield = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.016, 8, 56), this.shieldMat)
    this.visual.add(this.shield)

    this.hoverMat = new THREE.MeshBasicMaterial({
      color: 0x7ef6ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    this.hover = new THREE.Mesh(new THREE.RingGeometry(0.42, 1.15, 40), this.hoverMat)
    this.hover.rotation.x = -Math.PI / 2
    scene.add(this.hover)

    this.light = new THREE.PointLight(0xb7fbff, 2.2, 10, 2)
    this.light.position.set(0, 0.2, -0.4)
    this.root.add(this.light)

    const noseLight = new THREE.PointLight(0xff4ad8, 1.1, 5, 2)
    noseLight.position.set(0, 0.25, 1.1)
    this.root.add(noseLight)

    this.root.position.set(0, 3.2, 0)
  }

  reset(): void {
    this.exploded = false
    this.hitMix = 0
    this.visual.visible = true
    this.visual.rotation.set(0, 0, 0)
    this.visual.position.y = 0
    this.root.position.set(0, 3.2, 0)
    this.root.rotation.set(0, 0, 0)
    this.light.intensity = 2.2
    this.shield.visible = true
    this.hover.visible = true
  }

  playHit(): void {
    this.hitMix = 1
  }

  explode(): void {
    this.exploded = true
    this.visual.visible = false
    this.light.intensity = 0
    this.hover.visible = false
  }

  enginePositions(left: THREE.Vector3, right: THREE.Vector3): void {
    this.engineAnchors[0].getWorldPosition(left)
    this.engineAnchors[1].getWorldPosition(right)
  }

  update(dt: number, time: number, motion: ShipMotion): void {
    this.hover.position.set(this.root.position.x, 0.12, this.root.position.z)
    if (this.exploded) return

    this.visual.position.y = Math.sin(time * 2.2) * 0.04
    // 朝 +Z 看时，负的 Z 滚转会把屏幕右侧的机翼压下去。
    const roll = THREE.MathUtils.clamp(-motion.vx * 0.072, -0.9, 0.9)
    const yaw = THREE.MathUtils.clamp(motion.vx * 0.04, -0.5, 0.5)
    const pitch = THREE.MathUtils.clamp(-motion.vy * 0.05, -0.42, 0.42)
    this.visual.rotation.z = damp(this.visual.rotation.z, roll, 11, dt)
    this.visual.rotation.y = damp(this.visual.rotation.y, yaw, 8, dt)
    this.visual.rotation.x = damp(this.visual.rotation.x, pitch, 8, dt)

    const flick = 0.8 + Math.sin(time * 46) * 0.16
    const boost = motion.dashing ? 2.35 : 1 + motion.speed / 70
    for (const flame of this.flames) {
      flame.scale.set(0.8 + flick * 0.3, boost * (0.9 + flick * 0.2), 0.8 + flick * 0.3)
    }

    this.hitMix = Math.max(0, this.hitMix - dt * 2.6)
    this.hullMat.emissive.setHex(this.hitMix > 0.12 ? 0xff2244 : 0x3a1838)
    this.hullMat.emissiveIntensity = 0.28 + this.hitMix * 1.6
    this.light.color.setHex(motion.dashing ? 0xf4ffff : 0xb7fbff)
    this.light.intensity = motion.dashing ? 5 : 2.2

    const shield = motion.energy / 100
    this.shield.visible = shield > 0.04
    this.shieldMat.opacity = 0.06 + shield * 0.4 + (motion.dashing ? 0.4 : 0)
    this.shield.rotation.z += dt * (motion.dashing ? 3.2 : 0.7)
    this.hoverMat.opacity = 0.18 + shield * 0.3 + Math.sin(time * 5) * 0.04
    const spread = 0.9 + Math.abs(motion.vx) * 0.035 + (motion.dashing ? 0.28 : 0)
    this.hover.scale.set(spread, spread, 1)

    if (motion.hurting && !motion.dashing) {
      this.visual.visible = Math.sin(time * 42) > 0
    } else {
      this.visual.visible = true
    }
  }

  private addWing(side: number, edge: THREE.Material, tipMat: THREE.Material): void {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.05, 0.82), this.hullMat)
    wing.position.set(side * 1.12, -0.02, -0.18)
    wing.rotation.y = side * -0.38
    wing.rotation.z = side * -0.1
    this.visual.add(wing)

    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.018, 0.04), edge)
    strip.position.set(side * 0.04, 0.03, 0.38)
    wing.add(strip)

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.36), tipMat)
    tip.position.set(side * 0.74, 0.01, -0.02)
    wing.add(tip)
  }

  private addFin(x: number, material: THREE.Material): void {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 0.34), material)
    fin.position.set(x, 0.32, -0.58)
    fin.rotation.x = -0.4
    this.visual.add(fin)
  }
}
