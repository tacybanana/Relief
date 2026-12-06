"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type * as THREE from "three";
import { ArchitectureView } from "@/components/architecture/ArchitectureView";
import { BenchmarkTable } from "@/components/benchmark/BenchmarkTable";
import { TopNav, type NavTab } from "@/components/layout/TopNav";
import { InputPanel } from "@/components/workspace/InputPanel";
import { InspectorPanel, type AutoSpaceSummary } from "@/components/workspace/InspectorPanel";
import { TactileViewport, type CameraFocusTarget } from "@/components/workspace/TactileViewport";
import { BENCHMARK_GROUND_TRUTH } from "@/data/benchmarkGroundTruth";
import { WORKSPACE_SAMPLES, type SampleFixture } from "@/data/samples";
import { autoSpace } from "@/lib/compiler/autoSpacer";
import { compileChart } from "@/lib/compiler/chartGeometry";
import { DEFAULT_PLATE_CONFIG } from "@/lib/compiler/plateConfig";
import { downloadStl, exportGroupToStl } from "@/lib/compiler/stlExporter";
import { validateChart } from "@/lib/validator/clarityValidator";
import type { ChartSemanticData, PlateConfig, ValidationReport } from "@/types/tactile";

const HIGH_CONTRAST_KEY = "relief-high-contrast";
const HIGH_CONTRAST_EVENT = "relief-high-contrast-change";

function subscribeHighContrast(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(HIGH_CONTRAST_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(HIGH_CONTRAST_EVENT, callback);
  };
}

function getHighContrastSnapshot(): boolean {
  try {
    return window.localStorage.getItem(HIGH_CONTRAST_KEY) === "true";
  } catch {
    return false;
  }
}

