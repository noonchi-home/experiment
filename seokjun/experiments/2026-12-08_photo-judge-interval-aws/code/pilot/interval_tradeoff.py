"""간격 실험 보고서 그림(12-09): 맞힌 신호와 가짜 신호를 한 판에 — 본 조건 16개(기본 거르기)와 보충(거르기를 바꾼 사후 분석).

    python interval_tradeoff.py <결과 폴더(interval-full·보충 폴더가 든 곳)> <보고서 폴더>
    → 그림-맞힘-가짜.png, 표-보충.md(보충 표와 «실제로 쓸 설정» 고르기 차례)

보충은 SUPP에 적은 폴더만 읽는다(폴더 → 보고서 이름, 무리, 사진 간격). 맞춰 보기용 모의는 표에만 넣고 그림·고르기에서 뺀다.
"""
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
DEFAULT, WHOLE, PART = "#257de0", "#f47230", "#00b894"  # dataviz 범주 색 1~3(흩뿌림 그림은 세 색까지 모든 쌍 검사 통과): 색 = 거르기 무리
SHAPE = {0.1: "o", 0.2: "s", 0.5: "^", 1.0: "D"}         # 모양 = 사진 간격
PICKED = ("p0.5-fixed2.5", "미리 정한 규칙으로 고른 것")
CHECK = "맞춰 보기"
SUPP = {   # 폴더 → (이름, 무리, 사진 간격). 무리: 전체(인정·끝을 같이 늘림) / 일부(하나만 바꿈) / 맞춰 보기
    "interval-supp/p0.5-fixed2-hold2": ("0.5초 · 2초마다 · 거르기 1.0초(인정·끝 2장)", "전체", 0.5),
    "interval-supp/p0.5-fixed2-hold3": ("0.5초 · 2초마다 · 거르기 1.5초(3장)", "전체", 0.5),
    "interval-supp/p0.5-fixed2.5-hold2": ("0.5초 · 2.5초마다 · 거르기 1.0초", "전체", 0.5),
    "interval-supp/p0.2-fixed2-hold1": ("0.2초 · 2초마다 · 거르기 1장(0.2초)", "전체", 0.2),
    "interval-supp/p0.2-fixed2-f1.0": ("0.2초 · 2초마다 · 거르기 1.0초(5장)", "전체", 0.2),
    "interval-supp/p0.1-fixed2-f1.0": ("0.1초 · 2초마다 · 거르기 1.0초(10장)", "전체", 0.1),
    "interval-supp/p0.5-change-sim-f0.5": ("0.5초 · 새 줄 생기면(모의) · 기본 거르기", CHECK, 0.5),
    "interval-supp/p0.5-change-sim-f1.0": ("0.5초 · 새 줄 생기면(모의) · 거르기 1.0초", "전체", 0.5),
    "interval-supp-ab/p0.5-fixed2-start2": ("0.5초 · 2초마다 · 인정만 2장", "일부", 0.5),
    "interval-supp-ab/p0.5-fixed2-end2": ("0.5초 · 2초마다 · 끝만 2장", "일부", 0.5),
    "interval-supp-ab/p0.5-fixed2.5-start2": ("0.5초 · 2.5초마다 · 인정만 2장", "일부", 0.5),
    "interval-supp-ab/p0.5-fixed2-linestart2": ("0.5초 · 2초마다 · 줄 시작만 2장", "일부", 0.5),
    "interval-supp-ab/p0.5-fixed2-objstart2": ("0.5초 · 2초마다 · 물건 기억만 2장", "일부", 0.5),
    "interval-supp-ab/p0.5-fixed2-restart2": ("0.5초 · 2초마다 · 다시 시작만 2장", "일부", 0.5),
    "interval-supp-new/p0.5-fixed2-new2": ("0.5초 · 2초마다 · 새 물건만 2장", "일부", 0.5),
    "interval-supp-new/p0.5-fixed2-new2-line2": ("0.5초 · 2초마다 · 새 물건 + 줄 시작 2장", "일부", 0.5),
}
COLOR = {"전체": WHOLE, "일부": PART}


