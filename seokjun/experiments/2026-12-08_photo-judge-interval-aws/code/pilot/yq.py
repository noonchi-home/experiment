"""사진 읽기 비교(12-09, ../yolo-vs-qwen-plan.md) 이 PC 도구. <runs> = 서버 S3 out/을 받은 폴더(y-r1·q2-r1·q1-r1 … 폴더).

    python yq.py sheets <runs>     시험지: Y는 실제 설정 키워드로(<y>/acc), 2초마다 사진만으로(<y>-2s/acc), 정답 키워드로(y-r1만).
                                   Q는 q-text.jsonl(q_text.ts 결과)의 글 그대로. 모두 <runs>/sheets/<조건>__<시험지>.jsonl로 모은다.
    python yq.py keywords <runs>   키워드 채점(score_keywords.py): Y는 다시 만든 키워드, Q는 q-text.jsonl 줄을 사건으로 바꾸고 Q_MAP으로 낱말을 맞춘 뒤.
    python yq.py score <runs>      신호 채점: <runs>/answers/<조건>__<시험지>-<i>.jsonl → 맞힘·가짜·늦음.
    python yq.py speed <runs>      속도: 사진 한 장·사진 늦음·못 읽은 사진·판단 한 번·GPU.
    python yq.py report <runs> <결과.md>   뽑은 키워드(문서에는 조건마다 1회차, 파일은 실행마다 <runs>/키워드/)와 속도 표(3번의 가운데 값과 범위). 채점은 없다.

Y 실제 설정 = 인정·새 물건·다시 시작 1.0초, 바라봄 끝 0.5초, 몸 줄 끝 1.0초(간격 실험 p0.5-fixed2-start2와 키워드·시험지가 같음을 확인).
늦음 = 신호를 처음 낸 판단 시각 + 그 실행의 판단 한 번 가운데 시간 − 정답 시각(두 방식 같은 식).
"""
import json
import re
import shutil
import statistics
import sys
from pathlib import Path

import keywords_rules as k

k.START_S = k.RESTART_S = k.NEW_S = 1.0
k.END_S, k.BODY_END_S = 0.5, 1.0
import accuracy  # noqa: E402  keywords·objects가 위 값을 가져가도록 이 뒤에 부른다
import judge_score as js  # noqa: E402
import judge_text  # noqa: E402
import keywords  # noqa: E402
import objects  # noqa: E402
import score_keywords  # noqa: E402

assert keywords.START_S == keywords.RESTART_S == objects.NEW_S == 1.0 and keywords.END_S == 0.5 and keywords.BODY_END_S == 1.0

V = "kw-water2"
ANS = accuracy.ANSWERS
TOGETHER = {"holding", "mouth_on", "placed_on", "sitting_on", "standing_at", "not_visible"}   # 두 방식이 다 쓸 수 있는 관계
# Q 줄 → 정답 낱말(Q 결과를 보기 전에 정함, decisions.md 12-09). 나머지 관계(방·내용물·TV·시연자 들기)는 정답 키워드에 없는 종류라 채점하지 않는다.
Q_FURN = {"table": "dining_table", "counter": "sink_counter"}
Q_KEEP = TOGETHER | {"lying_on"}
PERSON_ONLY = {"holding", "mouth_on", "sitting_on", "lying_on", "standing_at", "not_visible"}


def jsonl(p):
    p = Path(p)
    return [json.loads(x) for x in p.read_text(encoding="utf-8").splitlines() if x.strip()] if p.exists() else []


def write_jsonl(p, rows):
    Path(p).parent.mkdir(parents=True, exist_ok=True)
    Path(p).write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")


def conds(runs, prefix):
    return sorted(d for d in Path(runs).iterdir() if d.is_dir() and re.fullmatch(rf"{prefix}-r\d", d.name))


