"""판정 AI 답 채점 (judge-plan.md 5절). 돌리기 전에 정한 규칙이고 결과를 보고 바꾸지 않는다.

    python judge_score.py <답.jsonl> [<답.jsonl> ...] [--vs <답.jsonl> ...]

- 정답 = answers/states.json(앱 «done» 뜻). 판정 AI 답(활동마다 상태 하나인 목록)에서 그 영상 활동의 상태, 없으면 unknown.
- 맞음 = 정답 상태, 또는 2초 전 정답 상태(바뀐 뒤 판단 한 번은 늦어도 됨), 또는 «둘 다 맞음» 구간의 상태.
- 주 점수 = 균형 정답률: 정답 상태(unknown·X ongoing·X done)마다 맞힌 비율의 평균.
- --vs를 주면 차이(앞 − 뒤)와 95% 범위(같은 영상 10초 구간 단위로 다시 뽑기 10,000번)를 낸다.

신호 채점(10.2절)·«볼 것» 채점(10.3절), 12-07:
- 신호 정답 = answers/signals.json. 맞음 = 같은 이름이 정답 시각 ±2초 안(정답 하나에 하나만), 짝 없는 신호 = 가짜.
  ① 앱이 낸 신호(판정 AI + 코드 안전망) ② 판정 AI가 스스로 고른 신호만, 둘로 낸다.
- 볼 곳 = answers/look-spots.json. 볼 곳마다 그 시각부터 4초 안 판단에서 «look»을 한 번이라도 적었나, 볼 곳 밖의 «look»은 헛물음.
"""
import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

ANSWERS = Path(__file__).resolve().parents[2] / "data" / "answers"
STATES = ANSWERS / "states.json"
SIGNALS = ANSWERS / "signals.json"
SPOTS = ANSWERS / "look-spots.json"
SIGNAL_TOL = 2.0  # 신호 시각 허용(초)
LOOK_WINDOW = 4.0  # 볼 곳 시각부터 이만큼 안의 판단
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
    ok |= {s for a, b, s in day.get("also", []) if a <= T <= b}
    return ok


def balanced(rows):
    """rows = [(정답 상태, 맞음)] → 정답 상태마다 맞힌 비율의 평균."""
    by = defaultdict(list)
    for s, ok in rows:
        by[s].append(ok)
    return float(np.mean([np.mean(v) for v in by.values()]))


def activities(day):
    """영상 정답 → {활동: 그 활동 정답}. 활동이 하나인 모양({"activity", "primary", "also"})과 둘 이상인 모양({"activities": …}, kw-s3)."""
    return day["activities"] if "activities" in day else {day["activity"]: day}


def judge(rows, states):
    """답 줄마다 활동마다 (영상, 시각, 정답 상태, 답 상태, 맞음). 활동이 둘 이상인 영상은 «영상 활동»으로 적는다(12-07)."""
    out = []
    for r in rows:
        acts = activities(states[r["video"]])
        for act, day in acts.items():
            label = r["video"] if len(acts) == 1 else f"{r['video']} {act}"
            p = predicted(r, act)
            out.append((label, r["t"], state_at(day, r["t"]), p, p in accepted(day, r["t"])))
    return out


def load(path):
    return [json.loads(l) for l in open(path, encoding="utf-8")]


def summary(path, states):
    rows = load(path)
    j = judge(rows, states)
    fails = sum(any(x.startswith(("LLM 실패", "답이 JSON")) for x in r["rejected"]) for r in rows)
    other = sum(any(s.split(" ")[0] not in activities(states[r["video"]]) for s in answered(r)) for r in rows)
    per = {v: round(balanced([(g, ok) for vv, t, g, p, ok in j if vv == v]), 3) for v in dict.fromkeys(x[0] for x in j)}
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


def llm_answer(row):
    """판정 AI 답 원문의 JSON. 못 읽으면 None."""
    raw = row.get("raw") or ""
    a, b = raw.find("{"), raw.rfind("}")
    try:
        return json.loads(raw[a:b + 1]) if a >= 0 and b > a else None
    except json.JSONDecodeError:
        return None


