import * as THREE from 'three'
import { PLAY } from '../game/constants'
import { getWindowTexture } from '../render/textures'

interface Building {
  mesh: THREE.Mesh
  baseX: number
}

/**
 * 循环航道段。飞过身后的段会被整体搬到最前方并重新随机楼体，
 * 几何体和材质在创建时分配，回收时不产生新对象。
 */
class Segment {
  readonly group = new THREE.Group()
  origin = 0
  private readonly buildings: Building[] = []
  private readonly ring: THREE.Mesh
  private readonly chevrons: THREE.Mesh[] = []

  constructor(
    floorMat: THREE.Material,
    cyanMat: THREE.Material,
    magentaMat: THREE.Material,
    buildingMat: THREE.Material,
    chevronMat: THREE.Material,
  ) {
    const length = PLAY.segmentLength
    const floor = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.45, length), floorMat)
    floor.position.set(0, -0.22, length / 2)
    this.group.add(floor)

    this.addRail(-6.55, 0.18, cyanMat, length)
    this.addRail(6.55, 0.18, magentaMat, length)
    this.addRail(-6.15, 1.15, cyanMat, length, 0.05)
    this.addRail(6.15, 1.15, magentaMat, length, 0.05)

    const sides = [-1, 1]
    for (const side of sides) {
      for (let i = 0; i < 3; i += 1) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1, 2.5), buildingMat)
        const baseX = side * (11.4 + (i % 2) * 1.3)
        mesh.position.set(baseX, 2, 8 + i * 16)
        this.group.add(mesh)
        this.buildings.push({ mesh, baseX })

        const stripMat = side < 0 ? cyanMat : magentaMat
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), stripMat)
        strip.position.set(side > 0 ? -1.08 : 1.08, 0.15, 0)
        mesh.add(strip)
      }
    }

    const postGeo = new THREE.BoxGeometry(0.16, 7.4, 0.16)
    const leftPost = new THREE.Mesh(postGeo, cyanMat)
    leftPost.position.set(-6.3, 3.7, length * 0.55)
    const rightPost = new THREE.Mesh(postGeo, magentaMat)
    rightPost.position.set(6.3, 3.7, length * 0.55)
    const beam = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.14, 0.18), cyanMat)
    beam.position.set(0, 7.35, length * 0.55)
    this.group.add(leftPost, rightPost, beam)

    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.55, 0.055, 8, 40),
      magentaMat,
    )
    this.ring.position.set(0, 3.55, length * 0.55)
    this.group.add(this.ring)

    for (let i = 0; i < 3; i += 1) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), i === 1 ? magentaMat : cyanMat)
      lamp.position.set((i - 1) * 2.2, 7.15, length * 0.55)
      this.group.add(lamp)
    }

    for (let i = 0; i < 4; i += 1) {
      const chevron = new THREE.Mesh(createChevronGeometry(), chevronMat)
      chevron.rotation.x = Math.PI / 2
      chevron.position.set(0, 0.08, 6 + i * 13)
      this.group.add(chevron)
      this.chevrons.push(chevron)
    }
  }

  place(origin: number): void {
    this.origin = origin
    this.group.position.z = origin
    this.randomize()
  }

  recycle(span: number): void {
    this.origin += span
    this.group.position.z = this.origin
    this.randomize()
  }

  spin(dt: number, time: number): void {
    this.ring.rotation.z += dt * 0.35
    const pulse = 0.85 + Math.sin(time * 4 + this.origin * 0.01) * 0.15
    for (const chevron of this.chevrons) chevron.scale.setScalar(pulse)
  }

  private randomize(): void {
    for (const building of this.buildings) {
      const height = 3.2 + Math.random() * 11
      const width = 0.85 + Math.random() * 0.7
      const depth = 0.8 + Math.random() * 0.9
      building.mesh.scale.set(width, height, depth)
      building.mesh.position.y = height / 2
      building.mesh.position.x = building.baseX + (Math.random() - 0.5) * 0.6
    }
    this.ring.rotation.z = Math.random() * Math.PI
  }

  private addRail(
    x: number,
    y: number,
    material: THREE.Material,
    length: number,
    thickness = 0.1,
  ): void {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(thickness, thickness, length), material)
    rail.position.set(x, y, length / 2)
    this.group.add(rail)
  }
}

function createChevronGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0.55)
  shape.lineTo(0.42, -0.4)
  shape.lineTo(0, -0.12)
  shape.lineTo(-0.42, -0.4)
  shape.closePath()
  return new THREE.ShapeGeometry(shape)
}

export class Track {
  private readonly segments: Segment[] = []
  private readonly cyan: THREE.MeshBasicMaterial
  private readonly magenta: THREE.MeshBasicMaterial

  constructor(scene: THREE.Scene) {
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x090712,
      metalness: 0.35,
      roughness: 0.78,
    })
    this.cyan = new THREE.MeshBasicMaterial({ color: 0x37e7ff })
    this.magenta = new THREE.MeshBasicMaterial({ color: 0xff3ec8 })
    const windows = getWindowTexture()
    const buildingMat = new THREE.MeshStandardMaterial({
      color: 0x120c1c,
      roughness: 0.82,
      metalness: 0.18,
      emissive: 0xffffff,
      emissiveMap: windows,
      emissiveIntensity: 1.15,
    })
    const chevronMat = new THREE.MeshBasicMaterial({
      color: 0x7ef6ff,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    })

    for (let i = 0; i < PLAY.segmentCount; i += 1) {
      const segment = new Segment(floorMat, this.cyan, this.magenta, buildingMat, chevronMat)
      segment.place(-PLAY.segmentLength + i * PLAY.segmentLength)
      scene.add(segment.group)
      this.segments.push(segment)
    }
  }

  reset(): void {
    this.segments.forEach((segment, index) => {
      segment.place(-PLAY.segmentLength + index * PLAY.segmentLength)
    })
  }

  update(playerZ: number, dt: number, time: number): void {
    const span = PLAY.segmentLength * this.segments.length
    for (const segment of this.segments) {
      segment.spin(dt, time)
      if (segment.origin + PLAY.segmentLength < playerZ - 48) segment.recycle(span)
    }
    const pulse = 0.75 + Math.sin(time * 3) * 0.25
    this.cyan.color.setRGB(0.12 * pulse, 0.78 * pulse, pulse)
    this.magenta.color.setRGB(pulse, 0.18 * pulse, 0.72 * pulse)
  }
}
