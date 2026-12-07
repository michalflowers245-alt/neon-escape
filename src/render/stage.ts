import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

/** 渲染器、雾、灯光和辉光后处理。霓虹主要靠自发光材质加上轻微 bloom。 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  private readonly composer: EffectComposer

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.setClearColor(0x05010c, 1)
    host.prepend(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x05010c)
    this.scene.fog = new THREE.FogExp2(0x070214, 0.012)

    this.camera = new THREE.PerspectiveCamera(66, 1, 0.1, 420)
    this.camera.position.set(0, 6.2, -16)
    this.scene.add(this.camera)

    const hemi = new THREE.HemisphereLight(0x8d74ff, 0x120814, 0.72)
    const key = new THREE.DirectionalLight(0xd7ecff, 0.62)
    key.position.set(-10, 18, 8)
    const fill = new THREE.DirectionalLight(0xff4ad8, 0.22)
    fill.position.set(8, 4, -6)
    this.scene.add(hemi, key, fill)

    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0, 0, 1)
    this.composer.addPass(bloom)
    this.composer.addPass(new OutputPass())

    this.resize()
  }

  resize(): void {
    const width = window.innerWidth
    const height = window.innerHeight
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75)
    this.camera.aspect = width / Math.max(height, 1)
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height, false)
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
  }

  render(): void {
    this.composer.render()
  }

  dispose(): void {
    this.composer.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
