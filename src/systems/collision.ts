import type * as THREE from 'three'

/**
 * 球体与轴对齐盒的相交测试。
 * localCenter 必须已经转换到盒子的局部空间，因此旋转障碍也能正确检测。
 */
export function sphereIntersectsBox(
  localCenter: THREE.Vector3,
  halfExtents: THREE.Vector3,
  radius: number,
): boolean {
  const dx = Math.max(Math.abs(localCenter.x) - halfExtents.x, 0)
  const dy = Math.max(Math.abs(localCenter.y) - halfExtents.y, 0)
  const dz = Math.max(Math.abs(localCenter.z) - halfExtents.z, 0)
  return dx * dx + dy * dy + dz * dz <= radius * radius
}
