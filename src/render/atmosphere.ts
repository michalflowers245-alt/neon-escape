import * as THREE from 'three'

/**
 * 远景星空、近处尘埃和跟随玩家的霓虹地面网格。
 * 这些层让航道之外仍有纵深，而不是只看见几块方块。
 */
export class Atmosphere {
  private readonly stars: THREE.Points
  private readonly starGroup = new THREE.Group()
  private readonly dustPositions: Float32Array
  private readonly dustAttr: THREE.BufferAttribute
  private readonly dust: THREE.Points
  private readonly grid: THREE.Mesh
  private readonly gridMat: THREE.ShaderMaterial

  constructor(scene: THREE.Scene) {
    const starPositions = new Float32Array(520 * 3)
    const starColors = new Float32Array(520 * 3)
    const color = new THREE.Color()
    for (let i = 0; i < 520; i += 1) {
      const radius = 90 + Math.random() * 120
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta)
      starPositions[i * 3 + 1] = radius * Math.cos(phi) * 0.55 + 10
      starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta)
      color.set(Math.random() > 0.82 ? 0xff4ad8 : Math.random() > 0.5 ? 0xb7f7ff : 0xffffff)
      starColors[i * 3] = color.r
      starColors[i * 3 + 1] = color.g
      starColors[i * 3 + 2] = color.b
    }
    const starGeo = new THREE.BufferGeometry()
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3))
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3))
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: 1.15,
        vertexColors: true,
        fog: false,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    )
    this.starGroup.add(this.stars)
    scene.add(this.starGroup)

    this.dustPositions = new Float32Array(180 * 3)
    for (let i = 0; i < 180; i += 1) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 36
      this.dustPositions[i * 3 + 1] = Math.random() * 12
      this.dustPositions[i * 3 + 2] = Math.random() * 180
    }
    const dustGeo = new THREE.BufferGeometry()
    this.dustAttr = new THREE.BufferAttribute(this.dustPositions, 3)
    dustGeo.setAttribute('position', this.dustAttr)
    this.dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0x88f7ff,
        size: 0.08,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    )
    this.dust.frustumCulled = false
    scene.add(this.dust)

    this.gridMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uScroll: { value: 0 },
        uColor: { value: new THREE.Color(0x37e7ff) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uScroll;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 uv = vec2(vUv.x * 11.0, vUv.y * 46.0 + uScroll);
          vec2 gap = abs(fract(uv) - 0.5);
          vec2 fw = max(fwidth(uv), vec2(0.0008));
          float line = 1.0 - min(min(gap.x / (fw.x * 1.35), gap.y / (fw.y * 1.35)), 1.0);
          float fade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.68, vUv.y);
          float side = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
          float alpha = line * fade * side;
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(uColor, alpha * 0.82);
        }
      `,
    })
    this.grid = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 190), this.gridMat)
    this.grid.rotation.x = -Math.PI / 2
    this.grid.position.y = 0.05
    scene.add(this.grid)
  }

  update(dt: number, focusZ: number, scroll: number): void {
    this.starGroup.position.z = focusZ
    this.starGroup.rotation.y += dt * 0.012
    this.grid.position.z = focusZ + 28
    this.gridMat.uniforms.uScroll.value = scroll

    const front = focusZ + 150
    const back = focusZ - 30
    for (let i = 0; i < 180; i += 1) {
      const z = this.dustPositions[i * 3 + 2] - dt * 10
      this.dustPositions[i * 3 + 2] = z < back ? front - Math.random() * 20 : z
    }
    this.dustAttr.needsUpdate = true
  }
}
