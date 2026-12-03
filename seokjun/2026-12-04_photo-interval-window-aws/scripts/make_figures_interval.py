"""간격 × 모으는 양 실험 그림(영어 보고서용). 쓰는 법: python -I make_figures_interval.py <score_cells 결과 폴더> <그림 폴더>
입력: 칸표.csv, 사진표.csv (score_cells.py 가 만든 것). 그림: fig1 칸별 열지도, fig2 간격별 사진 단계, fig3 글 줄 수 대 판단 시간, fig4 후보 칸의 3판 범위."""
import csv
import re
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
rd = lambda n: list(csv.DictReader(open(SRC / f"{n}.csv", encoding="utf-8-sig")))
cells, photo = rd("칸표"), rd("사진표")
col = lambda row, start: row[[k for k in row if k.startswith(start)][0]]
f = lambda v: float(v) if v not in ("", None) else None
ivs = sorted({int(c["간격 설정(ms)"]) for c in cells}, reverse=True)
ns = sorted({int(c["장수"]) for c in cells})
by = {(int(c["간격 설정(ms)"]), int(c["장수"])): c for c in cells}
act = {iv: f(next(c["실제 간격 중간값(초)"] for c in cells if int(c["간격 설정(ms)"]) == iv)) for iv in ivs}
pho = {int(p["간격 설정(ms)"]): p for p in photo}
tmo = {iv: f(pho[iv]["시간 초과 비율(%)"]) for iv in ivs}
C1, C2, C3 = "#2a6f97", "#c8553d", "#6a994e"
plt.rcParams.update({"font.size": 9, "axes.spines.top": False, "axes.spines.right": False})

# fig1: 사건 잡음 / 오경보 열지도
fig, ax = plt.subplots(1, 2, figsize=(10.5, 3.6))
for a, key, title, cmap in ((ax[0], "사건 잡음(", "Episodes caught (of 12, higher is better)", "Greens"), (ax[1], "오경보", "False alarms (lower is better)", "Reds")):
    g = [[f(col(by[(iv, n)], key)) if (iv, n) in by else float("nan") for n in ns] for iv in ivs]
    im = a.imshow(g, cmap=cmap, aspect="auto")
    a.set_xticks(range(len(ns)), [f"{n}" for n in ns])
    a.set_yticks(range(len(ivs)), [f"{act[iv]:.2f} s" + ("  (timeouts %.0f%%)" % tmo[iv] if tmo[iv] and tmo[iv] > 5 else "") for iv in ivs])
    a.set_xlabel("Photos in the judgment text (N)")
    a.set_ylabel("Real photo interval")
    a.set_title(title, fontsize=9)
    for yi, iv in enumerate(ivs):
        for xi, n in enumerate(ns):
            if (iv, n) in by:
                c = by[(iv, n)]
                mark = "×" if c["참고: 모으는 시간이 사진 AI 답 중간값보다 짧음"] else ""
                runs = int(c["판 수"])
                a.text(xi, yi, f"{f(col(c, key)):.1f}{mark}" + (f"\n({runs} runs)" if runs > 1 else ""), ha="center", va="center", fontsize=7.5)
    fig.colorbar(im, ax=a, fraction=0.046)
fig.suptitle("× = text window shorter than that interval's median photo-model time (shown for reference only). Cells with more than one run show the mean.", fontsize=7.5, y=0.005)
fig.tight_layout(rect=(0, 0.05, 1, 1))
fig.savefig(OUT / "fig1-grid.png", dpi=170)
plt.close(fig)

# fig2: 간격별 사진 단계
fig, ax = plt.subplots(1, 2, figsize=(9, 3.2))
x = range(len(ivs))
fmt, tm = [], []
for iv in ivs:
    total = float(pho[iv]["사진 수"])
    causes = {k: float(v) for k, v in re.findall(r"(\w+) (\d+)", pho[iv]["버려짐(원인별)"])}
    fmt.append(100 * causes.get("format", 0) / total)
    tm.append(100 * causes.get("timeout", 0) / total)
