"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { autoSpace, type AutoSpaceResult } from "@/lib/compiler/autoSpacer";
import { compileChart, type CompileChartResult } from "@/lib/compiler/chartGeometry";
import { DEFAULT_PLATE_CONFIG } from "@/lib/compiler/plateConfig";
import { downloadStl, exportGroupToStl } from "@/lib/compiler/stlExporter";
import { validateChart } from "@/lib/validator/clarityValidator";
import type { ChartSemanticData, PlateConfig, ValidationReport } from "@/types/tactile";

type SampleKey = "bar" | "line" | "scatter" | "dense";

const SAMPLES: Record<SampleKey, ChartSemanticData> = {
  bar: {
    chartType: "bar",
    title: "Planet Gravity",
    xAxisLabel: "Planet",
    yAxisLabel: "m/s2",
    dataPoints: [
      { label: "Mer", x: 1, y: 3.7 },
      { label: "Ven", x: 2, y: 8.9 },
      { label: "Ear", x: 3, y: 9.8 },
      { label: "Mar", x: 4, y: 3.7 },
      { label: "Jup", x: 5, y: 24.8 },
    ],
    confidence: 1,
    audioScript: "Bar chart of surface gravity for five planets.",
  },
  line: {
    chartType: "line",
    title: "Velocity vs Time",
    xAxisLabel: "Time s",
    yAxisLabel: "m/s",
    dataPoints: [
      { x: 0, y: 0 },
      { x: 2, y: 4.5 },
      { x: 4, y: 3.2 },
      { x: 6, y: 9.8 },
      { x: 8, y: 12.1 },
    ],
    confidence: 1,
    audioScript: "Line chart of velocity over time.",
  },
  scatter: {
    chartType: "scatter",
    title: "Height vs Mass",
    xAxisLabel: "Mass kg",
    yAxisLabel: "Height cm",
    dataPoints: [
      { x: 45, y: 152 },
      { x: 58, y: 165 },
      { x: 64, y: 171 },
      { x: 75, y: 179 },
      { x: 88, y: 185 },
    ],
    confidence: 1,
    audioScript: "Scatter plot of height versus mass.",
  },
  dense: {
    chartType: "bar",
    title: "Monthly Output",
    xAxisLabel: "Month",
    yAxisLabel: "kW",
    dataPoints: Array.from({ length: 12 }, (_, i) => ({
      label: String.fromCharCode(97 + i),
      x: i + 1,
      y: 10 + ((i * 7) % 20),
    })),
    confidence: 1,
    audioScript: "Dense 12-month bar chart.",
  },
};

export default function DevStlTestPage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const compiledRef = useRef<CompileChartResult | null>(null);
  const [sampleKey, setSampleKey] = useState<SampleKey>("bar");
  const [autoSpaced, setAutoSpaced] = useState<AutoSpaceResult | null>(null);
  const [activeConfig, setActiveConfig] = useState<PlateConfig>(DEFAULT_PLATE_CONFIG);
  const [report, setReport] = useState<ValidationReport | null>(null);
  const [elementCount, setElementCount] = useState<number>(0);

  const selectSample = (key: SampleKey) => {
    setSampleKey(key);
    setAutoSpaced(null);
    setActiveConfig(DEFAULT_PLATE_CONFIG);
  };

  const handleAutoSpace = () => {
    const res = autoSpace(SAMPLES[sampleKey], DEFAULT_PLATE_CONFIG);
    setAutoSpaced(res);
    setActiveConfig(res.config);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const compiled =
      autoSpaced?.compileResult ?? compileChart(SAMPLES[sampleKey], DEFAULT_PLATE_CONFIG);
    const cfg = autoSpaced?.config ?? DEFAULT_PLATE_CONFIG;
    const validation = autoSpaced?.report ?? validateChart(compiled, cfg);

    compiledRef.current = compiled;
    setElementCount(compiled.elements.length);
    setReport(validation);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafc);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
    const cx = cfg.plateWidthMm / 2;
    const cy = cfg.plateDepthMm / 2;
    camera.position.set(cx, cy, Math.max(185, cfg.plateWidthMm * 1.1));
    camera.up.set(0, 1, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(cx, cy, 2);
    controls.enableDamping = true;
    controls.update();

    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(80, -60, 160);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.35);
    fillLight.position.set(-80, 140, 80);
    scene.add(ambient, dirLight, fillLight);

    const grid = new THREE.GridHelper(260, 26, 0xcbd5e1, 0xe2e8f0);
    grid.rotation.x = Math.PI / 2;
    grid.position.set(cx, cy, -0.05);
    scene.add(grid);
    scene.add(compiled.group);

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const nextW = container.clientWidth || 800;
      const nextH = container.clientHeight || 520;
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      renderer.dispose();
      scene.remove(compiled.group);
      compiledRef.current = null;
    };
  }, [sampleKey, autoSpaced]);

  const handleDownload = () => {
    const compiled =
      compiledRef.current ?? compileChart(SAMPLES[sampleKey], activeConfig);
    const stlBuffer = exportGroupToStl(compiled.group);
    downloadStl(stlBuffer, `relief-phase2-${sampleKey}.stl`);
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-4 p-6 font-mono text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 pb-3">
        <div>
          <h1 className="text-base font-semibold">Relief /dev/stl — Phase 2 Verification</h1>
          <p className="text-xs text-slate-600">
            Plate: {activeConfig.plateWidthMm} × {activeConfig.plateDepthMm} ×{" "}
            {activeConfig.plateThicknessMm} mm | Elements: {elementCount} | Status:{" "}
            <span
              className={
                report?.status === "PASS"
                  ? "font-bold text-emerald-700"
                  : "font-bold text-red-600"
              }
            >
              {report?.status ?? "..."}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["bar", "line", "scatter", "dense"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => selectSample(key)}
              className={`border px-3 py-2 text-xs font-medium uppercase ${
                sampleKey === key
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
              }`}
            >
              {key}
            </button>
          ))}
          <button
            type="button"
            onClick={handleAutoSpace}
            className="border border-amber-700 bg-amber-600 px-3 py-2 text-xs font-medium text-white hover:bg-amber-500"
          >
            Auto-Space & Re-Validate
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="border border-emerald-700 bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-600"
          >
            Download .STL
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        data-testid="stl-viewport"
        className="h-[520px] w-full border border-slate-300 bg-slate-50"
      />

      <pre className="max-h-72 overflow-auto border border-slate-300 bg-slate-50 p-3 text-xs">
        {JSON.stringify(
          {
            chartType: SAMPLES[sampleKey].chartType,
            status: report?.status ?? null,
            issueCount: report?.clarityIssues.length ?? 0,
            issues: report?.clarityIssues.map((i) => ({
              id: i.id,
              kind: i.kind,
              measuredGapMm: i.measuredGapMm,
              requiredGapMm: i.requiredGapMm,
              positionMm: i.positionMm,
            })),
            mesh: report?.mesh ?? null,
            autoSpace: autoSpaced
              ? {
                  summary: autoSpaced.summary,
                  dataChanged: autoSpaced.dataChanged,
                  finalPlateMm: autoSpaced.finalPlateMm,
                  steps: autoSpaced.steps,
                }
              : null,
          },
          null,
          2,
        )}
      </pre>
    </main>
  );
}
