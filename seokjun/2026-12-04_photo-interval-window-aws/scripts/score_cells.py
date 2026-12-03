"""간격 × 모으는 양 실험 채점 (계획: docs/experiments/photo-interval-window-2026-12-04/plan.md, 결과를 열기 전에 만들어 고정).

쓰는 법: python -I scripts/judge-size/score_cells.py <실험 폴더> <내보낼 폴더> [--final]
실험 폴더 안:
  kw/i<간격ms>/r<번>/<영상>/raw.jsonl, kw-<영상>.keywords.world.jsonl      사진 단계(scripts/keyword-video.ts)
  cells/i<간격ms>/n<장수>/r<번>/exam.json, judge.jsonl                       칸마다 시험지와 판단 AI 답(scripts/judge-size/judge-closed.ts)
--final 이 없으면 1차: 칸마다 있는 판의 평균으로 후보를 뽑는다. --final 이면 3판이 다 있는 칸 가운데서 최적을 고른다.

세는 것(계획서 «세는 것»과 같다)
  사건 잡음: 시험지에서 정답 상태(모름 제외, TV 포함)가 이어진 구간이 사건. 사건 시작부터 다음 사건 전까지 그 상태를 한 번이라도 답하면 잡음(늦게 맞혀도 잡음).
  마시기 10개 기준: 위에서 TV 사건 2개를 뺀 값.
  오경보: «모름»이 아닌 답인데 정답도 아니고 사건 창 안의 맞음도 아닌 것. 맞은 문제: 정답 목록(마신 뒤 구간은 «모름» 포함)에 있거나 사건 창 안에서 그 사건 상태를 답한 것.
  늦음: 잡은 사건마다 정답표의 사건 시작부터 처음 맞게 답한 문제의 영상 초까지(초), 중간값. 점수에는 안 쓰고 규칙 2에만 쓴다.
  사진 단계는 영상이 끝난 뒤 찍은 사진(꼬리)을 빼고 센다.
최적 고르는 규칙(계획서, 결과 보기 전에 고정)
  0. (없음) 모으는 시간이 사진 AI 답 시간보다 짧은 칸은 표에 «참고» 표시(×)만 하고 후보에서 빼지 않는다(석준 결정 12-04: 예상을 믿지 않고 20칸을 다 잰다).
  1. 사건 잡음이 (20칸 중) 가장 많은 칸보다 1개 이내, 오경보가 가장 적은 칸보다 2문제 이내로 많고, 그 간격에서 시간 초과로 버려진 사진이 5% 이하인 칸(답 모양 깨짐은 간격과 무관해서 뺀다).
  2. 위 후보 중 늦음 중간값이 가장 빠른 칸보다 4초 넘게 느린 칸은 뺀다.
  3. 남은 칸 중 실제 간격이 가장 긴 칸(사진 AI 호출이 가장 적음), 같으면 장수가 가장 작은 칸.
  4. 후보가 없으면 «지금 값(2초, 5장)이 가장 낫다».
"""
import csv
import json
import re
import statistics
import sys
from pathlib import Path

ROOT, OUT = Path(sys.argv[1]), Path(sys.argv[2])
FINAL = "--final" in sys.argv
OUT.mkdir(parents=True, exist_ok=True)
GT = json.loads((Path(__file__).resolve().parents[2] / "docs/experiments/judge-model-size-2026-12-03/gt-spans.json").read_text(encoding="utf-8"))
CLIPS = ["water", "water2", "sink", "tv", "reenter"]
TV = lambda s: s.startswith("watching_tv")
MAX_TMO = 0.05  # 시간 초과로 버려진 사진 비율의 한계(사진 AI가 간격을 못 따라가는지). 답 모양 깨짐은 간격과 무관해서 제외(12-04 고침, 계획서 «기준을 바꾼 기록»)


def jl(p):
    return [json.loads(l) for l in open(p, encoding="utf-8") if l.strip()]


def q(xs, p):
    return statistics.quantiles(xs, n=100)[p - 1] if len(xs) > 1 else (xs[0] if xs else None)


def answer_ok(raw):
    s = re.sub(r"^```(json)?|```$", "", (raw or "").strip()).strip()
    if not s:
        return False
    try:
        d = json.loads(s)
    except ValueError:
        return False
    return isinstance(d, dict) and "state" in d