def name_of(cond):
    """조건 이름(폴더 끝 이름) → 보고서 이름."""
    return next((v[0] for k, v in SUPP.items() if k.endswith("/" + cond)), None) or label(cond)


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
    fig = plt.figure(figsize=(13, 7), dpi=150)
    ax, side = fig.add_axes([0.06, 0.08, 0.6, 0.84]), fig.add_axes([0.68, 0.08, 0.31, 0.84])
    side.axis("off")
    ax.add_patch(plt.Rectangle((-1, GOAL_HIT), GOAL_FAKE + 1, 64.5 - GOAL_HIT, color="#eeeeee", zorder=0))
    ax.text(0.2, 64.2, "목표: 가짜 1분에 1개 이하 · 맞힘 90% 이상", fontsize=8.5, color=INK2, va="top")

    for e in EVERY:   # 본 조건: 간격마다 방식 넷
        pts = [row(root / "interval-full" / f"p{e}-{p}") for p, _ in POLICIES]
        xs, ys = [r["가짜"] for r in pts], [r["맞힘"] for r in pts]
        ax.scatter(xs, ys, s=52, marker=SHAPE[e], color=DEFAULT, edgecolors="white", linewidths=1.5, zorder=3)
        ax.annotate(f"{e:g}초", (max(xs), max(ys)), xytext=(7, 4), textcoords="offset points", fontsize=9, color=INK)
    r = row(root / "interval-full" / PICKED[0])
    ax.annotate(PICKED[1], (r["가짜"], r["맞힘"]), xytext=(-20, 34), textcoords="offset points", fontsize=8.5, color=INK, ha="right",
                arrowprops={"arrowstyle": "-", "color": INK2, "lw": 0.8})

    rows, cands, at = [], [], {}
    for key, (name, group, every) in SUPP.items():
        d = root / key
        if not (d / "acc" / "judge.json").exists():
            continue
        r = row(d)
        if group == CHECK:
            rows.append(("", name, r))
            continue
        cands.append(r)
        no = str(len(cands))
        rows.append((no, name, r))
        at.setdefault((r["가짜"], r["맞힘"]), []).append(no)    # 같은 자리 점은 번호를 이어 붙인다
        ax.scatter([r["가짜"]], [r["맞힘"]], s=58, marker=SHAPE[every], color=COLOR[group], edgecolors="white", linewidths=1.5, zorder=4)
    for (x, y), nos in at.items():
        ax.annotate("·".join(nos), (x, y), xytext=(6, 3), textcoords="offset points", fontsize=8.5, color=INK, zorder=5)
    side.text(0, 1, "보충(사후) 번호", fontsize=10, color=INK, va="top", weight="bold")
    for i, (no, name, r) in enumerate(x for x in rows if x[0]):
        side.text(0, 0.95 - i * 0.052, f"{no}. {name}  ({r['맞힘']:g} · 가짜 {r['가짜']:g})", fontsize=8.2, color=INK2, va="top")

    hs = [plt.Line2D([], [], marker=SHAPE[e], ls="", color=INK2, markeredgecolor="white", markersize=8, label=f"사진 {e:g}초") for e in EVERY]
    hs += [plt.Line2D([], [], marker="o", ls="", color=c, markeredgecolor="white", markersize=8, label=l) for c, l in (
        (DEFAULT, "기본 거르기(본 조건 16개)"), (WHOLE, "인정·끝을 같이 바꿈(보충)"), (PART, "하나만 바꿈(보충)"))]
    ax.legend(handles=hs, loc="lower right", fontsize=8.5, frameon=True, framealpha=0.95, edgecolor="none", ncol=2)
    ax.set_xlim(-1, 58)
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

    lines = ["| 번호 | 보충 조건(사후) | 맞힌 신호 | 가짜 신호(1분에) | 늦음 가운데(초) | 바쁜 시간 합(%) |", "|---|---|---|---|---|---|"]
    for no, name, r in rows:
        lines.append(f"| {no or CHECK} | {name} | {r['맞힘']:g}/64 | {r['가짜']:g} ({r['가짜'] / MINUTES:.1f}) | {r['늦음']} | {r['바쁜 시간 합(%)']} |")
    full = [row(d) for d in sorted((root / "interval-full").iterdir()) if (d / "acc" / "judge.json").exists()]
    eff = effective(full)
    m_hit, m_fake = noise(eff)
    steps, chosen = practical([r for r in eff if r["조건"].startswith("p")] + cands, m_hit, m_fake)
    lines += ["", f"실제로 쓸 설정 고르기(사후, 흔들림 맞힘 {m_hit:g}·가짜 {m_fake:g}):", ""]
    lines += [f"{i}. {step}: {', '.join(name_of(c) for c in left)}" for i, (step, left) in enumerate(steps, 1)]
    lines += ["", f"**고른 설정: {name_of(chosen['조건'])}**"]
    no = next((x[0] for x in rows if x[0] and x[1] == name_of(chosen["조건"])), None)
    side.text(0, 0.95 - len(cands) * 0.052 - 0.03, f"사후 고르기(가짜 목표 먼저)로 고른 것: {no}번" if no else
              f"사후 고르기로 고른 것: {name_of(chosen['조건'])}", fontsize=9, color=INK, va="top", weight="bold")
    out.mkdir(parents=True, exist_ok=True)
    fig.savefig(out / "그림-맞힘-가짜.png", facecolor="white")
    (out / "표-보충.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
