import type { Object3D } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

export function exportGroupToStl(group: Object3D): ArrayBuffer {
  group.updateWorldMatrix(true, true);
  return new STLExporter().parse(group, { binary: true }).buffer;
}

export function downloadStl(buffer: ArrayBuffer, filename: string): void {
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([buffer], { type: "model/stl" }));
  link.href = url;
  link.download = filename;

  try {
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
