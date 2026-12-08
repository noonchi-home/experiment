"""간격 실험 보고서용 표·그림(12-09): 조건 폴더들(speed_report·accuracy 결과)에서 표 두 개와 그림 두 장을 만든다.

    python interval_report.py <결과 폴더> <보고서 폴더>
    → 표-조건.md(조건마다 속도·맞힘), 고르기.md(정한 규칙대로 줄인 차례), 그림-고르는-값.png, 그림-서로-느려짐.png

판정 AI가 멈춰 다시 돌린 조건(redo-<조건>)은 다시 돈 것을 쓴다(pick_best.effective). 처음 것은 표-조건.md에 남는다.
"""
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from pick_best import effective, noise, pick, row
from speed_report import load

EVERY = [0.1, 0.2, 0.5, 1.0]
POLICIES = [("continuous", "끝나자마자 다음"), ("fixed2", "2초마다"), ("fixed2.5", "2.5초마다"), ("change", "새 줄 생기면")]
COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600"]   # dataviz 기본 범주 색 1~4(밝은 바탕 검사 통과, 대비 낮은 색은 끝 이름표·표로 보완)
MARKERS = ["o", "s", "^", "D"]
INK, INK2, GRID = "#191919", "#666666", "#e6e6e6"
COLS = ["버린 사진(%)", "사진 1장 중간(ms)", "사진 1장 95%(ms)", "판단 수", "판단 중간(초)", "판단 95%(초)", "판정 AI 멈춤", "판단 실패",
        "사진 AI 바쁜 시간(%)", "판정 AI 바쁜 시간(%)", "키워드 잡음", "우리 신호 맞음", "우리 가짜", "우리 늦음 가운데(초)", "정답 신호 맞음"]


def label(name):
    """조건 폴더 이름 → 읽는 이름. p0.2-fixed2 → «사진 0.2초 · 2초마다»."""
    pre = ""
    for p, t in (("redo-", "다시 돌림: "), ("again-", "반복 확인: ")):
        if name.startswith(p):
            pre, name = pre + t, name[len(p):]
    pol = dict(POLICIES)
    if name.startswith("base-photo"):
        return pre + f"사진 AI만 {name[len('base-photo'):]}초"
    if name.startswith("base-judge-"):
        return pre + f"판정 AI만 · {pol.get(name[len('base-judge-'):], name)}"
    every, judge = name[1:].split("-", 1)
    return pre + f"사진 {every}초 · {pol.get(judge, judge)}"


def table(root):
    dirs = [d for d in sorted(root.iterdir()) if (d / "info.json").exists()]
    rows = [(d.name, load(d)) for d in dirs]
    order = lambda n: (0 if n.startswith("base") else 1 if n.startswith("p") else 2 if n.startswith("again") else 3, n)
    lines = ["| 조건 | " + " | ".join(COLS) + " |", "|" + "---|" * (len(COLS) + 1)]
    for n, s in sorted(rows, key=lambda x: order(x[0])):
        lines.append(f"| {label(n)} | " + " | ".join("-" if s.get(c) is None else str(s[c]) for c in COLS) + " |")
    return "\n".join(lines) + "\n", dict(rows)


def series(speed, eff, key):
    """판정 방식마다 사진 간격 차례의 값. eff: 고르기에 쓰는 줄(다시 돌린 것 반영), speed: load() 결과."""
    out = {}
    for j, _ in POLICIES:
        vals = []
        for e in EVERY:
            n = f"p{e}-{j}"
            src = f"redo-{n}" if f"redo-{n}" in speed else n
            v = eff.get(n, {}).get(key) if key in ("맞힘", "가짜", "늦음", "바쁜 시간 합(%)") else speed.get(src, {}).get(key)
            vals.append(v)
        out[j] = vals
    return out


def axes_style(ax, title, ylabel):
    ax.set_title(title, loc="left", fontsize=11, color=INK)
    ax.set_ylabel(ylabel, fontsize=9, color=INK2)
    ax.set_xticks(range(len(EVERY)), [f"{e:g}초" for e in EVERY])
    ax.set_xlabel("사진 간격", fontsize=9, color=INK2)
    ax.tick_params(colors=INK2, labelsize=9)
    ax.grid(axis="y", color=GRID, linewidth=0.8)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color(GRID)


def lines(ax, data):
    """판정 방식마다 선 하나. 끝점 [(x, y, 이름)]을 돌려준다(end_labels로 겹치지 않게 이름표)."""
    ends = []
    for (j, name), c, m in zip(POLICIES, COLORS, MARKERS):
        xs = [i for i, v in enumerate(data[j]) if v is not None]
        ys = [data[j][i] for i in xs]
        if not xs:
            continue
        ax.plot(xs, ys, color=c, linewidth=2, marker=m, markersize=8, markeredgecolor="white", markeredgewidth=1.5, label=name, zorder=3)
        ends.append((xs[-1], ys[-1], name))
    ax.set_xlim(-0.3, len(EVERY) - 0.2)
    return ends


