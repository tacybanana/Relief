#!/usr/bin/env python3
"""Generate the 8 benchmark sample images in public/samples/.

Everything here is programmatic and deterministic (fixed seed, no randomness,
no downloaded assets), so the images carry no licensing risk. The matching
ground truth lives in src/data/benchmarkGroundTruth.ts; keep the two in sync.

Run from the repository root with matplotlib available:

    python scripts/samples/generate_samples.py

If matplotlib is missing, use a throwaway venv OUTSIDE the repo (never add
Python to package.json):

    python -m venv "$TEMP/relief-samples-venv"
    "$TEMP/relief-samples-venv/Scripts/python.exe" -m pip install matplotlib
    "$TEMP/relief-samples-venv/Scripts/python.exe" scripts/samples/generate_samples.py

Each PNG is 1200x800 or smaller, white background, < 300 KB.
"""

import math
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Circle, Ellipse

SEED = 20240601
DPI = 150
FIGSIZE = (8, 5.2)
OUT_DIR = Path(__file__).resolve().parents[2] / "public" / "samples"

DATA_COLOR = "#3b6ea5"
DATA_EDGE = "#1f2d3d"
GRID_COLOR = "#d5d5d5"


def save(fig: plt.Figure, name: str) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / name
    fig.savefig(path, dpi=DPI, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    print(f"wrote {path.name} ({path.stat().st_size} bytes)")


def style_chart(ax, xlabel: str, ylabel: str, title: str) -> None:
    ax.set_xlabel(xlabel, fontsize=11)
    ax.set_ylabel(ylabel, fontsize=11)
    ax.set_title(title, fontsize=13)
    ax.grid(True, color=GRID_COLOR, linewidth=0.6)
    ax.set_axisbelow(True)
    for spine in ax.spines.values():
        spine.set_color("#333333")
        spine.set_linewidth(0.8)


def clean_bar_5() -> None:
    categories = ["A", "B", "C", "D", "E"]
    values = [120, 180, 150, 210, 170]
    fig, ax = plt.subplots(figsize=FIGSIZE)
    ax.bar(categories, values, color=DATA_COLOR, edgecolor=DATA_EDGE, linewidth=0.8)
    style_chart(ax, "Category", "Rainfall (mm)", "Annual Rainfall by Category")
    ax.set_ylim(0, 240)
    save(fig, "clean-bar-5.png")


def bar_8_long_labels() -> None:
    categories = [
        "Northern Region",
        "Southern Region",
        "Eastern Region",
        "Western Region",
        "Central Region",
        "Coastal Region",
        "Mountain Region",
        "Desert Region",
    ]
    values = [42, 58, 51, 47, 66, 39, 44, 61]
    fig, ax = plt.subplots(figsize=FIGSIZE)
    ax.bar(categories, values, color=DATA_COLOR, edgecolor=DATA_EDGE, linewidth=0.8)
    style_chart(ax, "Region", "Sales (units)", "Regional Sales by Area")
    ax.set_ylim(0, 75)
    plt.setp(ax.get_xticklabels(), rotation=30, ha="right", fontsize=8)
    save(fig, "bar-8-long-labels.png")


def line_time_series() -> None:
    months = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ]
    values = [4, 6, 9, 14, 18, 22, 25, 24, 20, 15, 9, 5]
    fig, ax = plt.subplots(figsize=FIGSIZE)
    ax.plot(range(1, 13), values, marker="o", markersize=4, linewidth=1.8, color=DATA_COLOR)
    style_chart(ax, "Month", "Temperature (C)", "Monthly Average Temperature")
    ax.set_xticks(range(1, 13))
    ax.set_xticklabels(months, fontsize=8)
    ax.set_ylim(0, 28)
    save(fig, "line-time-series.png")


