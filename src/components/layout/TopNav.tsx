"use client";

import { Boxes, Contrast, GitBranch, Layers, TableProperties } from "lucide-react";

export type NavTab = "workspace" | "benchmark" | "architecture";

interface TopNavProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
}

export function TopNav({
  activeTab,
  onTabChange,
  highContrast,
  onToggleHighContrast,
}: TopNavProps) {
  const tabs: Array<{ id: NavTab; label: string; icon: typeof Boxes }> = [
    { id: "workspace", label: "Workspace", icon: Boxes },
    { id: "benchmark", label: "Benchmark (8)", icon: TableProperties },
    { id: "architecture", label: "Architecture", icon: Layers },
  ];

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-card px-4">
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-flex h-6 w-6 items-center justify-center border border-slate-900 bg-slate-900 font-mono text-xs font-bold text-white"
          >
            R
          </span>
          <span className="text-sm font-semibold tracking-tight text-slate-950">
            Relief
          </span>
        </div>

        <nav aria-label="Primary views" role="tablist" className="flex items-center gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950 ${
                  selected
                    ? "border-slate-950 bg-slate-950 text-white"
                    : "border-transparent text-slate-800 hover:border-border hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-pressed={highContrast}
          onClick={onToggleHighContrast}
          className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950 ${
            highContrast
              ? "border-slate-950 bg-slate-950 text-white"
              : "border-border bg-card text-slate-900 hover:bg-slate-100"
          }`}
        >
          <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
          <span>High Contrast</span>
        </button>

        <a
          href="https://github.com/tacybanana/Relief"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 border border-border bg-card px-2.5 py-1.5 font-mono text-xs text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950"
        >
          <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">tacybanana/Relief</span>
        </a>
      </div>
    </header>
  );
}
