"""판정 AI 답 채점 (judge-plan.md 5절). 돌리기 전에 정한 규칙이고 결과를 보고 바꾸지 않는다.

    python judge_score.py <답.jsonl> [<답.jsonl> ...] [--vs <답.jsonl> ...]

- 정답 = answers/states.json(앱 «done» 뜻). 판정 AI 답(활동마다 상태 하나인 목록)에서 그 영상 활동의 상태, 없으면 unknown.
- 맞음 = 정답 상태, 또는 2초 전 정답 상태(바뀐 뒤 판단 한 번은 늦어도 됨), 또는 «둘 다 맞음» 구간의 상태.
- 주 점수 = 균형 정답률: 정답 상태(unknown·X ongoing·X done)마다 맞힌 비율의 평균.
- --vs를 주면 차이(앞 − 뒤)와 95% 범위(같은 영상 10초 구간 단위로 다시 뽑기 10,000번)를 낸다.
"""
import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

STATES = Path(__file__).resolve().parent.parent / "answers" / "states.json"
LAG = 2.0     # 판단 간격 한 번
BLOCK = 10.0  # 다시 뽑기 구간(초)


def state_at(day, x):
    for a, b, s in day["primary"]:
        if a <= x <= b:
            return s
    return day["primary"][-1][2] if x > day["primary"][-1][1] else None


def answered(row):
    return row.get("states") or ([row["state"]] if row.get("state") else [])


def predicted(row, activity):
    return next((s for s in answered(row) if s.split(" ")[0] == activity), "unknown")


def accepted(day, T):
    ok = {state_at(day, T)}
    if T - LAG >= 0:
        ok.add(state_at(day, T - LAG))
    ok |= {s for a, b, s in day["also"] if a <= T <= b}
    return ok


def balanced(rows):
    """rows = [(정답 상태, 맞음)] → 정답 상태마다 맞힌 비율의 평균."""
    by = defaultdict(list)
    for s, ok in rows:
        by[s].append(ok)
    return float(np.mean([np.mean(v) for v in by.values()]))


def judge(rows, states):
    """답 줄마다 (영상, 시각, 정답 상태, 답 상태, 맞음)."""
    out = []
    for r in rows:
        day = states[r["video"]]
        p = predicted(r, day["activity"])
        out.append((r["video"], r["t"], state_at(day, r["t"]), p, p in accepted(day, r["t"])))
    return out


def load(path):
    return [json.loads(l) for l in open(path, encoding="utf-8")]


def summary(path, states):
    rows = load(path)
    j = judge(rows, states)
    fails = sum(any(x.startswith(("LLM 실패", "답이 JSON")) for x in r["rejected"]) for r in rows)
    other = sum(any(s.split(" ")[0] != states[r["video"]]["activity"] for s in answered(r)) for r in rows)
    per = {v: round(balanced([(g, ok) for vv, t, g, p, ok in j if vv == v]), 3) for v in states if any(x[0] == v for x in j)}
    cls = defaultdict(list)
    for v, t, g, p, ok in j:
        cls[g].append(ok)
    return {"file": str(path), "judgments": len(rows), "balanced": round(balanced([(g, ok) for _, _, g, _, ok in j]), 3),
            "per_video": per, "per_state": {k: f"{sum(v)}/{len(v)}" for k, v in sorted(cls.items())}, "answer_failures": fails,
            "other_activity_answers": other}, j


def diff_ci(js_a, js_b, n=10_000, seed=0):
    """판단 줄 짝(같은 영상·시각) 차이: 균형 정답률(a 평균 − b 평균)과 10초 구간 다시 뽑기 95% 범위."""
    def keyed(js):
        return [{(v, t): (g, ok) for v, t, g, p, ok in j} for j in js]
    A, B = keyed(js_a), keyed(js_b)
    keys = sorted(A[0])
    blocks = defaultdict(list)
    for k in keys:
        blocks[(k[0], int(k[1] // BLOCK))].append(k)
    names = sorted(blocks)

    def score(sel):
        sa = np.mean([balanced([a[k] for k in sel]) for a in A])
        sb = np.mean([balanced([b[k] for k in sel]) for b in B])
        return sa - sb
    rng = np.random.default_rng(seed)
    boot = [score([k for i in rng.integers(0, len(names), len(names)) for k in blocks[names[i]]]) for _ in range(n)]
    return round(float(score(keys)), 3), [round(float(np.percentile(boot, 2.5)), 3), round(float(np.percentile(boot, 97.5)), 3)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--vs", nargs="*", default=[])
    a = ap.parse_args()
    states = {k: v for k, v in json.load(open(STATES, encoding="utf-8")).items() if k != "note"}
    js = []
    for f in a.files:
        s, j = summary(f, states)
        js.append(j)
        print(json.dumps(s, ensure_ascii=False))
    if a.vs:
        jb = [summary(f, states)[1] for f in a.vs]
        d, ci = diff_ci(js, jb)
        print(json.dumps({"차이(앞 − 뒤)": d, "95% 범위": ci}, ensure_ascii=False))


if __name__ == "__main__":
    main()