# ── 시험지 ──
def two_second(y):
    """Y 실행에서 영상 2초 배수 시각 사진만 남긴 조건 폴더(<y>-2s). 처리 기록과 사진 결과를 같은 차례로 함께 고른다."""
    d = y.parent / f"{y.name}-2s"
    shutil.rmtree(d, ignore_errors=True)
    (d / "raw").mkdir(parents=True)
    for f in ("info.json", "judges.jsonl"):
        shutil.copy(y / f, d / f)
    raws, photos = jsonl(y / "raw" / f"{V}.jsonl"), jsonl(y / "photos.jsonl")
    keep = [i for i, r in enumerate(raws) if abs(r["t"] / 2 - round(r["t"] / 2)) < 1e-6]
    write_jsonl(d / "raw" / f"{V}.jsonl", [raws[i] for i in keep])
    write_jsonl(d / "photos.jsonl", [photos[i] for i in keep])
    return d


def q_sheet(q):
    states = json.loads((ANS / "states.json").read_text(encoding="utf-8"))[V]
    rows = [judge_text.question(V, states, r["sec"], r["text"]) for r in jsonl(q / "q-text.jsonl")]
    write_jsonl(q / "acc" / "sheet-ours.jsonl", rows)
    return rows


def sheets(runs):
    runs = Path(runs)
    out = runs / "sheets"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir()
    for y in conds(runs, "y"):
        for d in (y, two_second(y)):
            print(d.name, accuracy.sheets(d)[1])
            shutil.copy(d / "acc" / "sheet-ours.jsonl", out / f"{d.name}__ours.jsonl")
        if y.name == "y-r1":
            shutil.copy(y / "acc" / "sheet-answer.jsonl", out / "y-r1__answer.jsonl")
    for q in conds(runs, "q2") + conds(runs, "q1"):
        print(q.name, len(q_sheet(q)))
        shutil.copy(q / "acc" / "sheet-ours.jsonl", out / f"{q.name}__ours.jsonl")


# ── 키워드 채점 ──
HMS = r"(\d\d):(\d\d):(\d\d)"
LINE = re.compile(rf"^{HMS} (start|end) (\{{.*\}})$")
ONGOING = re.compile(rf"^\[ongoing\] (\{{.*\}}) since {HMS}")


def q_atom(atom):
    """Q 줄 하나 → 정답 낱말 줄(채점 안 하는 줄은 None)."""
    p = re.findall(r"\{([^}]*)\}", atom)
    s, r, o = (p + [None])[:3]
    if r == "inside":
        r = "placed_on"           # 정답은 싱크대 안 컵을 placed_on sink_counter로 적었다
    if r == "standing_at":
        o = None                  # 정답 서 있음은 대상 없음
    o = Q_FURN.get(o, o)
    if r not in Q_KEEP or (r in PERSON_ONLY and s != "person"):
        return None
    return "".join(f"{{{x}}}" for x in (s, r, o) if x is not None)


def q_result(q, end, as_is=False):
    """q-text.jsonl(2초마다 글) → keywords.py 결과 모양 {"events", "objects", "end"}: 모든 글의 start·end 줄과 [ongoing] 시작 시각을 모은다."""
    sec = lambda h, m, s: int(h) * 3600 + int(m) * 60 + int(s)
    ev = set()
    for row in jsonl(q / "q-text.jsonl"):
        for ln in row["text"].splitlines():
            if m := LINE.match(ln):
                ev.add((sec(m[1], m[2], m[3]), m[4], m[5]))
            elif m := ONGOING.match(ln):
                ev.add((sec(m[2], m[3], m[4]), "start", m[1]))
    out = [{"t": float(t), "kind": kind, "atom": a} for t, kind, raw in sorted(ev, key=lambda e: (e[0], e[1] == "start"))
           if t < end and (a := (raw if as_is else q_atom(raw))) is not None]   # 영상이 끝난 뒤(재생 끝 화면)에 생긴 줄은 뺀다(12-09)
    return {"events": out, "objects": [], "end": end}