def end_labels(ax, ends, gap=11):
    """끝점 이름표를 화면에서 gap 픽셀 넘게 떨어지게 위아래로 민다(tight_layout 뒤에 부른다)."""
    pts = sorted(((ax.transData.transform((x, y)), x, y, n) for x, y, n in ends), key=lambda p: p[0][1])
    placed = []
    for (px, py), x, y, n in pts:
        ty = py if not placed else max(py, placed[-1] + gap)
        placed.append(ty)
        ax.annotate(n, (x, y), xytext=(8, (ty - py) * 72 / ax.figure.dpi), textcoords="offset points", va="center", fontsize=8, color=INK2)


def legend_top(fig, ax):
    """범례는 그림 맨 위 한 줄(점을 가리지 않게), 그다음 자리 잡기."""
    h, l = ax.get_legend_handles_labels()
    fig.legend(h, l, loc="upper right", ncol=4, fontsize=9, frameon=False, bbox_to_anchor=(0.99, 0.995))
    fig.tight_layout(rect=(0, 0, 1, 0.94))


def figures(speed, eff, out):
    plt.rcParams["font.family"] = ["Malgun Gothic", "NanumGothic", "sans-serif"]
    plt.rcParams["axes.unicode_minus"] = False
    fig, axs = plt.subplots(2, 2, figsize=(11, 7.5), dpi=150)
    ends = []
    for ax, (key, title, yl) in zip(axs.flat, [("맞힘", "맞힌 신호 수(우리 키워드, 다시 묻기 3번 가운데)", "신호 수"),
                                               ("가짜", "가짜 신호 수", "신호 수"),
                                               ("늦음", "늦음 가운데 값", "초"),
                                               ("바쁜 시간 합(%)", "사진 AI·판정 AI 바쁜 시간 합", "영상 시간 대비 %")]):
        ends.append(lines(ax, series(speed, eff, key)))
        axes_style(ax, title, yl)
    fig.suptitle("사진 간격·판정 방식마다 고르는 값", x=0.01, ha="left", fontsize=13, color=INK)
    legend_top(fig, axs.flat[0])
    for ax, e in zip(axs.flat, ends):
        end_labels(ax, e)
    fig.savefig(out / "그림-고르는-값.png", facecolor="white")
    plt.close(fig)

    fig, axs = plt.subplots(1, 3, figsize=(14, 4.8), dpi=150)
    ends = [lines(axs[0], series(speed, eff, "사진 1장 중간(ms)"))]
    base = speed.get("base-photo0.1", {}).get("사진 1장 중간(ms)")
    if base:
        axs[0].axhline(base, color=INK2, linewidth=1, linestyle="--")
        axs[0].annotate(f"사진 AI만(0.1초) {base:g}ms", (0, base), xytext=(0, 5), textcoords="offset points", fontsize=8, color=INK2)
    axes_style(axs[0], "사진 한 장 처리 시간(가운데)", "ms")
    ends.append(lines(axs[1], series(speed, eff, "판단 95%(초)")))
    for b, t in (("base-judge-continuous", "판정 AI만 · 끝나자마자"), ("base-judge-fixed2", "판정 AI만 · 2초마다")):
        v = speed.get(b, {}).get("판단 95%(초)")
        if v:
            axs[1].axhline(v, color=INK2, linewidth=1, linestyle="--")
            axs[1].annotate(f"{t} {v:g}초", (len(EVERY) - 1.3, v), xytext=(0, 5), textcoords="offset points", fontsize=8, color=INK2)
    axes_style(axs[1], "판단 한 번 시간(느린 쪽 5%를 뺀 최대)", "초")
    ends.append(lines(axs[2], series(speed, eff, "버린 사진(%)")))
    axes_style(axs[2], "버린 사진", "%")
    fig.suptitle("같은 GPU에서 서로 얼마나 느리게 만드는가", x=0.01, ha="left", fontsize=13, color=INK)
    legend_top(fig, axs[0])
    for ax, e in zip(axs, ends):
        end_labels(ax, e)
    fig.savefig(out / "그림-서로-느려짐.png", facecolor="white")
    plt.close(fig)


def choose(root):
    rows = [row(d) for d in sorted(root.iterdir()) if (d / "acc" / "judge.json").exists()]
    eff = effective(rows)
    try:
        m_hit, m_fake = noise(eff)
    except ValueError as e:   # 시범처럼 반복 확인이 없으면 고르지 않는다
        return f"고르지 않음: {e}\n", {r["조건"]: r for r in eff}
    steps, chosen = pick([r for r in eff if r["조건"].startswith("p")], m_hit, m_fake)
    md = [f"흔들림(반복 확인 두 쌍의 차이 중 큰 값): 맞힘 {m_hit:g}, 가짜 {m_fake:g}", ""]
    md += [f"{i}. {name}: " + ", ".join(label(n) for n in left) for i, (name, left) in enumerate(steps, 1)]
    md += ["", f"**고른 조건: {label(chosen['조건'])}**" + (" (판정 AI 멈춤으로 다시 돌린 결과)" if chosen.get("다시 돌림") else "")]
    return "\n".join(md) + "\n", {r["조건"]: r for r in eff}


def main():
    root, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    md, speed = table(root)
    (out / "표-조건.md").write_text(md, encoding="utf-8")
    pick_md, eff = choose(root)
    (out / "고르기.md").write_text(pick_md, encoding="utf-8")
    figures(speed, eff, out)
    print(md)
    print(pick_md)


if __name__ == "__main__":
    main()