def dense_collision_line() -> None:
    n = 80
    xs = list(range(n))
    ys = [math.sin(i / 10.0) * 8 + (0.15 if i % 2 == 0 else -0.15) for i in xs]
    fig, ax = plt.subplots(figsize=FIGSIZE)
    ax.plot(xs, ys, marker="o", markersize=2.2, linewidth=1.2, color=DATA_COLOR)
    style_chart(ax, "Sample", "Voltage (V)", "Dense Sensor Signal")
    ax.set_ylim(-10, 10)
    save(fig, "dense-collision-line.png")


def quadratic() -> None:
    xs = list(range(0, 11))
    ys = [x * x for x in xs]
    fig, ax = plt.subplots(figsize=FIGSIZE)
    ax.scatter(xs, ys, s=36, color=DATA_COLOR, edgecolors=DATA_EDGE, linewidths=0.7)
    style_chart(ax, "x", "y", "Quadratic y = x squared")
    ax.set_xlim(-0.5, 10.5)
    ax.set_ylim(0, 105)
    save(fig, "quadratic.png")


def scatter_cluster() -> None:
    points = [
        (1.0, 2.0), (1.1, 2.1), (1.2, 2.0),
        (4.0, 5.0), (4.2, 5.1),
        (7.0, 3.2), (8.0, 8.0), (9.0, 2.5),
    ]
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    fig, ax = plt.subplots(figsize=FIGSIZE)
    ax.scatter(xs, ys, s=42, color=DATA_COLOR, edgecolors=DATA_EDGE, linewidths=0.7)
    style_chart(ax, "x", "y", "Scatter With Cluster")
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 9)
    save(fig, "scatter-cluster.png")


def stress_30_bar() -> None:
    categories = [str(i + 1) for i in range(30)]
    values = [5 + ((i * 7) % 20) for i in range(30)]
    fig, ax = plt.subplots(figsize=FIGSIZE)
    ax.bar(categories, values, color=DATA_COLOR, edgecolor=DATA_EDGE, linewidth=0.5)
    style_chart(ax, "Series", "Value", "Thirty Series Stress Test")
    ax.set_ylim(0, 26)
    plt.setp(ax.get_xticklabels(), rotation=90, fontsize=6)
    save(fig, "stress-30-bar.png")


def cell_diagram() -> None:
    fig, ax = plt.subplots(figsize=FIGSIZE)
    ax.set_aspect("equal")
    ax.axis("off")
    ax.set_title("Eukaryotic Cell", fontsize=13)

    ax.add_patch(Circle((0, 0), 1.0, facecolor="#eaf2fb", edgecolor="#2f4f6f", linewidth=2.2))
    ax.add_patch(Circle((-0.12, 0.08), 0.3, facecolor="#c9d8ef", edgecolor="#2f4f6f", linewidth=1.6))
    ax.add_patch(Ellipse((0.48, 0.32), 0.34, 0.16, angle=25, facecolor="#f3d9c6", edgecolor="#7a5230", linewidth=1.2))
    ax.add_patch(Ellipse((0.42, -0.42), 0.3, 0.14, angle=-30, facecolor="#f3d9c6", edgecolor="#7a5230", linewidth=1.2))

    ax.text(0.0, 1.14, "Cell membrane", ha="center", fontsize=9)
    ax.text(-0.12, 0.06, "Nucleus", ha="center", va="center", fontsize=9)
    ax.text(0.48, 0.32, "Mito", ha="center", va="center", fontsize=7)
    ax.text(0.42, -0.42, "Mito", ha="center", va="center", fontsize=7)
    ax.set_xlim(-1.25, 1.3)
    ax.set_ylim(-1.15, 1.25)
    save(fig, "cell-diagram.png")


def main() -> None:
    print(f"seed={SEED} dpi={DPI}")
    clean_bar_5()
    bar_8_long_labels()
    line_time_series()
    dense_collision_line()
    quadratic()
    scatter_cluster()
    stress_30_bar()
    cell_diagram()


if __name__ == "__main__":
    main()
