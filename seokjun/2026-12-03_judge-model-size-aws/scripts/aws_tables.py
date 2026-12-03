"""AWS 판(2026-12-03) 결과로 표·그래프를 만든다.

쓰는 법: python -I scripts/judge-size/aws_tables.py <결과 폴더(results)> <내보낼 폴더>
채점(사용자 결정 12-04):
  - TV 문제는 뺀다(TV 켜짐 신호를 판단 글에 넣지 않았다).
  - 늦게 답해도 맞게 답했으면 정답이다. «늦음»은 따로 세지 않는다(시간은 판단 시간으로 잰다).
  - 사건 = 정답 상태(마시는 중·마신 뒤)가 이어진 구간. 사건 시작부터 다음 사건 시작 전까지 그 상태를 한 번이라도 답하면 «잡음».
  - 문제 맞음 = 정답 목록에 있는 답이거나, 위 사건 창 안에서 그 사건 상태를 답한 것.
  - 헛판단 = «모름»이 아닌 답인데 맞음이 아닌 것. 답 실패 = 모델 답이 비었거나 JSON이 아니거나 상태 칸이 없음(코드는 «모름»으로 처리한다).
"""
import csv
import json
import re
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
for f in ("C:/Windows/Fonts/malgun.ttf",):
    if Path(f).exists():
        font_manager.fontManager.addfont(f)
        plt.rcParams["font.family"] = font_manager.FontProperties(fname=f).get_name()
plt.rcParams["axes.unicode_minus"] = False

MODELS = [("27b", "27B", "FP8", 30.9), ("35b-a3b", "35B-A3B", "FP8", 37.5), ("9b", "9B", "압축 안 함", 19.3), ("4b", "4B", "압축 안 함", 9.3)]
COLORS = {"27B": "#4C72B0", "35B-A3B": "#DD8452", "9B": "#55A868", "4B": "#C44E52"}
CLIPS = [("water", "물 마시기"), ("water2", "물 마시기 2"), ("sink", "싱크대"), ("tv", "TV"), ("reenter", "다시 들어옴")]
CLIP_KO = {f"kw-{c}": k for c, k in CLIPS}
STATE_KO = {"drinking ongoing": "마시는 중", "drinking done": "마신 뒤"}
TV = lambda s: s.startswith("watching_tv")


def jl(p):
    return [json.loads(l) for l in open(p, encoding="utf-8") if l.strip()]


def q(xs, p):
    return statistics.quantiles(xs, n=100)[p - 1] if len(xs) > 1 else xs[0]


def answer_ok(raw):
    s = re.sub(r"^```(json)?|```$", "", (raw or "").strip()).strip()
    if not s:
        return False
    try:
        d = json.loads(s)
    except ValueError:
        return False
    return isinstance(d, dict) and "state" in d