def kw_summary(r):
    t, kw = r["total"], r["keywords"]
    both = [x for name, x in kw.items() if name in TOGETHER]
    return {"잡음": f"{t['caught']}/{t['answer']}", "헛줄": t["false_n"], "시각 차이": t["median_err"],
            "둘 다 쓰는 관계 잡음": f"{sum(x['caught'] for x in both)}/{sum(x['answer'] for x in both)}",
            "관계마다": {name: f"{x['caught']}/{x['answer']} 헛줄 {x['false_n']}" for name, x in sorted(kw.items())}}


def keyword_scores(runs):
    runs = Path(runs)
    ans = json.loads((ANS / f"{V}.json").read_text(encoding="utf-8"))
    end = json.loads((runs / "y-r1" / "acc" / "keywords.json").read_text(encoding="utf-8"))[0]["end"]
    res = {}
    for y in conds(runs, "y"):
        for d in (y, y.parent / f"{y.name}-2s"):
            res[d.name] = kw_summary(json.loads((d / "acc" / "keywords.json").read_text(encoding="utf-8"))[0])
    for q in conds(runs, "q2") + conds(runs, "q1"):
        r = q_result(q, end)
        (q / "acc").mkdir(exist_ok=True)
        (q / "acc" / "keywords-events.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
        res[q.name] = kw_summary(score_keywords.score(ans, r, end=end))
    (runs / "keywords.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    for name, x in res.items():
        print(name, "잡음", x["잡음"], "헛줄", x["헛줄"], "둘 다 쓰는 관계", x["둘 다 쓰는 관계 잡음"], "시각 차이", x["시각 차이"])
    return res


# ── 신호 채점 ──
def judge_rows(runs, cond):
    base = cond.split("-2s")[0]
    d = Path(runs) / base
    return jsonl(d / "judges.jsonl") or jsonl(d / "judge" / "judges.jsonl")


def judge_s(rows):
    ms = [j["ms"] for j in rows if j.get("error") is None]
    return statistics.median(ms) / 1000 if ms else None


def signal_scores(runs):
    runs = Path(runs)
    sig = json.loads(js.SIGNALS.read_text(encoding="utf-8"))
    skip = sig.get("skip", {})
    gold = {V: sig[V]}
    res = {}
    for f in sorted((runs / "answers").glob("*.jsonl")):
        cond, rest = f.stem.split("__")
        sheet, i = rest.rsplit("-", 1)
        rows = jsonl(f)
        med = judge_s(judge_rows(runs, cond))
        end_of = {(r["video"], round(r["t"], 4)): r["t"] + med for r in rows}
        app, _ = js.signal_summary(rows, gold, False, skip)
        late = [x[2] for x in accuracy.delays(rows, gold, skip, end_of)[V]]
        res.setdefault(f"{cond}__{sheet}", {})[i] = {"맞힘": app["맞음"], "가짜": app["가짜"], "형식 실패": js.format_failures(rows),
                                                    "판단 수": len(rows), "늦음 가운데": round(statistics.median(late), 2) if late else None}
    (runs / "signals.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    for name, x in res.items():
        print(name, " | ".join(f"{v['맞힘']} 가짜 {v['가짜']} 늦음 {v['늦음 가운데']}" for _, v in sorted(x.items())))
    return res


# ── 속도 ──
def gpu(path, t0=None, t1=None):
    """nvidia-smi 줄(시각, 메모리 MiB, 사용률 %) → (메모리 최대, 사용률 평균). t0·t1(유닉스 초)이 있으면 그 사이만."""
    from datetime import datetime, timezone
    mem, util = [], []
    for ln in Path(path).read_text(encoding="utf-8").splitlines():
        p = [x.strip() for x in ln.split(",")]
        if len(p) < 3:
            continue
        at = datetime.strptime(p[0], "%Y/%m/%d %H:%M:%S.%f").replace(tzinfo=timezone.utc).timestamp()
        if t0 is not None and not (t0 <= at <= t1):
            continue
        mem.append(int(p[1]))
        util.append(int(p[2]))
    return (max(mem), round(statistics.mean(util), 1)) if mem else (None, None)


def pct(xs, q):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(q * (len(xs) - 1))))] if xs else None


