"""간격 실험 보고서 그림(12-09): 맞힌 신호와 가짜 신호를 한 판에 — 본 조건 16개(기본 거르기)와 보충(거르기를 바꾼 사후 분석).

    python interval_tradeoff.py <결과 폴더(interval-full·interval-supp가 든 곳)> <보고서 폴더>
    → 그림-맞힘-가짜.png, 표-보충.md(보충 표와 «실제로 쓸 설정» 고르기 차례)

보충 폴더 이름: p<간격>-<방식>-hold<장>(그 간격 사진 장 수), -f<초>(거르기 초), -sim-f<초>(«새 줄 생기면» 모의).
"""
import re
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from interval_report import EVERY, GRID, INK, INK2, POLICIES, label
from pick_best import effective, noise, pick, row

MINUTES = 304.7 / 60          # 네 영상 합
GOAL_FAKE = 1.0 * MINUTES     # 가짜 1분에 1.0개 이하(target-scores.md)
GOAL_HIT = 57.6               # 정답 키워드(64/64)보다 10점 넘게 낮지 않음
DEFAULT, F10, OTHER = "#257de0", "#f47230", "#00b894"   # dataviz 범주 색 1~3(흩뿌림 그림은 세 색까지 모든 쌍 검사 통과): 색 = 거르기
SHAPE = {0.1: "o", 0.2: "s", 0.5: "^", 1.0: "D"}         # 모양 = 사진 간격
PICKED = ("p0.5-fixed2.5", "미리 정한 규칙으로 고른 것")


def supp_info(name):
    """보충 폴더 이름 → (간격, 방식, 거르기 초, 모의인가)."""
    m = re.fullmatch(r"p([\d.]+)-(fixed2\.5|fixed2|change|continuous)-(sim-f|f|hold)([\d.]+)", name)
    every, pol, kind, n = float(m[1]), m[2], m[3], float(m[4])
    return every, pol, round(n * every, 2) if kind == "hold" else n, kind == "sim-f"


def supp_label(every, pol, f, sim):
    return f"{every:g}초 · {dict(POLICIES)[pol]}{'(모의)' if sim else ''} · 거르기 {f:.1f}초"


def name_of(cond):
    return supp_label(*supp_info(cond)) if re.search(r"-(hold|f|sim-f)[\d.]+$", cond) else label(cond)


def practical(rows, m_hit, m_fake):
    """«실제로 쓸 설정» 고르기(12-09, 사후, decisions.md): 가짜 목표(1분에 1개)를 먼저 걸고 본 조건 규칙(pick_best.pick) 차례대로.
    목표를 넘는 것이 없으면 가짜가 가장 적은 것들로 시작한다."""
    ok = [r for r in rows if r["가짜"] <= GOAL_FAKE]
    first = (f"가짜 ≤ {GOAL_FAKE:.2f}개(1분에 1개)", ok) if ok else \
        ("가짜 목표를 넘는 것 없음 → 가짜 가장 적은 것", [r for r in rows if r["가짜"] == min(x["가짜"] for x in rows)])
    steps, chosen = pick(first[1], m_hit, m_fake)
    return [(first[0], [r["조건"] for r in first[1]])] + steps, chosen


