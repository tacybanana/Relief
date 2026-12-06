import { type Mesh, type Object3D, Triangle, Vector3 } from "three";
import type { ValidationReport } from "@/types/tactile";

export function validateMesh(root: Object3D): ValidationReport["mesh"] {
  let triangleCount = 0;
  let nanVertexCount = 0;
  let invalidNormalCount = 0;
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const normal = new Vector3();

  root.updateWorldMatrix(true, true);
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;

    const { geometry, matrixWorld } = mesh;
    const positions = geometry.getAttribute("position");
    if (!positions) return;

    for (let i = 0; i < positions.count; i++) {
      a.fromBufferAttribute(positions, i).applyMatrix4(matrixWorld);
      if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z)) {
        nanVertexCount++;
      }
    }

    const normals = geometry.getAttribute("normal");
    if (normals) {
      for (let i = 0; i < normals.count; i++) {
        const length = normal.fromBufferAttribute(normals, i).length();
        if (!Number.isFinite(length) || Math.abs(length - 1) > 1e-3) {
          invalidNormalCount++;
        }
      }
    }

    const index = geometry.getIndex();
    const cornerCount = index?.count ?? positions.count;
    for (let i = 0; i + 2 < cornerCount; i += 3) {
      const first = index ? index.getX(i) : i;
      const second = index ? index.getX(i + 1) : i + 1;
      const third = index ? index.getX(i + 2) : i + 2;
      a.fromBufferAttribute(positions, first).applyMatrix4(matrixWorld);
      b.fromBufferAttribute(positions, second).applyMatrix4(matrixWorld);
      c.fromBufferAttribute(positions, third).applyMatrix4(matrixWorld);

      triangleCount++;
      const lengthSq = Triangle.getNormal(a, b, c, normal).lengthSq();
      if (lengthSq === 0 || !Number.isFinite(lengthSq)) invalidNormalCount++;
    }
  });

  return {
    triangleCount,
    nanVertexCount,
    invalidNormalCount,
    ok: triangleCount > 0 && nanVertexCount === 0 && invalidNormalCount === 0,
  };
}
