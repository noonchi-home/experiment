"""Draw the report figure from runs/*/nights.jsonl.

Run from this experiment folder:  python code/make_report_figures.py
Writes figures/report_runs.pdf: for each run, how many of the two Saturday tasks were learned with the context
Saturday 18:00-21:00 (ctx dow 5, slot 6), learned without a context, or nothing; and whether any night finished.
Task names in the logs are Korean: 맥주 가져다주기 = bring a beer, 맥주 캔 치우기 = clear the beer can.
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
ORDER = [
    "beer-experiment-real-20261122", "beer-experiment-openrouter-20261122", "beer-experiment-openrouter-20261122-b",
    "beer-experiment-openrouter-20261122-c", "beer-experiment-openrouter-20261122-e", "beer-experiment-openrouter-20261122-f",
    "beer-experiment-openrouter-20261124-g", "beer-experiment-openrouter-20261124-h", "beer-experiment-openrouter-20261125-i",
    "beer-experiment-openrouter-20261125-realmark-1", "beer-experiment-openrouter-20261125-realmark-2",
    "beer-experiment-openrouter-20261125-realmark-3", "rerun-2026-12-03-1", "rerun-2026-12-03-2", "rerun-2026-12-03-3",
]


def summary(run):
    nights = [json.loads(line) for line in (ROOT / "runs" / run / "nights.jsonl").read_text(encoding="utf-8").splitlines() if line.strip()]
    edges = [e for n in nights for e in (n.get("new_edges") or [])]
    saturday = {e["action"] for e in edges if e.get("ctx") == {"dow": 5, "slot": 6}}
    no_ctx = {e["action"] for e in edges if not e.get("ctx")}
    finished = any(n.get("ok") for n in nights)
    return len(saturday), len(no_ctx), finished


def main():
    data = [(run, *summary(run)) for run in ORDER]
    fig, ax = plt.subplots(figsize=(7.0, 3.4))
    ys = range(len(data))
    sat = [d[1] for d in data]
    plain = [d[2] for d in data]
    ax.barh(ys, sat, color="#55A868", label="Learned with Saturday 18-21h")
    ax.barh(ys, plain, left=sat, color="#DDB452", label="Learned without context")
    for y, (_, s, p, finished) in zip(ys, data):
        if not finished:
            ax.text(0.05, y, "no night finished", va="center", fontsize=6.5, color="#C44E52")
        elif s + p == 0:
            ax.text(0.05, y, "ran through, nothing learned", va="center", fontsize=6.5, color="#555555")
    ax.set_yticks(list(ys))
    ax.set_yticklabels([d[0].replace("beer-experiment-", "") for d in data], fontsize=6.5)
    ax.invert_yaxis()
    ax.set_xlim(0, 2.05)
    ax.set_xticks([0, 1, 2])
    ax.set_xlabel("Saturday tasks learned (of 2)")
    ax.axhline(11.5, color="#999999", linewidth=0.8, linestyle="--")
    ax.legend(fontsize=7, frameon=False, loc="lower right")
    fig.tight_layout()
    out = ROOT / "figures" / "report_runs.pdf"
    out.parent.mkdir(exist_ok=True)
    fig.savefig(out)
    print(out)
    for d in data:
        print(d)


if __name__ == "__main__":
    main()
