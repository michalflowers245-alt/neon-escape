import * as THREE from 'three'

/**
 * 程序化窗格贴图。只生成一次并在所有楼体之间共享，避免重复创建画布。
 */
let cached: THREE.CanvasTexture | null = null

export function getWindowTexture(): THREE.CanvasTexture {
  if (cached) return cached

  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建窗格纹理')

  ctx.fillStyle = '#090712'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  for (let y = 4; y < canvas.height; y += 8) {
    for (let x = 4; x < canvas.width; x += 7) {
      if (Math.random() > 0.48) continue
      const pick = Math.random()
      ctx.globalAlpha = 0.4 + Math.random() * 0.6
      ctx.fillStyle = pick > 0.74 ? '#ff4ad8' : pick > 0.38 ? '#7ef6ff' : '#ffe38a'
      ctx.fillRect(x, y, 3, 4)
    }
  }

  ctx.globalAlpha = 1
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(1, 3)
  cached = texture
  return texture
}
