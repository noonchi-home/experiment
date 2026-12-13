"""Draw the report figure from data/결과.json (results).

Run from this experiment folder:  python code/make_report_figures.py
Writes figures/report_tradeoff.pdf: times helped against wrong interventions per person over 12 weeks.
Keys in the JSON are Korean: 보통 = moderate realism, 도운횟수_사람당 = times helped per person,
잘못나섬_전체_사람당 = wrong interventions per person (all), 우연검사없음 = chance test off,
첫2주지켜보기 = observe only for the first 2 weeks, 조건없는규칙기회10번 = rules without conditions only after 10 opportunities,
반응반영(가정) = count the person's reaction (assumed).
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent


def main():
    res = json.loads((ROOT / "data" / "결과.json").read_text(encoding="utf-8"))["결과"]
    point = lambda key: (res[key]["잘못나섬_전체_사람당"], res[key]["도운횟수_사람당"])
    fig, ax = plt.subplots(figsize=(6.4, 3.2))
    series = [
        ("As designed", "#4C72B0", "o", [f"보통|{t}" for t in ("0.7", "0.8", "0.9", "1.0")]),
        ("Reaction counted", "#55A868", "s", [f"보통|{t}|반응반영(가정)" for t in ("0.7", "0.8", "0.9", "1.0")]),
    ]
    for label, color, marker, keys in series:
        xs, ys = zip(*(point(k) for k in keys))
        ax.plot(xs, ys, marker=marker, color=color, label=label + " (70/80/90/100%)")
        for k, x, y in zip(keys, xs, ys):
            ax.annotate(k.split("|")[1].replace("0.", "").replace("1.0", "100") + ("0%" if k.split("|")[1] != "1.0" else "%"),
                        (x, y), fontsize=6, xytext=(3, 3), textcoords="offset points")
    singles = [
        ("Chance test off (80%)", "#C44E52", "^", "보통|0.8|우연검사없음"),
        ("Observe first 2 weeks (80%)", "#8172B3", "D", "보통|0.8|첫2주지켜보기"),
        ("No-condition rules after 10 chances (80%)", "#DD8452", "v", "보통|0.8|조건없는규칙기회10번"),
    ]
    for label, color, marker, key in singles:
        x, y = point(key)
        ax.scatter([x], [y], marker=marker, color=color, label=label, zorder=3)
    ax.set_xlabel("Wrong interventions per person (12 weeks)")
    ax.set_ylabel("Times helped per person")
    ax.grid(color="#dddddd")
    ax.legend(fontsize=6.5, frameon=False, loc="lower right")
    fig.tight_layout()
    out = ROOT / "figures" / "report_tradeoff.pdf"
    out.parent.mkdir(exist_ok=True)
    fig.savefig(out)
    print(out)


if __name__ == "__main__":
    main()