STATE_REJECTS = ("목록에 없는 상태", "한 활동에 상태가 둘")


def self_picked(row):
    """앱이 낸 신호를 판정 AI가 스스로 골랐나: AI 답의 신호와 같고, 신호에 대한 거절이 없다(코드 안전망이 낸 것은 아님)."""
    a = llm_answer(row)
    if row["trigger"] == "none" or not a or a.get("trigger") != row["trigger"]:
        return False
    return all(x.startswith(STATE_REJECTS) for x in row["rejected"])


def match_signals(pred, gold, tol=SIGNAL_TOL):
    """pred·gold = [(초, 이름)] → (정답마다 맞음 여부, 가짜 신호 목록). 앞 신호부터 짝 없는 가장 가까운 정답과 짝짓는다."""
    used = [False] * len(gold)
    fake = []
    for t, n in sorted(pred):
        cand = [(abs(gt - t), i) for i, (gt, gn) in enumerate(gold) if not used[i] and gn == n and abs(gt - t) <= tol]
        if cand:
            used[min(cand)[1]] = True
        else:
            fake.append((t, n))
    return used, fake


def inside_any(t, windows):
    """구간 안인가. 이름 목록이 붙은 구간(시작, 끝, [신호 이름])은 신호에만 쓰므로 여기서는 안 본다."""
    return any(w[0] <= t <= w[1] for w in windows if len(w) == 2)


def skipped(t, name, windows):
    """세지 않는 신호: 구간 안 모든 신호(시작, 끝), 또는 구간 안 그 이름 신호(시작, 끝, [이름], 12-08 카메라가 돈 동안),
    영상 첫 초의 «사람 사라짐»(본 적이 없으니 사라짐이 아니다, 12-08)."""
    if name == "person disappeared" and t < 1:
        return True
    return any(w[0] <= t <= w[1] and (len(w) == 2 or name in w[2]) for w in windows)


def gold_of(gold, skip):
    return [tuple(x) for x in gold if not skipped(x[0], x[1], skip)]


def row_signals(row):
    """판단 한 번이 낸 신호 [(시각, 이름, 판정 AI가 골랐나)]. 한 번에 여럿(12-08 «signals», 고른 쪽 by)이면 그 목록, 옛 줄은 신호 하나."""
    if "signals" in row:
        return [(x["at"], x["trigger"], x["by"] == "llm") for x in row["signals"]]
    return [] if row["trigger"] == "none" else [(row["at"], row["trigger"], self_picked(row))]


def signals_of(rows, video, only_self=False, skip=()):
    """신호 목록. skip(signals.json «skip»: 12-07 kw-s3 로봇 역할 손, 12-08 카메라가 돈 동안의 사람 신호)과 영상 첫 초 사라짐은 뺀다."""
    return [(t, n) for r in rows if r["video"] == video for t, n, own in row_signals(r) if (not only_self or own) and not skipped(t, n, skip)]


FORMAT_REJECTS = ("LLM 실패", "답이 JSON")


def format_failures(rows):
    """답 형식 실패(목표 0번, target-scores.md): 답을 못 읽음·LLM 실패, 근거 칸 비움·꼴 틀림(«…꼴이 아니다»). 거절 하나마다 하나."""
    return sum(x.startswith(FORMAT_REJECTS) or "꼴이 아니다" in x for r in rows for x in r["rejected"])


def signal_summary(rows, gold, only_self=False, skip=None):
    hits, out = {}, {}
    for v in gold:
        sk = (skip or {}).get(v, ())
        h, f = match_signals(signals_of(rows, v, only_self, sk), gold_of(gold[v], sk))
        hits[v] = h
        out[v] = {"맞음": f"{sum(h)}/{len(h)}", "가짜": len(f), "가짜 신호": f}
    n = sum(len(h) for h in hits.values())
    return {"맞음": f"{sum(sum(h) for h in hits.values())}/{n}", "가짜": sum(o["가짜"] for o in out.values()), "영상마다": out}, hits


