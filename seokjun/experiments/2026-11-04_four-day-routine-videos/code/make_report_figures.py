"""Draw the report figure from the score files in runs/scores/.

Run from this experiment folder:  python code/make_report_figures.py
Writes figures/report_scores.pdf (action F1 and time to first correct action per day and condition).
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
CONDITIONS = [("fsm", "FSM memory", "#4C72B0"), ("list", "List memory", "#DD8452"), ("nomem", "No memory", "#8C8C8C")]
DAYS = ["A2", "B1", "B2"]


def load(kind):
    return json.loads((ROOT / "runs" / "scores" / f"scores_{kind}.json").read_text(encoding="utf-8"))["rounds"]


def main():
    scores = {kind: load(kind) for kind, _, _ in CONDITIONS}
    fig, axes = plt.subplots(1, 2, figsize=(7.2, 2.6))
    width = 0.26
    for i, (kind, label, color) in enumerate(CONDITIONS):
        xs = [d + (i - 1) * width for d in range(len(DAYS))]
        f1 = [scores[kind][day]["task_macro"]["f1"] for day in DAYS]
        delay = [scores[kind][day]["mean_first_fire_delay_seconds"] for day in DAYS]
        axes[0].bar(xs, f1, width, label=label, color=color)
        axes[1].bar(xs, delay, width, label=label, color=color)
    axes[0].set_ylabel("Action F1 (higher is better)")
    axes[1].set_ylabel("Time to first correct action (s)")
    for ax in axes:
        ax.set_xticks(range(len(DAYS)))
        ax.set_xticklabels(DAYS)
        ax.grid(axis="y", color="#dddddd")
        ax.set_axisbelow(True)
    axes[0].legend(fontsize=7, frameon=False)
    fig.tight_layout()
    out = ROOT / "figures" / "report_scores.pdf"
    fig.savefig(out)
    print(out)


if __name__ == "__main__":
    main()
