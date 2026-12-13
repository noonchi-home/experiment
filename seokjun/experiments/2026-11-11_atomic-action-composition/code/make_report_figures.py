"""Draw the report figure from the planner run log data/계획기_본_실행기록.txt (planner run log).

Run from this experiment folder:  python code/make_report_figures.py
Writes figures/report_planner.pdf (steps and planning time for each of the 49 problems).
Each log line is "<id> <decision> <steps> <reason> <seconds>초"; the decision is Korean:
할 수 있음 = doable, 할 수 없음 = not doable.
"""
import re
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
LINE = re.compile(r"^([ABC]\d\d) (할 수 있음|할 수 없음) (\d+) (.*?)\s*([\d.]+)초$")


def rows():
    out = []
    for line in (ROOT / "data" / "계획기_본_실행기록.txt").read_text(encoding="utf-8").splitlines():
        m = LINE.match(line.strip())
        if m:
            out.append((m.group(1), m.group(2) == "할 수 있음", int(m.group(3)), float(m.group(5))))
    return out


def main():
    data = rows()
    assert len(data) == 49, len(data)
    fig, ax = plt.subplots(figsize=(7.0, 2.6))
    for doable, color, label in ((True, "#4C72B0", "Planner: doable"), (False, "#C44E52", "Planner: not doable")):
        xs = [i for i, r in enumerate(data) if r[1] == doable]
        ax.scatter(xs, [data[i][3] for i in xs], s=14, color=color, label=label, zorder=3)
    for i, (pid, _, steps, sec) in enumerate(data):
        if sec > 0.1:
            ax.annotate(f"{pid} ({steps} steps)" if steps else f"{pid}", (i, sec), fontsize=7,
                        xytext=(4, 0), textcoords="offset points", va="center")
    ax.set_yscale("log")
    ax.set_ylabel("Planning time (s, log scale)")
    ax.set_xticks(range(len(data)))
    ax.set_xticklabels([r[0] for r in data], rotation=90, fontsize=5)
    ax.grid(axis="y", color="#dddddd")
    ax.legend(fontsize=7, frameon=False, loc="upper left")
    fig.tight_layout()
    out = ROOT / "figures" / "report_planner.pdf"
    out.parent.mkdir(exist_ok=True)
    fig.savefig(out)
    print(out, "total", round(sum(r[3] for r in data), 2), "s")


if __name__ == "__main__":
    main()