ax[0].bar(x, tm, color=C2, label="timed out (answer later than 10 s)")
ax[0].bar(x, fmt, bottom=tm, color="#e9c46a", label="malformed answer")
ax[0].axhline(5, color="gray", ls="--", lw=0.8)
ax[0].text(len(ivs) - 0.5, 5.8, "5% limit (timeouts)", ha="right", fontsize=7, color="gray")
ax[0].set_xticks(list(x), [f"{act[iv]:.2f} s" for iv in ivs])
ax[0].set_ylabel("Photos dropped (%)")
ax[0].set_xlabel("Real photo interval")
ax[0].legend(fontsize=7, frameon=False)
med = [f(pho[iv]["사진 AI 중간값(초)"]) for iv in ivs]
p95 = [f(pho[iv]["95%(초)"]) for iv in ivs]
ax[1].plot(list(x), med, "o-", color=C1, label="median")
ax[1].plot(list(x), p95, "s--", color=C3, label="95th percentile")
ax[1].axhline(10, color="gray", ls="--", lw=0.8)
ax[1].text(0, 10.2, "10 s time limit", fontsize=7, color="gray")
ax[1].set_xticks(list(x), [f"{act[iv]:.2f} s" for iv in ivs])
ax[1].set_ylabel("Photo model time per answered photo (s)")
ax[1].set_xlabel("Real photo interval")
ax[1].set_ylim(0, 11.5)
ax[1].legend(fontsize=7, frameon=False)
fig.tight_layout()
fig.savefig(OUT / "fig2-photo-stage.png", dpi=170)
plt.close(fig)

# fig3: 글 줄 수 대 판단 시간
fig, ax = plt.subplots(figsize=(4.8, 3.3))
for c in cells:
    ax.scatter(f(col(c, "글 줄")), f(col(c, "판단 시간 중간값")), color=C1 if col(c, "판단 시간 측정") == "병렬" else C2, s=26)
ax.scatter([], [], color=C1, s=26, label="measured with 4 cells in parallel")
ax.scatter([], [], color=C2, s=26, label="measured alone")
ax.axhline(2, color="gray", ls="--", lw=0.8)
ax.text(ax.get_xlim()[0] + 0.2, 2.03, "2 s judge call interval", fontsize=7, color="gray")
ax.set_xlabel("Lines in the judgment text (mean)")
ax.set_ylabel("Judge time per question, median (s)")
ax.legend(fontsize=7, frameon=False, loc="lower right")
fig.tight_layout()
fig.savefig(OUT / "fig3-lines-vs-judge-time.png", dpi=170)
plt.close(fig)

# fig4: 3판 후보 범위
multi = [c for c in cells if int(c["판 수"]) >= 3]
if multi:
    fig, ax = plt.subplots(1, 2, figsize=(9, 3.2))
    for a, key, rkey, title in ((ax[0], "사건 잡음(", "사건 잡음 판별 범위", "Episodes caught (min–max over 3 runs; dot = mean)"), (ax[1], "오경보", "오경보 판별 범위", "False alarms (min–max over 3 runs; dot = mean)")):
        for i, c in enumerate(multi):
            lo, hi = [float(v) for v in c[rkey].split("~")]
            m = f(col(c, key))
            a.plot([i, i], [lo, hi], color="gray", lw=2)
            a.plot(i, m, "o", color=C1)
        a.set_xticks(range(len(multi)), [f"{f(c['실제 간격 중간값(초)']):.2f} s\nN={c['장수']}" for c in multi], fontsize=7)
        a.set_title(title, fontsize=8)
    fig.tight_layout()
    fig.savefig(OUT / "fig4-three-runs.png", dpi=170)
    plt.close(fig)
print("그림", sorted(p.name for p in OUT.glob("*.png")))
