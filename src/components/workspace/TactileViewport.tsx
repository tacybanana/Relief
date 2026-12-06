"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ArrowDownToLine, Box, Grid3x3, RotateCcw } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { CollisionIssue, PlateConfig, ValidationReport } from "@/types/tactile";

export interface CameraFocusTarget {
  xMm: number;
  yMm: number;
  zMm: number;
  seq: number;
}

interface TactileViewportProps {
  compiledGroupRef: RefObject<THREE.Group | null>;
  compileVersion: number;
  plateConfig: PlateConfig;
  issues: CollisionIssue[];
  report: ValidationReport | null;
  focusTarget: CameraFocusTarget | null;
  resetSignal: number;
  unsupportedReason?: string;
}

function disposeObjectTree(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      if (mesh.geometry) geometries.add(mesh.geometry);
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => materials.add(m));
      } else if (mesh.material) {
        materials.add(mesh.material);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

/**
 * Fits `camera` and `controls` to the plate bounding box using the tighter of
 * vertical and horizontal FOV with ~14% margin so all 4 corners stay within |NDC| <= 0.95.
 */
function fitCameraToPlate(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  config: PlateConfig,
  preset: "top" | "iso",
) {
  const w = config.plateWidthMm;
  const d = config.plateDepthMm;
  const h = config.plateThicknessMm + 2;
  const target = new THREE.Vector3(w / 2, d / 2, config.plateThicknessMm / 2);

  const dir =
    preset === "top"
      ? new THREE.Vector3(0, 0, 1)
      : new THREE.Vector3(0, -0.65, 0.78).normalize();
  const worldUp =
    preset === "top" ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);

  const right = new THREE.Vector3().crossVectors(worldUp, dir).normalize();
  const camUp = new THREE.Vector3().crossVectors(dir, right).normalize();

  let maxRight = 0;
  let maxUp = 0;
  let maxForward = 0;
  const corner = new THREE.Vector3();

  for (const x of [0, w]) {
    for (const y of [0, d]) {
      for (const z of [0, h]) {
        corner.set(x - target.x, y - target.y, z - target.z);
        maxRight = Math.max(maxRight, Math.abs(corner.dot(right)));
        maxUp = Math.max(maxUp, Math.abs(corner.dot(camUp)));
        maxForward = Math.max(maxForward, corner.dot(dir));
      }
    }
  }

  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const tanH = tanV * Math.max(0.25, camera.aspect);
  const dist = Math.max(maxUp / tanV, maxRight / tanH) * 1.14 + maxForward;

  camera.position.copy(target).addScaledVector(dir, dist);
  camera.up.copy(worldUp);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  controls.target.copy(target);
  controls.update();
}