def main(root, out):
    root, out = Path(root), Path(out)
    plt.rcParams["font.family"] = ["Malgun Gothic", "NanumGothic", "sans-serif"]
    plt.rcParams["axes.unicode_minus"] = False
    fig, ax = plt.subplots(figsize=(10, 6.4), dpi=150)
    ax.add_patch(plt.Rectangle((-1, GOAL_HIT), GOAL_FAKE + 1, 64.5 - GOAL_HIT, color="#eeeeee", zorder=0))
    ax.text(0.2, 64.2, "목표: 가짜 1분에 1개 이하 · 맞힘 90% 이상", fontsize=8.5, color=INK2, va="top")

    for e in EVERY:   # 본 조건: 간격마다 방식 넷
        pts = [row(root / "interval-full" / f"p{e}-{p}") for p, _ in POLICIES]
        xs, ys = [r["가짜"] for r in pts], [r["맞힘"] for r in pts]
        ax.scatter(xs, ys, s=52, marker=SHAPE[e], color=DEFAULT, edgecolors="white", linewidths=1.5, zorder=3)
        ax.annotate(f"{e:g}초", (max(xs), max(ys)), xytext=(7, 4), textcoords="offset points", fontsize=9, color=INK)
    r = row(root / "interval-full" / PICKED[0])
    ax.annotate(PICKED[1], (r["가짜"], r["맞힘"]), xytext=(-150, -40), textcoords="offset points", fontsize=8.5, color=INK,
                arrowprops={"arrowstyle": "-", "color": INK2, "lw": 0.8})

    rows, cands = [], []
    sup = root / "interval-supp"
    for d in sorted(p for p in sup.iterdir() if (p / "acc" / "judge.json").exists()) if sup.exists() else []:
        every, pol, f, sim = supp_info(d.name)
        r = row(d)
        rows.append((supp_label(every, pol, f, sim), r))
        cands.append(r)
        color = F10 if f == 1.0 else DEFAULT if f == 0.5 else OTHER
        ax.scatter([r["가짜"]], [r["맞힘"]], s=58, marker=SHAPE[every], color=color, edgecolors="white", linewidths=1.5, zorder=4)
        ax.annotate(supp_label(every, pol, f, sim), (r["가짜"], r["맞힘"]), xytext=(7, -3), textcoords="offset points", fontsize=8, color=INK2)

    hs = [plt.Line2D([], [], marker=SHAPE[e], ls="", color=INK2, markeredgecolor="white", markersize=8, label=f"사진 {e:g}초") for e in EVERY]
    hs += [plt.Line2D([], [], marker="o", ls="", color=c, markeredgecolor="white", markersize=8, label=l) for c, l in (
        (DEFAULT, "거르기 0.5초(기본, 본 조건 16개)"), (F10, "거르기 1.0초(보충)"), (OTHER, "다른 거르기(보충)"))]
    ax.legend(handles=hs, loc="lower right", fontsize=8.5, frameon=True, framealpha=0.95, edgecolor="none", ncol=2)
    ax.set_xlim(-1, 35)
    ax.set_ylim(33, 64.5)
    ax.set_xlabel("가짜 신호 수(네 영상 합 5분 5초)", fontsize=9, color=INK2)
    ax.set_ylabel("맞힌 신호 수(64개 중, 우리 키워드 다시 묻기 3번 가운데)", fontsize=9, color=INK2)
    ax.tick_params(colors=INK2, labelsize=9)
    ax.grid(color=GRID, linewidth=0.8)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color(GRID)
    ax.set_title("맞힌 신호와 가짜 신호: 왼쪽 위로 갈수록 좋다", loc="left", fontsize=12, color=INK)
    fig.tight_layout()
    out.mkdir(parents=True, exist_ok=True)
    fig.savefig(out / "그림-맞힘-가짜.png", facecolor="white")

    lines = ["| 보충 조건(사후) | 맞힌 신호 | 가짜 신호(1분에) | 늦음 가운데(초) | 바쁜 시간 합(%) |", "|---|---|---|---|---|"]
    for name, r in rows:
        lines.append(f"| {name} | {r['맞힘']:g}/64 | {r['가짜']:g} ({r['가짜'] / MINUTES:.1f}) | {r['늦음']} | {r['바쁜 시간 합(%)']} |")
    full = [row(d) for d in sorted((root / "interval-full").iterdir()) if (d / "acc" / "judge.json").exists()]
    eff = effective(full)
    m_hit, m_fake = noise(eff)
    steps, chosen = practical([r for r in eff if r["조건"].startswith("p")] + cands, m_hit, m_fake)
    lines += ["", f"실제로 쓸 설정 고르기(사후, 흔들림 맞힘 {m_hit:g}·가짜 {m_fake:g}):", ""]
    lines += [f"{i}. {step}: {', '.join(name_of(c) for c in left)}" for i, (step, left) in enumerate(steps, 1)]
    lines += ["", f"**고른 설정: {name_of(chosen['조건'])}**"]
    (out / "표-보충.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
