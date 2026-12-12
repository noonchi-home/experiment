"""간격 실험 맞히는 정도(12-08 준비 작업 12번). 속도 시험(live_speed.py) 조건 폴더 하나에서:

    python accuracy.py sheets <조건 폴더>
        처리한 사진 결과(raw/<영상>.jsonl)로 키워드를 다시 만들어 채점하고(acc/keywords.json), 판정 AI를 부른 시각마다
        그때 알던 키워드로 판단 글을 만든다(acc/sheet-ours.jsonl, 같은 시각 정답 키워드 글 acc/sheet-answer.jsonl).
    OPENROUTER_API_KEY=… npx tsx judge_run.ts <앱 사본> <조건 폴더>/acc/sheet-ours.jsonl <조건 폴더>/acc/answers-ours-1.jsonl --answer lines --max-tokens 600
        (answer도 같게, 번호 1~3으로 3번) — 판정 AI 답은 같은 지시문으로 다시 받는다. 속도 시험의 판단 글은 시간을 재려고 미리 만든 글이라서.
    python accuracy.py score <조건 폴더>
        acc/answers-*.jsonl 하나하나(예: ours-1)의 신호를 채점하고 정답 신호마다 로봇이 알게 된 늦음(그 신호를 처음 낸 판단이 끝난 시각 − 정답 시각)을 acc/judge.json에.

그때 알던 키워드 = 키워드 줄을 알게 된 사진(keywords.py known)의 처리가 끝난 시각(photos.jsonl end) ≤ 판정 AI를 부른 시각(judges.jsonl start).
"""
import argparse
import json
from pathlib import Path

import numpy as np

import judge_score as js
import judge_text
import keywords
import score_keywords
from common import RUNTIME, read_raw

R = RUNTIME / "pilot-out"
WORLD = {"kw-water2": R / "final-r0/vggt/kw-water2", "kw-tv": R / "tvsplit/joined",   # 12-07 얼린 3회차와 같은 카메라 길(kw-tv는 세 토막,
         "kw-reenter": R / "final-r0/vggt/kw-reenter", "kw-s3": R / "s3run/vggt/joined"}  # 한 번에 돌린 final-r0은 20초 카메라를 욕실에 둠, decisions.md)
ANSWERS = Path(__file__).resolve().parents[2] / "data" / "answers"


def jsonl(path):
    p = Path(path)
    return [json.loads(x) for x in p.read_text(encoding="utf-8").splitlines() if x] if p.exists() else []


def done_map(photos, raws):
    """사진 시각(raw t) → 그 사진 처리가 끝난 시각(photos end). 두 목록은 처리한 차례로 한 줄씩 쌓인다(live_speed.photo_loop)."""
    if len(photos) != len(raws):
        raise ValueError(f"처리 기록 {len(photos)}줄과 raw {len(raws)}줄이 다르다")
    return {round(r["t"], 3): p["end"] for r, p in zip(raws, photos)}


def judge_times(judges):
    """판정 AI를 부른 시각(start). 실패한 부름은 답이 없었으므로 뺀다."""
    return [j["start"] for j in judges if j.get("error") is None]


def delays(rows, gold, skip, end_of, tol=js.SIGNAL_TOL):
    """정답 신호마다 [초, 이름, 늦음]: 같은 이름 신호를 ±tol초 안에 처음 낸 판단이 끝난 시각 − 정답 시각. 못 낸 정답 신호는 없다."""
    out = {}
    for v, g in gold.items():
        got = sorted((r["t"], at, name) for r in rows if r["video"] == v for at, name, _ in js.row_signals(r))
        out[v] = []
        for t, n in js.gold_of(g, skip.get(v, ())):
            first = next((T for T, at, name in got if name == n and abs(at - t) <= tol), None)
            if first is not None:
                out[v].append([t, n, round(end_of[(v, round(first, 4))] - t, 2)])
    return out


def sheets(cond):
    cond = Path(cond)
    acc = cond / "acc"
    photos, judges = jsonl(cond / "photos.jsonl"), jsonl(cond / "judges.jsonl")
    kw_scores, out = [], {"ours": [], "answer": []}
    for raw in sorted((cond / "raw").glob("*.jsonl")):
        v = raw.stem
        r = keywords.run(raw, acc / "keywords-3d", WORLD[v])
        ans = json.loads((ANSWERS / f"{v}.json").read_text(encoding="utf-8"))
        kw_scores.append(score_keywords.score(ans, r, end=score_keywords.video_end(r)))
        times = judge_times([j for j in judges if j["video"] == v])
        if times:
            done = done_map([p for p in photos if p["video"] == v], read_raw(raw))
            out["ours"] += judge_text.live_sheet(v, "ours", times, r, done)
            out["answer"] += judge_text.live_sheet(v, "answer", times, r)
    acc.mkdir(parents=True, exist_ok=True)
    (acc / "keywords.json").write_text(json.dumps(kw_scores, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    for name, rows in out.items():
        if rows:
            (acc / f"sheet-{name}.jsonl").write_text("".join(json.dumps(q, ensure_ascii=False) + "\n" for q in rows), encoding="utf-8")
    return kw_scores, {k: len(v) for k, v in out.items()}


def score(cond):
    cond = Path(cond)
    acc = cond / "acc"
    end_of = {(j["video"], round(j["start"], 4)): j["end"] for j in jsonl(cond / "judges.jsonl")}
    sig = json.loads(js.SIGNALS.read_text(encoding="utf-8"))
    skip = sig.get("skip", {})
    res = {}
    for f in sorted(acc.glob("answers-*.jsonl")):   # answers-ours-1.jsonl → «ours-1»(다시 묻기 3번, 12-08)
        name = f.stem[len("answers-"):]
        rows = jsonl(f)
        if not rows:
            continue
        gold = {v: g for v, g in sig.items() if v not in ("note", "skip") and any(r["video"] == v for r in rows)}
        app, _ = js.signal_summary(rows, gold, False, skip)
        own, _ = js.signal_summary(rows, gold, True, skip)
        late = delays(rows, gold, skip, end_of)
        d = [x[2] for v in late.values() for x in v]
        res[name] = {"앱이 낸 신호": app, "판정 AI가 고른 신호": {k: v for k, v in own.items() if k != "영상마다"},
                     "형식 실패": js.format_failures(rows), "판단 수": len(rows),
                     "늦음": {"가운데": round(float(np.median(d)), 2) if d else None, "90%": round(float(np.percentile(d, 90)), 2) if d else None,
                            "최대": max(d) if d else None, "정답 신호마다": late}}
    (acc / "judge.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("what", choices=["sheets", "score"])
    ap.add_argument("cond", help="속도 시험 조건 폴더(photos.jsonl·judges.jsonl·raw/)")
    a = ap.parse_args()
    if a.what == "sheets":
        kw, n = sheets(a.cond)
        for r in kw:
            t = r["total"]
            print(f"{r['video']:11s} 잡음 {t['caught']}/{t['answer']} 헛줄 {t['false_n']} ({t['false_per_min']:.1f}/분) 시각차 {t['median_err']}")
        print("판단 글:", n)
    else:
        for name, r in score(a.cond).items():
            print(name, "앱", r["앱이 낸 신호"]["맞음"], "가짜", r["앱이 낸 신호"]["가짜"], "형식 실패", r["형식 실패"], "늦음", r["늦음"]["가운데"], r["늦음"]["90%"], r["늦음"]["최대"])


if __name__ == "__main__":
    main()