export function WorkspaceView() {
  const [activeTab, setActiveTab] = useState<NavTab>("workspace");
  const highContrast = useSyncExternalStore(
    subscribeHighContrast,
    getHighContrastSnapshot,
    () => false,
  );

  const [activeSampleId, setActiveSampleId] = useState<string | null>(WORKSPACE_SAMPLES[0].id);
  const [chartData, setChartData] = useState<ChartSemanticData>(WORKSPACE_SAMPLES[0].data);
  const [dataRevision, setDataRevision] = useState(0);
  const [plateConfig, setPlateConfig] = useState<PlateConfig>(DEFAULT_PLATE_CONFIG);
  const [extractionTimeMs, setExtractionTimeMs] = useState<number | null>(null);
  const [extractionProvider, setExtractionProvider] = useState<"primary" | "fallback" | null>(null);

  const compiledGroupRef = useRef<THREE.Group | null>(null);
  const [compileVersion, setCompileVersion] = useState(0);
  const [report, setReport] = useState<ValidationReport | null>(null);
  const [unsupportedChars, setUnsupportedChars] = useState<string[]>([]);
  const [autoSpaceResult, setAutoSpaceResult] = useState<AutoSpaceSummary | null>(null);
  const [plateResetNotice, setPlateResetNotice] = useState<string | null>(null);

  const [focusTarget, setFocusTarget] = useState<CameraFocusTarget | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [audioPlaying, setAudioPlaying] = useState(false);

  // Sync High-Contrast attribute on <html> when preference changes.
  useEffect(() => {
    document.documentElement.dataset.highContrast = highContrast ? "true" : "false";
  }, [highContrast]);

  const toggleHighContrast = useCallback(() => {
    const next = !getHighContrastSnapshot();
    try {
      window.localStorage.setItem(HIGH_CONTRAST_KEY, String(next));
    } catch {
      // Ignore storage errors.
    }
    window.dispatchEvent(new Event(HIGH_CONTRAST_EVENT));
  }, []);

  // Debounced deterministic compile + validate off the React render path.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const compiled = compileChart(chartData, plateConfig);
      const nextReport = validateChart(compiled, plateConfig);
      compiledGroupRef.current = compiled.group;
      setReport(nextReport);
      setUnsupportedChars(compiled.unsupportedChars);
      setCompileVersion((v) => v + 1);
    }, 150);

    return () => window.clearTimeout(timer);
  }, [chartData, plateConfig]);

  const stopAudio = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setAudioPlaying(false);
  }, []);

  const toggleAudio = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (audioPlaying) {
      stopAudio();
      return;
    }
    const text = chartData.audioScript.trim();
    if (!text) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.onend = () => setAudioPlaying(false);
    utterance.onerror = () => setAudioPlaying(false);
    setAudioPlaying(true);
    window.speechSynthesis.speak(utterance);
  }, [audioPlaying, chartData.audioScript, stopAudio]);

  useEffect(() => () => stopAudio(), [stopAudio]);

  const handleSelectSample = useCallback(
    (sample: SampleFixture) => {
      stopAudio();
      setActiveSampleId(sample.id);
      setChartData(sample.data);
      setDataRevision((r) => r + 1);
      setPlateConfig(DEFAULT_PLATE_CONFIG);
      setExtractionTimeMs(null);
      setExtractionProvider(null);
      setAutoSpaceResult(null);
      setPlateResetNotice(null);
    },
    [stopAudio],
  );

  const handleChartExtracted = useCallback(
    (data: ChartSemanticData, ms: number, provider?: "primary" | "fallback") => {
      stopAudio();
      setActiveSampleId(null);
      setChartData(data);
      setDataRevision((r) => r + 1);
      setPlateConfig(DEFAULT_PLATE_CONFIG);
      setExtractionTimeMs(ms);
      setExtractionProvider(provider ?? null);
      setAutoSpaceResult(null);
      setPlateResetNotice(null);
    },
    [stopAudio],
  );

  const handleChangeChartData = useCallback(
    (next: ChartSemanticData) => {
      const wasAutoSpaced =
        autoSpaceResult !== null ||
        plateConfig.plateWidthMm !== DEFAULT_PLATE_CONFIG.plateWidthMm ||
        plateConfig.plateDepthMm !== DEFAULT_PLATE_CONFIG.plateDepthMm;
      setActiveSampleId(null);
      setChartData(next);
      // Reset any Auto-Space plate expansion when the user manually edits table data.
      setPlateConfig(DEFAULT_PLATE_CONFIG);
      setAutoSpaceResult(null);
      setPlateResetNotice(
        wasAutoSpaced
          ? `Plate reset to ${DEFAULT_PLATE_CONFIG.plateWidthMm} x ${DEFAULT_PLATE_CONFIG.plateDepthMm} mm after edit; run Auto-Space again`
          : null,
      );
    },
    [autoSpaceResult, plateConfig.plateDepthMm, plateConfig.plateWidthMm],
  );

  const handleAutoSpace = useCallback(() => {
    const res = autoSpace(chartData, plateConfig);
    compiledGroupRef.current = res.compileResult.group;
    setChartData(res.data);
    setDataRevision((r) => r + 1);
    setPlateConfig(res.config);
    setReport(res.report);
    setUnsupportedChars(res.compileResult.unsupportedChars);
    setAutoSpaceResult({
      summary: res.summary,
      dataChanged: res.dataChanged,
      bedWarning: res.bedWarning,
      finalPlateMm: res.finalPlateMm,
      steps: res.steps,
    });
    setPlateResetNotice(null);
    setCompileVersion((v) => v + 1);
  }, [chartData, plateConfig]);

  const handleLoadBenchmarkCase = useCallback(
    (file: string) => {
      const entry = BENCHMARK_GROUND_TRUTH.find((item) => item.file === file);
      if (!entry) return;
      stopAudio();
      setActiveSampleId(null);
      setChartData(entry.groundTruth);
      setDataRevision((r) => r + 1);
      setPlateConfig(DEFAULT_PLATE_CONFIG);
      setExtractionTimeMs(null);
      setAutoSpaceResult(null);
      setPlateResetNotice(null);
      setActiveTab("workspace");
    },
    [stopAudio],
  );

  const handleDownloadStl = useCallback(() => {
    if (chartData.chartType === "unsupported" || report?.status !== "PASS") return;
    const group =
      compiledGroupRef.current ?? compileChart(chartData, plateConfig).group;
    const buffer = exportGroupToStl(group);
    const slug =
      chartData.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "plate";
    downloadStl(buffer, `relief-${slug}.stl`);
  }, [chartData, plateConfig, report?.status]);

  const handleFocusIssue = useCallback(
    (positionMm: { xMm: number; yMm: number; zMm: number }) => {
      setFocusTarget((prev) => ({
        ...positionMm,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [],
  );

  // Global keyboard shortcuts: 1-4 samples, R reset camera, Space audio toggle.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (event.key >= "1" && event.key <= "4") {
        const sample = WORKSPACE_SAMPLES[Number(event.key) - 1];
        if (sample) {
          event.preventDefault();
          handleSelectSample(sample);
        }
        return;
      }

      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        setResetSignal((s) => s + 1);
        return;
      }

      if (event.code === "Space") {
        if (tag === "BUTTON" || tag === "A") return;
        event.preventDefault();
        toggleAudio();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSelectSample, toggleAudio]);

  return (
    <div
      className={`flex min-h-screen flex-col overflow-x-hidden bg-background text-foreground ${
        activeTab === "workspace" ? "lg:h-screen lg:overflow-hidden" : ""
      }`}
    >
      <TopNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        highContrast={highContrast}
        onToggleHighContrast={toggleHighContrast}
      />

      {activeTab === "workspace" ? (
        <main
          id="panel-workspace"
          role="tabpanel"
          aria-labelledby="tab-workspace"
          className="grid flex-1 grid-cols-1 lg:grid-cols-[26%_48%_26%] lg:overflow-hidden"
        >
          <InputPanel
            chartData={chartData}
            dataRevision={dataRevision}
            activeSampleId={activeSampleId}
            extractionTimeMs={extractionTimeMs}
            extractionProvider={extractionProvider}
            onSelectSample={handleSelectSample}
            onChartExtracted={handleChartExtracted}
            onChangeChartData={handleChangeChartData}
          />
          <TactileViewport
            compiledGroupRef={compiledGroupRef}
            compileVersion={compileVersion}
            plateConfig={plateConfig}
            issues={chartData.chartType === "unsupported" ? [] : (report?.clarityIssues ?? [])}
            report={report}
            focusTarget={focusTarget}
            resetSignal={resetSignal}
            unsupportedReason={
              chartData.chartType === "unsupported"
                ? chartData.unsupportedReason ?? "Unsupported diagram type."
                : undefined
            }
          />
          <InspectorPanel
            chartData={chartData}
            report={report}
            unsupportedChars={unsupportedChars}
            autoSpaceResult={autoSpaceResult}
            plateResetNotice={plateResetNotice}
            audioPlaying={audioPlaying}
            onToggleAudio={toggleAudio}
            onAutoSpace={handleAutoSpace}
            onDownloadStl={handleDownloadStl}
            onFocusIssue={handleFocusIssue}
          />
        </main>
      ) : activeTab === "benchmark" ? (
        <main
          id="panel-benchmark"
          role="tabpanel"
          aria-labelledby="tab-benchmark"
          className="mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 sm:p-6"
        >
          <BenchmarkTable onLoadInWorkspace={handleLoadBenchmarkCase} />
        </main>
      ) : (
        <main
          id="panel-architecture"
          role="tabpanel"
          aria-labelledby="tab-architecture"
          className="mx-auto flex w-full max-w-6xl flex-1 flex-col p-4 sm:p-6"
        >
          <ArchitectureView />
        </main>
      )}
    </div>
  );
}