def write(name, rows):
    with open(OUT / f"{name}.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    cell = lambda v: f"{v:.2f}" if isinstance(v, float) else ("—" if v is None else str(v))
    md = ["| " + " | ".join(rows[0]) + " |", "|" + "---|" * len(rows[0])] + ["| " + " | ".join(cell(v) for v in r.values()) + " |" for r in rows]
    (OUT / f"{name}.md").write_text("\n".join(md) + "\n", encoding="utf-8")


# ── 시험지에서 사건 찾기 ──
exam = json.load(open(SRC / "judge" / "exam.json", encoding="utf-8"))
events = []
for day in sorted({r["day"] for r in exam}):
    rows = sorted([r for r in exam if r["day"] == day], key=lambda r: r["i"])
    runs = []
    for r in rows:
        p = r["primary"]
        if p == "unknown" or TV(p):
            continue
        if runs and runs[-1]["state"] == p:
            runs[-1]["last"] = r["i"]
            continue
        runs.append({"day": day, "clip": r["clip"], "state": p, "first": r["i"], "last": r["i"], "start": r["sec"]})
    for k, e in enumerate(runs):
        e["until"] = runs[k + 1]["first"] if k + 1 < len(runs) else rows[-1]["i"] + 1
    events += runs
scored_n = sum(not TV(r["primary"]) for r in exam)


def score(rows):
    by = {(r["day"], r["i"]): r for r in rows}
    caught, excused = [], set()
    for e in events:
        hit = False
        for i in range(e["first"], e["until"]):
            r = by.get((e["day"], i))
            if r and r["said"] == e["state"]:
                hit = True
                excused.add((e["day"], i))
        caught.append(hit)
    scored = [r for r in rows if not TV(r["primary"])]
    ok = [r for r in scored if r["correct"] or (r["day"], r["i"]) in excused]
    false = [r for r in scored if r["said"] != "unknown" and not (r["correct"] or (r["day"], r["i"]) in excused)]
    fail = [r for r in rows if not answer_ok(r.get("raw"))]
    return caught, len(ok), len(false), fail


# ── 판단 AI 표 ──
speed, per_event, times_all, same = [], [], {}, {}
for key, name, quant, size in MODELS:
    runs = [jl(SRC / "judge" / f"{key}-r{i}.jsonl") for i in (1, 2, 3)]
    res = [score(r) for r in runs]
    same[name] = all(x[0] == res[0][0] and x[1] == res[0][1] and x[2] == res[0][2] for x in res)
    caught, ok, false, fail = res[0]
    ms = [r["ms"] / 1000 for run in runs for r in run]
    times_all[name] = ms
    run_med = [statistics.median(r["ms"] for r in run) / 1000 for run in runs]
    speed.append({"판단 AI": name, "올린 방식": quant, "모델 파일(GB)": size,
                  "사건 잡음(10개 중)": sum(caught), "맞은 문제(180개 중)": ok, "맞은 비율(%)": 100 * ok / scored_n, "헛판단": false,
                  "답 실패": len(fail), "판단 시간 중간값(초)": statistics.median(ms), "판단 시간 95%(초)": q(ms, 95), "판단 시간 최대(초)": max(ms),
                  "3번 중간값 범위(초)": f"{min(run_med):.2f}~{max(run_med):.2f}", "3번 점수 같음": "예" if same[name] else "아니오"})
    per_event.append((name, caught))
base = sum(1 for r in exam if not TV(r["primary"]) and "unknown" in r["accepted"])
speed.append({"판단 AI": "(비교) 늘 «모름»", "올린 방식": "—", "모델 파일(GB)": None, "사건 잡음(10개 중)": 0, "맞은 문제(180개 중)": base,
              "맞은 비율(%)": 100 * base / scored_n, "헛판단": 0, "답 실패": 0, "판단 시간 중간값(초)": None, "판단 시간 95%(초)": None,
              "판단 시간 최대(초)": None, "3번 중간값 범위(초)": "—", "3번 점수 같음": "—"})
write("표1-판단AI", speed)

ev_rows = []
for k, e in enumerate(events):
    row = {"번호": k + 1, "영상": CLIP_KO.get(e["clip"], e["clip"]), "사건": STATE_KO[e["state"]], "시작(원래 영상 초)": e["start"] / 1.5}
    for name, caught in per_event:
        row[name] = "O" if caught[k] else "X"
    ev_rows.append(row)
write("표2-사건별", ev_rows)

# ── 사진 AI·YOLO 시간표(영상마다 3번 합침) ──
tt, vlm_all, yolo_all = [], [], []
for c, cname in CLIPS:
    y, v, ok, drop, retry = [], [], 0, 0, 0
    for r in (1, 2, 3):
        rows = jl(SRC / "kw" / f"r{r}" / c / "raw.jsonl")
        y += [x["totalMs"] / 1000 for x in rows if x["kind"] == "yolo"]
        v += [x["ms"] / 1000 for x in rows if x["kind"] == "call" and x["ok"]]
        ok += sum(x["kind"] == "photo" and x["result"] == "ok" for x in rows)
        drop += sum(x["kind"] == "photo" and x["result"] != "ok" for x in rows)
        retry += sum(x["kind"] == "call" and not x["ok"] for x in rows)
    vlm_all += v
    yolo_all += y
    tt.append({"영상": cname, "YOLO 장 수": len(y), "YOLO 중간값(초)": statistics.median(y), "YOLO 95%(초)": q(y, 95),
               "사진 AI 답 수": len(v), "사진 AI 중간값(초)": statistics.median(v), "사진 AI 95%(초)": q(v, 95), "사진 AI 최대(초)": max(v),
               "반영된 사진": ok, "버려진 사진(답 모양 두 번 깨짐)": drop, "다시 물은 횟수": retry})
tt.append({"영상": "전체", "YOLO 장 수": len(yolo_all), "YOLO 중간값(초)": statistics.median(yolo_all), "YOLO 95%(초)": q(yolo_all, 95),
           "사진 AI 답 수": len(vlm_all), "사진 AI 중간값(초)": statistics.median(vlm_all), "사진 AI 95%(초)": q(vlm_all, 95), "사진 AI 최대(초)": max(vlm_all),
           "반영된 사진": sum(r["반영된 사진"] for r in tt), "버려진 사진(답 모양 두 번 깨짐)": sum(r["버려진 사진(답 모양 두 번 깨짐)"] for r in tt),
           "다시 물은 횟수": sum(r["다시 물은 횟수"] for r in tt)})
write("표3-사진AI-YOLO-시간", tt)

# ── 그림 1: 속도-정확도 ──
OFF = {"4B": (8, -26), "9B": (10, 6)}
fig, ax = plt.subplots(figsize=(6.4, 4.4))
for r in speed[:-1]:
    n = r["판단 AI"]
    x, p95 = r["판단 시간 중간값(초)"], r["판단 시간 95%(초)"]
    ax.errorbar(x, r["맞은 비율(%)"], xerr=[[0], [p95 - x]], fmt="o", ms=9, color=COLORS[n], capsize=4)
    ax.annotate(f"{n}\n사건 {r['사건 잡음(10개 중)']}/10 · 헛판단 {r['헛판단']}", (x, r["맞은 비율(%)"]), textcoords="offset points", xytext=OFF.get(n, (8, 6)), fontsize=9)
ax.axhline(speed[-1]["맞은 비율(%)"], ls="--", color="gray", lw=1)
ax.text(0.3, speed[-1]["맞은 비율(%)"] - 0.9, "늘 «모름»이라고만 답할 때", color="gray", fontsize=8)
ax.set_xlabel("판단 한 번 걸린 시간 (초, 점 = 중간값, 막대 끝 = 95%)")
ax.set_ylabel("맞은 문제 비율 (%, TV 제외 180문제)")
ax.set_xlim(0, 9)
ax.set_ylim(66, 77)
ax.grid(alpha=0.3)
ax.set_title("판단 AI 속도와 정확도 (L40S 한 장, 혼자 올렸을 때)")
fig.tight_layout()
fig.savefig(OUT / "그림1-속도-정확도.png", dpi=180)

# ── 그림 2: 판단 시간 분포 ──
fig, ax = plt.subplots(figsize=(6.4, 3.6))
names = [m[1] for m in MODELS]
bp = ax.boxplot([times_all[n] for n in names], orientation="horizontal", tick_labels=names, whis=(5, 95), showfliers=True, patch_artist=True)
for patch, n in zip(bp["boxes"], names):
    patch.set_facecolor(COLORS[n])
    patch.set_alpha(0.5)
ax.set_xscale("log")
ax.set_xlabel("판단 한 번 걸린 시간 (초, 로그 눈금, 3번 × 199문제)")
ax.set_title("판단 AI 시간 분포 (상자 = 가운데 50%, 수염 = 5~95%, 점 = 그 밖)")
ax.grid(alpha=0.3, axis="x")
fig.tight_layout()
fig.savefig(OUT / "그림2-판단시간-분포.png", dpi=180)

# ── 그림 3: 사진 AI·YOLO 시간 분포 ──
fig, ax = plt.subplots(figsize=(6.4, 3.4))
ax.hist(vlm_all, bins=40, color="#8172B2", alpha=0.8, label=f"사진 AI 9B (중간값 {statistics.median(vlm_all):.1f}초)")
ax.hist(yolo_all, bins=10, color="#937860", alpha=0.8, label=f"YOLO CPU (중간값 {statistics.median(yolo_all):.2f}초)")
ax.set_xlabel("한 장 걸린 시간 (초)")
ax.set_ylabel("장 수")
ax.legend()
ax.set_title("사진 한 장 처리 시간 (영상 5개 × 3번)")
fig.tight_layout()
fig.savefig(OUT / "그림3-사진AI-YOLO-시간.png", dpi=180)

# ── 그림 4: 사건별 잡음 ──
fig, ax = plt.subplots(figsize=(6.4, 2.6))
mat = [[1 if r[n] == "O" else 0 for r in ev_rows] for n in names]
ax.imshow(mat, cmap="Greens", vmin=-0.3, vmax=1.2, aspect="auto")
ax.set_yticks(range(len(names)), names)
ax.set_xticks(range(len(ev_rows)), [f"{r['번호']}\n{r['사건']}" for r in ev_rows], fontsize=7)
for i, row in enumerate(mat):
    for j, v in enumerate(row):
        ax.text(j, i, "O" if v else "X", ha="center", va="center", fontsize=9)
ax.set_title("사건마다 잡았는지 (O 잡음, X 못 잡음)")
fig.tight_layout()
fig.savefig(OUT / "그림4-사건별.png", dpi=180)

json.dump({"events": events, "scored_questions": scored_n, "baseline_unknown": base, "same_across_runs": same,
           "fails": {m[1]: [(r["day"], r["i"]) for r in score(jl(SRC / "judge" / f"{m[0]}-r1.jsonl"))[3]] for m in MODELS}},
          open(OUT / "요약.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("끝", OUT)