def events_of(exam):
    gt = {d["day"]: [(a, s) for a, b, s in d["primary"] if s != "unknown"] for d in GT["days"]}
    out = []
    for day in sorted({r["day"] for r in exam}):
        rows = sorted([r for r in exam if r["day"] == day], key=lambda r: r["i"])
        runs = []
        for r in rows:
            p = r["primary"]
            if p == "unknown":
                continue
            if runs and runs[-1]["state"] == p:
                runs[-1]["last"] = r["i"]
                continue
            runs.append({"day": day, "clip": r["clip"], "state": p, "first": r["i"], "last": r["i"], "first_orig": r["orig"]})
        for k, e in enumerate(runs):
            e["until"] = runs[k + 1]["first"] if k + 1 < len(runs) else rows[-1]["i"] + 1
            g = gt.get(day, [])
            e["start"] = g[k][0] if len(g) == len(runs) else e["first_orig"]
        out += runs
    return out


def score_cell_run(exam, judge):
    events = events_of(exam)
    by = {(r["day"], r["i"]): r for r in judge}
    orig = {(r["day"], r["i"]): r["orig"] for r in exam}
    caught, lat, excused = [], [], set()
    for e in events:
        first_hit = None
        for i in range(e["first"], e["until"]):
            r = by.get((e["day"], i))
            if r and r["said"] == e["state"]:
                excused.add((e["day"], i))
                first_hit = i if first_hit is None else first_hit
        caught.append(first_hit is not None)
        if first_hit is not None:
            lat.append(max(0.0, orig[(e["day"], first_hit)] - e["start"]))
    ok = [r for r in judge if r["correct"] or (r["day"], r["i"]) in excused]
    false = [r for r in judge if r["said"] != "unknown" and not (r["correct"] or (r["day"], r["i"]) in excused)]
    ms = [r["ms"] / 1000 for r in judge]
    return {"caught": sum(caught), "caught_drink": sum(c for c, e in zip(caught, events) if not TV(e["state"])), "events": len(events),
            "events_drink": sum(not TV(e["state"]) for e in events), "ok": len(ok), "n": len(judge), "false": len(false),
            "fail": sum(not answer_ok(r.get("raw")) for r in judge), "ms": ms, "lat": lat, "lines": [len(r["text"].split("\n")) for r in exam]}


def photo_stats(iv):
    """간격 하나의 사진 단계(영상 5개 × 있는 판): 영상이 끝나기 전에 찍은 사진만 센다."""
    gaps, vlm, res = [], [], {}
    for rd in sorted((ROOT / "kw" / f"i{iv}").glob("r*")):
        for c in CLIPS:
            d = rd / c
            if not (d / "raw.jsonl").exists():
                continue
            w = jl(d / f"kw-{c}.keywords.world.jsonl")
            end = max(r["sec"] for r in w)
            ended_at = min(r["at"] for r in w if r["sec"] >= end - 0.01)
            rows = jl(d / "raw.jsonl")
            cap = sorted(int(x["capturedAtMs"]) for x in rows if x["kind"] == "photo" and int(x["capturedAtMs"]) <= ended_at)
            gaps += [(b - a) / 1000 for a, b in zip(cap, cap[1:])]
            for x in rows:
                if x["kind"] == "photo" and int(x["capturedAtMs"]) <= ended_at:
                    res[x["result"]] = res.get(x["result"], 0) + 1
                elif x["kind"] == "call" and x.get("ok") and int(x["sentAt"]) <= ended_at:
                    vlm.append(x["ms"] / 1000)
    total = sum(res.values())
    return {"actual": statistics.median(gaps) if gaps else None, "n": total, "res": res, "drop": (total - res.get("ok", 0)) / total if total else None, "tmo": res.get("timeout", 0) / total if total else None,
            "med": statistics.median(vlm) if vlm else None, "p95": q(vlm, 95), "max": max(vlm) if vlm else None}