def signal_diff_ci(hits_a, hits_b, gold, n=10_000, seed=0, skip=None):
    """맞은 정답 신호 비율 차이(a 평균 − b 평균)와 95% 범위(정답 신호를 같은 영상 10초 구간으로 묶어 다시 뽑기)."""
    blocks = defaultdict(list)
    for v in gold:
        for i, (t, _) in enumerate(gold_of(gold[v], (skip or {}).get(v, ()))):
            blocks[(v, int(t // BLOCK))].append((v, i))
    names = sorted(blocks)

    def rate(hs, sel):
        return float(np.mean([np.mean([h[v][i] for v, i in sel]) for h in hs]))

    def score(sel):
        return rate(hits_a, sel) - rate(hits_b, sel)
    keys = [k for b in names for k in blocks[b]]
    rng = np.random.default_rng(seed)
    boot = [score([k for i in rng.integers(0, len(names), len(names)) for k in blocks[names[i]]]) for _ in range(n)]
    return round(score(keys), 3), [round(float(np.percentile(boot, 2.5)), 3), round(float(np.percentile(boot, 97.5)), 3)]


def look_score(rows, spots, window=LOOK_WINDOW, skip=None):
    """볼 곳마다 그 시각부터 window초 안 판단에서 «look»을 적었나, 볼 곳 밖의 «look» 수. skip 구간 안 판단은 세지 않는다."""
    asked = [r for r in rows if (llm_answer(r) or {}).get("look") and not inside_any(r["t"], (skip or {}).get(r["video"], ()))]
    def inside(r, s):
        return r["video"] == s["video"] and s["from"] <= r["t"] <= s["from"] + window
    hit = sum(any(inside(r, s) for r in asked) for s in spots)
    false = [(r["video"], r["t"], llm_answer(r)["look"]) for r in asked if not any(inside(r, s) for s in spots)]
    return {"spots_hit": hit, "spots": len(spots), "asks": len(asked), "false_asks": len(false), "헛물음": false}


def state_scored(rows):
    """상태를 채점하나: 신호만 답한 실행(answer signal, 12-08 정오 설계)은 상태 답이 없어 채점하지 않는다."""
    return not all(r.get("answer") == "signal" for r in rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--vs", nargs="*", default=[])
    a = ap.parse_args()
    states = {k: v for k, v in json.load(open(STATES, encoding="utf-8")).items() if k != "note"}
    sig = json.load(open(SIGNALS, encoding="utf-8"))
    skip = sig.get("skip", {})
    gold_all = {k: v for k, v in sig.items() if k not in ("note", "skip")}
    spots_all = json.load(open(SPOTS, encoding="utf-8"))["spots"]

    def signal_hits(f, only_self=False):
        rows = load(f)
        vids = {r["video"] for r in rows}
        gold = {v: g for v, g in gold_all.items() if v in vids}
        return rows, gold, signal_summary(rows, gold, only_self, skip)

    js, ha = [], []
    for f in a.files:
        if state_scored(load(f)):
            s, j = summary(f, states)
            js.append(j)
            print(json.dumps(s, ensure_ascii=False))
        rows, gold, (app, h) = signal_hits(f)
        ha.append(h)
        print(json.dumps({"신호(앱이 낸 것)": app, "신호(판정 AI가 고른 것만)": signal_summary(rows, gold, True, skip)[0],
                          "형식 실패": format_failures(rows), "볼 것": look_score(rows, [x for x in spots_all if x["video"] in gold], skip=skip)},
                         ensure_ascii=False))
    if a.vs:
        if js and all(state_scored(load(f)) for f in a.vs):
            jb = [summary(f, states)[1] for f in a.vs]
            d, ci = diff_ci(js, jb)
            print(json.dumps({"상태 차이(앞 − 뒤)": d, "95% 범위": ci}, ensure_ascii=False))
        hb = [signal_hits(f)[2][1] for f in a.vs]
        d, ci = signal_diff_ci(ha, hb, signal_hits(a.files[0])[1], skip=skip)
        print(json.dumps({"신호 맞음 비율 차이(앞 − 뒤)": d, "95% 범위": ci}, ensure_ascii=False))


if __name__ == "__main__":
    main()
