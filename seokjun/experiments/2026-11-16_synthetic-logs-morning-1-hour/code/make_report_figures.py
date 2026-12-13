"""Draw the report figure from runs/model/ and runs/model_start/ (check_results.json of each night).

Run from this experiment folder:  python code/make_report_figures.py
Writes figures/report_candidates.pdf: per night, signal candidates checked by the adoption test and how many passed,
for the first real-AI run and for the rerun after redefining the action time.
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
RUNS = [("model", "First run (action = task done)"), ("model_start", "Rerun (action = starts walking over)")]


def counts(run):
    out = []
    for night in range(1, 6):
        rows = json.loads((ROOT / "runs" / run / f"night-{night}" / "check_results.json").read_text(encoding="utf-8"))
        out.append((len(rows), sum(1 for r in rows if r["passed"])))
    return out


def main():
    fig, axes = plt.subplots(1, 2, figsize=(7.0, 2.5), sharey=True)
    for ax, (run, title) in zip(axes, RUNS):
        data = counts(run)
        nights = range(1, 6)
        ax.bar([n - 0.2 for n in nights], [c for c, _ in data], 0.4, color="#BBBBBB", label="Candidates checked")
        ax.bar([n + 0.2 for n in nights], [p for _, p in data], 0.4, color="#4C72B0", label="Passed")
        ax.set_title(title, fontsize=8)
        ax.set_xticks(list(nights))
        ax.set_xticklabels([f"night {n}" for n in nights], fontsize=7)
        ax.grid(axis="y", color="#dddddd")
        ax.set_axisbelow(True)
        print(run, data)
    axes[0].set_ylabel("Signal candidates")
    axes[0].legend(fontsize=7, frameon=False)
    fig.tight_layout()
    out = ROOT / "figures" / "report_candidates.pdf"
    out.parent.mkdir(exist_ok=True)
    fig.savefig(out)
    print(out)


if __name__ == "__main__":
    main()