def speed(runs):
    runs = Path(runs)
    res = {}
    for y in conds(runs, "y"):
        ph, jd = jsonl(y / "photos.jsonl"), jsonl(y / "judges.jsonl")
        tot = [p["total_ms"] for p in ph]
        mem, util = gpu(y / "gpu.csv")
        res[y.name] = {"사진 간격": 0.5, "읽은 사진": len(ph), "못 읽은 사진": sum(p["dropped_after"] for p in ph),
                       "사진 한 장 ms": round(statistics.median(tot), 1), "사진 한 장 95% ms": pct(tot, 0.95),
                       "사진 늦음 s": round(statistics.median([p["end"] - p["due"] for p in ph]), 2),
                       "판단 ms": round(judge_s(jd) * 1000, 1), "판단 95% ms": pct([j["ms"] for j in jd if j.get("error") is None], 0.95),
                       "판단 실패": sum(j.get("error") is not None for j in jd), "GPU 메모리 MiB": mem, "GPU 사용률 %": util}
    for q in conds(runs, "q2") + conds(runs, "q1"):
        raw, jd = jsonl(q / "raw.jsonl"), jsonl(q / "judge" / "judges.jsonl")
        calls = [r for r in raw if r["kind"] == "call"]
        photos = [r for r in raw if r["kind"] == "photo"]
        ok = [r for r in photos if r.get("result") == "ok"]
        world = jsonl(q / f"{V}.keywords.world.jsonl")
        end = max(r["sec"] for r in world)
        v0 = statistics.median([r["at"] - r["sec"] * 1000 for r in world if r["sec"] < end]) / 1000
        mem, util = gpu(q / "gpu.csv", v0, v0 + end)
        why = {}
        for r in photos:
            why[r.get("result")] = why.get(r.get("result"), 0) + 1
        ms = [c["ms"] for c in calls if c.get("ok")]
        res[q.name] = {"사진 간격": 2.0 if q.name.startswith("q2") else 1.0, "읽은 사진": len(ok), "못 읽은 사진": len(photos) - len(ok),
                       "사진 결과": why, "사진 한 장 ms": round(statistics.median(ms), 1) if ms else None, "사진 한 장 95% ms": pct(ms, 0.95),
                       "사진 늦음 s": round(statistics.median([(r["at"] - r["capturedAtMs"]) / 1000 for r in ok]), 2) if ok else None,
                       "판단 ms": round(judge_s(jd) * 1000, 1) if jd else None, "판단 95% ms": pct([j["ms"] for j in jd if j.get("error") is None], 0.95),
                       "판단 실패": sum(j.get("error") is not None for j in jd), "GPU 메모리 MiB": mem, "GPU 사용률 %": util,
                       "작은 YOLO(CPU) ms": round(statistics.median([r["ms"] for r in raw if r["kind"] == "yolo"]), 1) if any(r["kind"] == "yolo" for r in raw) else None}
    (runs / "speed.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    for name, x in res.items():
        print(name, {k2: v for k2, v in x.items() if k2 != "사진 결과"})
    return res


# ── 결과 문서(뽑은 키워드·속도) ──
NAMES = {"y": "YOLO 0.5초마다", "q2": "Qwen 2초마다", "q1": "Qwen 1초마다"}


def spans_of(runs, name, end):
    d = Path(runs) / name
    if name.startswith("y"):
        r = json.loads((d / "acc" / "keywords-3d" / f"{V}.json").read_text(encoding="utf-8"))
    else:
        r = q_result(d, end, as_is=True)
    return sorted(score_keywords.our_spans(r, end), key=lambda x: (x[3], x[1]))


def report(runs, out):
    runs = Path(runs)
    sp = speed(runs)
    end = json.loads((runs / "y-r1" / "info.json").read_text(encoding="utf-8"))["videos"][V]["dur"]
    rng = lambda xs: "—" if not xs else (f"{statistics.median(xs):g}" if min(xs) == max(xs) else f"{statistics.median(xs):g} ({min(xs):g}~{max(xs):g})")
    cols = [("사진 한 장 읽는 시간(ms)", "사진 한 장 ms"), ("찍고 결과 나오기까지(초)", "사진 늦음 s"), ("읽은 사진(장)", "읽은 사진"),
            ("못 읽고 넘긴 사진(장)", "못 읽은 사진"), ("판정 AI 한 번(ms)", "판단 ms"), ("GPU 메모리 최대(MiB)", "GPU 메모리 MiB"), ("GPU 사용률 평균(%)", "GPU 사용률 %")]
    md = [f"# 사진 읽기 비교 — 뽑은 키워드와 속도 (kw-water2, {end:g}초, 2026-12-09)", "",
          "채점은 아직 하지 않았다. 같은 GPU 서버(L40S)에서 영상을 실제 빠르기로 흘리며 사진 읽기와 판정 AI(2초마다)를 함께 돌렸다. 조건마다 3번, 표는 가운데 값(가장 낮은 값~가장 높은 값).", "",
          "## 속도", "", "| 방식 | " + " | ".join(c for c, _ in cols) + " |", "|---|" + "---|" * len(cols)]
    for pre in ("y", "q2", "q1"):
        rs = [v for kname, v in sp.items() if kname.startswith(pre + "-r")]
        if rs:
            md.append(f"| {NAMES[pre]} | " + " | ".join(rng([r[k2] for r in rs if r[k2] is not None]) for _, k2 in cols) + " |")
    md += ["", "- YOLO의 사진 한 장 = YOLOE(물건)·RTMW(몸 관절)·Gaze-LLE(시선) 합. Qwen의 사진 한 장 = Qwen에 사진 한 장을 보내고 답을 받기까지(main은 CPU의 작은 YOLO도 함께 돌림).",
           "- 판정 AI 한 번 = 같은 판단 글(YOLO 0.5초 키워드)을 2초마다 보낸 시간. 사진 읽기가 GPU를 얼마나 잡아먹는지 보려고 둘 다 같은 글을 보냈다.", ""]
    kdir = runs / "키워드"   # 실행마다 뽑은 키워드 줄(낱말 그대로, 채점 없음): 사용자가 직접 정확도를 잰다(12-09)
    kdir.mkdir(exist_ok=True)
    for d in conds(runs, "y") + conds(runs, "q2") + conds(runs, "q1"):
        write_jsonl(kdir / f"{d.name}.jsonl", [{"s": s_, "r": r_, "o": o_, "start": round(t0, 2), "end": round(t1, 2)} for s_, r_, o_, t0, t1 in spans_of(runs, d.name, end)])
    md += [f"뽑은 키워드 파일: `키워드/<실행>.jsonl`(실행마다, 한 줄에 주어 s·관계 r·대상 o·시작 초·끝 초). Qwen 실행의 2초마다 판단 글 그대로는 `<실행>/q-text.jsonl`.", ""]
    for pre in ("y", "q2", "q1"):
        name = f"{pre}-r1"
        if not (runs / name).exists():
            continue
        md += [f"## 뽑은 키워드 — {NAMES[pre]} (1회차, 낱말 그대로)", "", "| 시작(초) | 끝(초) | 줄 |", "|---|---|---|"]
        md += [f"| {t0:.1f} | {t1:.1f} | `{{{s_}}}{{{r_}}}" + (f"{{{o_}}}" if o_ else "") + "` |" for s_, r_, o_, t0, t1 in spans_of(runs, name, end)]
        md.append("")
    Path(out).write_text("\n".join(md) + "\n", encoding="utf-8")
    print("썼음", out)


if __name__ == "__main__":
    if sys.argv[1] == "report":
        report(sys.argv[2], sys.argv[3])
    else:
        {"sheets": sheets, "keywords": keyword_scores, "score": signal_scores, "speed": speed}[sys.argv[1]](sys.argv[2])
