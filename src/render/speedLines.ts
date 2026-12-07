import * as THREE from 'three'

/** 冲刺时贴在摄像机前方的速度线，几何体只创建一次。 */
export class SpeedLines {
  private readonly lines: THREE.Mesh[] = []

  constructor(camera: THREE.Camera) {
    const geometry = new THREE.BoxGeometry(0.035, 0.035, 4.2)
    const material = new THREE.MeshBasicMaterial({
      color: 0xbffcff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
    for (let i = 0; i < 20; i += 1) {
      const mesh = new THREE.Mesh(geometry, material)
      this.resetLine(mesh, true)
      mesh.visible = false
      camera.add(mesh)
      this.lines.push(mesh)
    }
  }

  update(dt: number, dashing: boolean): void {
    for (const line of this.lines) {
      line.visible = dashing
      if (!dashing) continue
      line.position.z += dt * (46 + Math.abs(line.position.x) * 4)
      if (line.position.z > -1.5) this.resetLine(line, false)
    }
  }

  private resetLine(mesh: THREE.Mesh, initial: boolean): void {
    mesh.position.set(
      (Math.random() - 0.5) * 9,
      (Math.random() - 0.5) * 6,
      initial ? -6 - Math.random() * 28 : -18 - Math.random() * 20,
    )
  }
}
