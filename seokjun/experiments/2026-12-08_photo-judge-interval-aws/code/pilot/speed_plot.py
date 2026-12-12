"""속도·간격 시험(12-08) 그림 두 장: 판정 AI 한 번 걸린 시간, 버린 사진 비율. 사진 간격마다 판정 방식 네 가지 막대.

    python speed_plot.py <결과 폴더> <그림 폴더>
"""
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from speed_report import load

plt.rcParams["font.family"] = "Malgun Gothic"
plt.rcParams["axes.unicode_minus"] = False
INK, INK2, GRID = "#191919", "#666666", "#e6e6e6"
JUDGE = [("continuous", "끝나자마자 다음", "#257de0"), ("fixed2", "2초마다", "#f47230"),
         ("fixed2.5", "2.5초마다", "#00b894"), ("change", "새 줄 생길 때", "#f2a600")]
PHOTO = ["0.1", "0.2", "0.5", "1.0"]


def bars(ax, groups, series, value, fmt):
    """groups: x 이름들, series: [(이름, 색, [값 또는 None])]."""
    n, w = len(series), 0.8 / len(series)
    for i, (name, color, vals) in enumerate(series):
        xs = [g + (i - (n - 1) / 2) * w for g in range(len(groups))]
        for x, v in zip(xs, vals):
            if v is None:
                continue
            ax.bar(x, v, w - 0.03, color=color, edgecolor="white", linewidth=1)
            ax.text(x, v, fmt(v), ha="center", va="bottom", fontsize=8, color=INK)
        ax.bar(0, 0, 0, color=color, label=name)
    ax.set_xticks(range(len(groups)), groups, color=INK)
    ax.set_ylabel(value, color=INK2)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    ax.spines["left"].set_color(GRID)
    ax.spines["bottom"].set_color(INK2)
    ax.yaxis.grid(True, color=GRID)
    ax.set_axisbelow(True)
    ax.tick_params(colors=INK2)
    ax.legend(frameon=False, fontsize=9, ncol=len(series), loc="upper left", bbox_to_anchor=(0, 1.12))


def main():
    root, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    s = {d.name: load(d) for d in root.iterdir() if (d / "info.json").exists()}
    get = lambda name, key: s.get(name, {}).get(key)

    fig, ax = plt.subplots(figsize=(9, 4.2), dpi=160)
    groups = ["판정 AI만"] + [f"사진 {p}초마다" for p in PHOTO]
    series = [(label, color, [get(f"base-judge-{j}", "판단 중간(초)") if j in ("continuous", "fixed2") else None] +
               [get(f"p{p}-{j}", "판단 중간(초)") for p in PHOTO]) for j, label, color in JUDGE]
    bars(ax, groups, series, "판정 AI 한 번 걸린 시간, 중간값(초)", lambda v: f"{v:.2f}")
    ax.set_title("판정 AI 속도 — 사진 AI와 같은 GPU(L40S)에서", color=INK, loc="left", pad=28)
    fig.tight_layout()
    fig.savefig(out / "그림1-판정AI-시간.png")

    fig, ax = plt.subplots(figsize=(9, 4.2), dpi=160)
    groups = [f"{p}초마다" for p in PHOTO]
    series = [(label, color, [get(f"p{p}-{j}", "버린 사진(%)") for p in PHOTO]) for j, label, color in JUDGE]
    bars(ax, groups, series, "버린 사진(%)", lambda v: f"{v:.1f}")
    base = get("base-photo0.1", "버린 사진(%)")
    ax.set_title(f"사진 AI가 못 따라가 버린 사진 — 판정 AI와 함께 (사진 AI만 0.1초: {base}%)", color=INK, loc="left", pad=28)
    fig.tight_layout()
    fig.savefig(out / "그림2-버린사진.png")
    print("그림 2장 →", out)


if __name__ == "__main__":
    main()
