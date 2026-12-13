"""Draw the report figure from notes/result-v2.md (summary report written by the measuring code).

Run from this experiment folder:  python code/make_report_figures.py
Writes figures/report_medians.pdf: 12-month median time per question and store for seed 3 (the clean run),
with the spread over seeds 1-3 as a thin line, on a log scale, with the 50 ms day budget marked.
"""
import re
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
STORES = [("A - events table", "#4C72B0"), ("B - SQLite graph", "#DD8452"), ("C - Neo4j", "#55A868")]


def medians():
    text = (ROOT / "notes" / "result-v2.md").read_text(encoding="utf-8")
    section = text.split("## 3.", 1)[1].split("\n## ", 1)[0]
    rows = []
    for line in section.splitlines():
        if not line.startswith("| ") or line.startswith("| Question") or line.startswith("|---"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        seeds = [[float(v) for v in re.match(r"([\d.]+) / ([\d.]+) / ([\d.]+)", c).groups()] for c in cells[1:4]]
        rows.append((cells[0], seeds))
    return rows


def main():
    rows = medians()
    assert len(rows) == 8, len(rows)
    fig, ax = plt.subplots(figsize=(7.2, 2.9))
    width = 0.26
    for s, (label, color) in enumerate(STORES):
        xs = [i + (s - 1) * width for i in range(len(rows))]
        seed3 = [r[1][s][2] for r in rows]
        ax.bar(xs, seed3, width, color=color, label=label)
        for x, r in zip(xs, rows):
            ax.plot([x, x], [min(r[1][s]), max(r[1][s])], color="black", linewidth=0.7)
    ax.axhline(50, color="#C44E52", linestyle="--", linewidth=0.8)
    ax.text(len(rows) - 0.5, 55, "50 ms day budget", color="#C44E52", fontsize=7, ha="right")
    ax.set_yscale("log")
    ax.set_ylabel("Median (ms, log scale)")
    ax.set_xticks(range(len(rows)))
    ax.set_xticklabels([r[0] for r in rows], fontsize=7, rotation=20, ha="right")
    ax.grid(axis="y", color="#eeeeee")
    ax.set_axisbelow(True)
    ax.legend(fontsize=7, frameon=False, loc="upper left")
    fig.tight_layout()
    out = ROOT / "figures" / "report_medians.pdf"
    out.parent.mkdir(exist_ok=True)
    fig.savefig(out)
    print(out)


if __name__ == "__main__":
    main()