def mean(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def write(name, rows):
    with open(OUT / f"{name}.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    cell = lambda v: f"{v:.2f}" if isinstance(v, float) else ("—" if v is None else str(v))
    md = ["| " + " | ".join(rows[0]) + " |", "|" + "---|" * len(rows[0])] + ["| " + " | ".join(cell(v) for v in r.values()) + " |" for r in rows]
    (OUT / f"{name}.md").write_text("\n".join(md) + "\n", encoding="utf-8")


ivs = sorted({int(p.name[1:]) for p in (ROOT / "cells").glob("i*")}, reverse=True)
photo = {iv: photo_stats(iv) for iv in ivs}
rows, cells = [], {}
for iv in ivs:
    for np_ in sorted((ROOT / "cells" / f"i{iv}").glob("n*"), key=lambda p: int(p.name[1:])):
        n = int(np_.name[1:])
        per, seq = [], []
        for rd in sorted(np_.glob("r*")):
            if (rd / "exam.json").exists() and (rd / "judge.jsonl").exists():
                per.append(score_cell_run(json.loads((rd / "exam.json").read_text(encoding="utf-8")), jl(rd / "judge.jsonl")))
                seq.append((rd / "sequential.flag").exists())
        if not per:
            continue
        alone = any(seq)  # 혼자 돌린 판이 있으면 판단 시간은 그 판들만, 없으면 병렬로 잰 값
        ms = [m for p, sq in zip(per, seq) if sq or not alone for m in p["ms"]]
        win = n * photo[iv]["actual"] if photo[iv]["actual"] else None
        c = {"iv": iv, "n": n, "runs": len(per), "actual": photo[iv]["actual"], "window": win, "dead": win is not None and photo[iv]["med"] is not None and win < photo[iv]["med"],
             "caught": mean([p["caught"] for p in per]), "caught_drink": mean([p["caught_drink"] for p in per]), "events": per[0]["events"], "events_drink": per[0]["events_drink"],
             "false": mean([p["false"] for p in per]), "ok": mean([p["ok"] for p in per]), "nq": per[0]["n"], "fail": mean([p["fail"] for p in per]),
             "ms_med": statistics.median(ms), "ms_p95": q(ms, 95), "lines": mean([mean(p["lines"]) for p in per]),
             "lat": mean([statistics.median(p["lat"]) if p["lat"] else None for p in per]), "drop": photo[iv]["drop"], "tmo": photo[iv]["tmo"]}
        c["ms_kind"] = "혼자" if alone else "병렬"
        rng = lambda k: f"{min(p[k] for p in per):g}~{max(p[k] for p in per):g}"
        c["caught_rng"], c["false_rng"] = rng("caught"), rng("false")
        cells[(iv, n)] = c
        rows.append({"간격 설정(ms)": iv, "실제 간격 중간값(초)": c["actual"], "장수": n, "모으는 시간(초)": win, "참고: 모으는 시간이 사진 AI 답 중간값보다 짧음": "예" if c["dead"] else "",
                     "판 수": c["runs"], f"사건 잡음({c['events']}개 중)": c["caught"], "사건 잡음 판별 범위": c["caught_rng"], f"마시기만({c['events_drink']}개 중)": c["caught_drink"], "오경보": c["false"], "오경보 판별 범위": c["false_rng"],
                     f"맞은 문제({c['nq']}개 중)": c["ok"], "답 실패": c["fail"], "판단 시간 측정": c["ms_kind"], "판단 시간 중간값(초)": c["ms_med"], "판단 시간 95%(초)": c["ms_p95"],
                     "글 줄 수 평균": c["lines"], "늦음 중간값(초)": c["lat"], "버려진 사진 비율(%)": None if c["drop"] is None else 100 * c["drop"], "시간 초과로 버려진 비율(%)": None if c["tmo"] is None else 100 * c["tmo"]})
write("칸표", rows)
write("사진표", [{"간격 설정(ms)": iv, "실제 간격 중간값(초)": p["actual"], "사진 수": p["n"], "반영": p["res"].get("ok", 0),
                 "버려짐(원인별)": ", ".join(f"{k} {v}" for k, v in sorted(p["res"].items()) if k != "ok") or "없음", "버려진 비율(%)": None if p["drop"] is None else 100 * p["drop"], "시간 초과 비율(%)": None if p["tmo"] is None else 100 * p["tmo"],
                 "사진 AI 중간값(초)": p["med"], "95%(초)": p["95"] if "95" in p else p["p95"], "최대(초)": p["max"]} for iv, p in photo.items()])

# ── 최적 고르기 ──
pool = [c for c in cells.values() if (not FINAL or c["runs"] >= 3)]
live = list(pool)
log = []
if not live:
    pick, cand = None, []
else:
    best, minf = max(c["caught"] for c in live), min(c["false"] for c in live)
    cand = [c for c in live if c["caught"] >= best - 1 and c["false"] <= minf + 2 and (c["tmo"] or 0) <= MAX_TMO]
    log.append(f"규칙 1: 사건 잡음 최고 {best:.2f}, 오경보 최저 {minf:.2f} → 후보 {len(cand)}칸")
    if cand:
        fast = min((c["lat"] for c in cand if c["lat"] is not None), default=None)
        if fast is not None:
            cand = [c for c in cand if c["lat"] is None or c["lat"] <= fast + 4]
        log.append(f"규칙 2: 늦음이 가장 빠른 후보({fast:.2f}초)보다 4초 넘게 느린 칸 뺌 → {len(cand)}칸")
    cand.sort(key=lambda c: (-c["actual"], c["n"]))
    pick = cand[0] if cand else None
name = lambda c: f"간격 {c['actual']:.2f}초(설정 {c['iv']}ms) × {c['n']}장({c['window']:.1f}초)"
lines = ["# 최적 고르기 (" + ("최종: 3판이 다 있는 칸만" if FINAL else "1차: 있는 판의 평균") + ")", ""] + [f"- {x}" for x in log]
lines += ["", "**결과: " + (name(pick) if pick else "후보 없음 → 지금 값(2초, 5장)이 가장 낫다") + "**", ""]
if not FINAL:
    ordered = sorted([c for c in live if (c["tmo"] or 0) <= MAX_TMO], key=lambda c: (-c["caught"], c["false"]))
    first = ([c for c in ordered if c in cand] + [c for c in ordered if c not in cand])[:5]  # 규칙 1 후보가 5칸보다 적으면 사건 잡음 순서로 채운다(12-04)
    lines += ["2·3번째 판을 풀 후보(사건 잡음이 많은 순서, 최대 5칸):"] + [f"- {name(c)}: 사건 잡음 {c['caught']:.2f}, 오경보 {c['false']:.2f}" for c in first]
    (OUT / "후보.json").write_text(json.dumps([{"iv": c["iv"], "n": c["n"]} for c in first], ensure_ascii=False), encoding="utf-8")
if pick is not None and pick["ms_kind"] == "혼자" and pick["ms_med"] > 2.0:
    lines += ["", f"⚠ 경고: 고른 칸의 판단 시간 중간값이 {pick['ms_med']:.2f}초로 판단 AI를 부르는 간격(2초)보다 길다. 판단이 밀릴 수 있다."]
elif pick is not None and pick["ms_kind"] != "혼자":
    lines += ["", "참고: 고른 칸의 판단 시간은 병렬로 잰 값이라 부풀어 있다. 혼자 돌려 잰 값은 최종 단계에서 확인한다."]
lines += ["", "후보 전체(위 순서):"] + [f"- {name(c)}: 사건 잡음 {c['caught']:.2f}, 마시기만 {c['caught_drink']:.2f}, 오경보 {c['false']:.2f}, 늦음 {c['lat']}" for c in cand]
(OUT / "선택.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

# ── 그림 ──
try:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib import font_manager

    f = "C:/Windows/Fonts/malgun.ttf"
    if Path(f).exists():
        font_manager.fontManager.addfont(f)
        plt.rcParams["font.family"] = font_manager.FontProperties(fname=f).get_name()
    plt.rcParams["axes.unicode_minus"] = False
    ns = sorted({c["n"] for c in cells.values()})
    fig, ax = plt.subplots(1, 2, figsize=(11, 3.8))
    for a, key, title in ((ax[0], "caught", "사건 잡음(많을수록 좋음)"), (ax[1], "false", "오경보(적을수록 좋음)")):
        grid = [[cells[(iv, n)][key] if (iv, n) in cells else float("nan") for n in ns] for iv in ivs]
        im = a.imshow(grid, cmap="Greens" if key == "caught" else "Reds", aspect="auto")
        a.set_xticks(range(len(ns)), [f"{n}장" for n in ns])
        a.set_yticks(range(len(ivs)), [f"{photo[iv]['actual']:.2f}초" if photo[iv]["actual"] else f"{iv}ms" for iv in ivs])
        a.set_xlabel("모으는 양"); a.set_ylabel("실제 찍힌 간격"); a.set_title(title)
        for yi, iv in enumerate(ivs):
            for xi, n in enumerate(ns):
                if (iv, n) in cells:
                    a.text(xi, yi, f"{cells[(iv, n)][key]:.1f}" + ("×" if cells[(iv, n)]["dead"] else ""), ha="center", va="center", fontsize=8)
        fig.colorbar(im, ax=a, fraction=0.046)
    fig.suptitle("× = 모으는 시간이 그 간격의 사진 AI 답 중간값보다 짧은 칸(참고 표시, 후보에서 빼지 않음)")
    fig.tight_layout()
    fig.savefig(OUT / "그림1-칸별.png", dpi=160)
except ImportError:
    print("matplotlib 없음: 그림 건너뜀")
print("끝", OUT)