export function TactileViewport({
  compiledGroupRef,
  compileVersion,
  plateConfig,
  issues,
  report,
  focusTarget,
  resetSignal,
  unsupportedReason,
}: TactileViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const plateHolderRef = useRef<THREE.Group | null>(null);
  const markerHolderRef = useRef<THREE.Group | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const presetRef = useRef<"top" | "iso">("iso");
  const configRef = useRef<PlateConfig>(plateConfig);

  useEffect(() => {
    configRef.current = plateConfig;
  }, [plateConfig]);

  const [wireframe, setWireframe] = useState(false);

  const applyPreset = useCallback((preset: "top" | "iso") => {
    presetRef.current = preset;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    fitCameraToPlate(camera, controls, configRef.current, preset);
  }, []);

  // Initialize Three.js scene once on mount.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 560;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafc);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 2000);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controlsRef.current = controls;

    const ambient = new THREE.AmbientLight(0xffffff, 0.72);
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.9);
    keyLight.position.set(90, -70, 170);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.35);
    fillLight.position.set(-80, 140, 80);
    scene.add(ambient, keyLight, fillLight);

    const plateHolder = new THREE.Group();
    const markerHolder = new THREE.Group();
    plateHolderRef.current = plateHolder;
    markerHolderRef.current = markerHolder;
    scene.add(plateHolder, markerHolder);

    fitCameraToPlate(camera, controls, configRef.current, presetRef.current);

    if (process.env.NODE_ENV !== "production") {
      (
        window as unknown as {
          __reliefGetPlateNdc?: () => { maxAbsX: number; maxAbsY: number };
        }
      ).__reliefGetPlateNdc = () => {
        const cfg = configRef.current;
        camera.updateMatrixWorld(true);
        const pts = [
          new THREE.Vector3(0, 0, cfg.plateThicknessMm),
          new THREE.Vector3(cfg.plateWidthMm, 0, cfg.plateThicknessMm),
          new THREE.Vector3(cfg.plateWidthMm, cfg.plateDepthMm, cfg.plateThicknessMm),
          new THREE.Vector3(0, cfg.plateDepthMm, cfg.plateThicknessMm),
        ];
        let maxAbsX = 0;
        let maxAbsY = 0;
        for (const p of pts) {
          p.project(camera);
          maxAbsX = Math.max(maxAbsX, Math.abs(p.x));
          maxAbsY = Math.max(maxAbsY, Math.abs(p.y));
        }
        return { maxAbsX, maxAbsY };
      };
    }

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const nextW = container.clientWidth || 720;
      const nextH = container.clientHeight || 560;
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
      fitCameraToPlate(camera, controls, configRef.current, presetRef.current);
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      if (process.env.NODE_ENV !== "production") {
        delete (window as unknown as { __reliefGetPlateNdc?: unknown }).__reliefGetPlateNdc;
      }
      disposeObjectTree(plateHolder);
      disposeObjectTree(markerHolder);
      if (gridRef.current) {
        gridRef.current.geometry.dispose();
        if (Array.isArray(gridRef.current.material)) {
          gridRef.current.material.forEach((m) => m.dispose());
        } else {
          gridRef.current.material.dispose();
        }
      }
      controls.dispose();
      renderer.dispose();
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      plateHolderRef.current = null;
      markerHolderRef.current = null;
      gridRef.current = null;
    };
  }, []);

  // Refit camera whenever plate dimensions change (e.g. after Auto-Space).
  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    fitCameraToPlate(camera, controls, plateConfig, presetRef.current);
  }, [plateConfig]);

  // Update engineering grid and compiled plate meshes when compiledGroup or dimensions change.
  useEffect(() => {
    const scene = sceneRef.current;
    const plateHolder = plateHolderRef.current;
    if (!scene || !plateHolder) return;

    while (plateHolder.children.length > 0) {
      const child = plateHolder.children[0];
      plateHolder.remove(child);
      disposeObjectTree(child);
    }

    if (gridRef.current) {
      scene.remove(gridRef.current);
      gridRef.current.geometry.dispose();
      if (Array.isArray(gridRef.current.material)) {
        gridRef.current.material.forEach((m) => m.dispose());
      } else {
        gridRef.current.material.dispose();
      }
      gridRef.current = null;
    }

    const gridSize = Math.max(260, Math.ceil(plateConfig.plateWidthMm / 20) * 20 + 60);
    const grid = new THREE.GridHelper(gridSize, gridSize / 10, 0xcbd5e1, 0xe2e8f0);
    grid.rotation.x = Math.PI / 2;
    grid.position.set(plateConfig.plateWidthMm / 2, plateConfig.plateDepthMm / 2, -0.05);
    scene.add(grid);
    gridRef.current = grid;

    const compiledGroup = compiledGroupRef.current;
    if (compiledGroup) {
      compiledGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.material && !Array.isArray(mesh.material)) {
          (mesh.material as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      });
      plateHolder.add(compiledGroup);
    }
  }, [compiledGroupRef, compileVersion, plateConfig.plateWidthMm, plateConfig.plateDepthMm, wireframe]);

  // Update red collision markers when issues change.
  useEffect(() => {
    const markerHolder = markerHolderRef.current;
    if (!markerHolder) return;

    while (markerHolder.children.length > 0) {
      const child = markerHolder.children[0];
      markerHolder.remove(child);
      disposeObjectTree(child);
    }

    if (issues.length === 0) return;

    const markerGeo = new THREE.SphereGeometry(2.1, 12, 10);
    const ringGeo = new THREE.RingGeometry(2.6, 3.6, 20);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    issues.forEach((issue, idx) => {
      const z = Math.max(issue.positionMm.zMm, plateConfig.plateThicknessMm) + 2.5;
      const sphere = new THREE.Mesh(markerGeo, markerMat);
      sphere.name = `collision-marker-${idx}`;
      sphere.position.set(issue.positionMm.xMm, issue.positionMm.yMm, z);
      markerHolder.add(sphere);

      const ring = new THREE.Mesh(ringGeo, markerMat);
      ring.position.set(issue.positionMm.xMm, issue.positionMm.yMm, plateConfig.plateThicknessMm + 0.15);
      markerHolder.add(ring);
    });
  }, [issues, plateConfig.plateThicknessMm]);

  // Focus camera on clicked conflict.
  useEffect(() => {
    if (!focusTarget) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    controls.target.set(focusTarget.xMm, focusTarget.yMm, focusTarget.zMm);
    camera.position.set(focusTarget.xMm, focusTarget.yMm - 40, 60);
    camera.up.set(0, 0, 1);
    controls.update();
  }, [focusTarget]);

  // Keyboard 'R' camera reset.
  useEffect(() => {
    if (resetSignal === 0) return;
    applyPreset("iso");
  }, [resetSignal, applyPreset]);

  return (
    <section
      aria-label="3D tactile plate viewport"
      className="relative flex h-[380px] flex-col overflow-hidden bg-slate-50 lg:h-full lg:flex-1"
    >
      {/* Floating Camera Controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1 border border-border bg-card/95 p-1">
        <button
          type="button"
          onClick={() => applyPreset("top")}
          className="inline-flex items-center gap-1 border border-transparent px-2 py-1 text-xs font-medium text-slate-900 hover:border-border hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-slate-950"
        >
          <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Top</span>
        </button>
        <button
          type="button"
          onClick={() => applyPreset("iso")}
          className="inline-flex items-center gap-1 border border-transparent px-2 py-1 text-xs font-medium text-slate-900 hover:border-border hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-slate-950"
        >
          <Box className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Iso</span>
        </button>
        <button
          type="button"
          aria-pressed={wireframe}
          onClick={() => setWireframe((w) => !w)}
          className={`inline-flex items-center gap-1 border px-2 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-slate-950 ${
            wireframe
              ? "border-slate-950 bg-slate-950 text-white"
              : "border-transparent text-slate-900 hover:border-border hover:bg-slate-100"
          }`}
        >
          <Grid3x3 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Wireframe</span>
        </button>
        <button
          type="button"
          onClick={() => applyPreset("iso")}
          aria-label="Reset camera (R)"
          className="inline-flex items-center gap-1 border border-transparent px-2 py-1 text-xs font-medium text-slate-900 hover:border-border hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-slate-950"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <kbd className="font-mono text-[10px]">R</kbd>
        </button>
      </div>

      {/* HUD: Physical Plate Dimensions & Latency */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-2 border border-border bg-card/95 px-2.5 py-1.5 font-mono text-[11px] text-slate-950">
        <span>
          {plateConfig.plateWidthMm.toLocaleString("en-US")} ×{" "}
          {plateConfig.plateDepthMm.toLocaleString("en-US")} ×{" "}
          {plateConfig.plateThicknessMm.toLocaleString("en-US")} mm
        </span>
        {report && (
          <>
            <span aria-hidden="true" className="text-slate-400">
              |
            </span>
            <span>{report.compileTimeMs.toFixed(1)} ms</span>
            <span aria-hidden="true" className="text-slate-400">
              |
            </span>
            <span>{report.mesh.triangleCount.toLocaleString("en-US")} tris</span>
          </>
        )}
        {issues.length > 0 && (
          <>
            <span aria-hidden="true" className="text-slate-400">
              |
            </span>
            <span className="font-semibold text-[#991B1B]">
              {issues.length.toLocaleString("en-US")} conflict{issues.length === 1 ? "" : "s"}
            </span>
          </>
        )}
      </div>

      {unsupportedReason && (
        <div className="pointer-events-none absolute top-3 left-3 z-10 max-w-sm border border-[#EF4444] bg-[#FEE2E2] px-3 py-2 text-xs text-[#7F1D1D]">
          {unsupportedReason}
        </div>
      )}

      <div
        ref={containerRef}
        data-testid="tactile-viewport"
        className="h-full w-full flex-1"
      />
    </section>
  );
}
