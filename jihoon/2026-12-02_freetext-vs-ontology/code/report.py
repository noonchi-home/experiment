#!/usr/bin/env python3
"""결과 표 만들기(표준 라이브러리만): 엄격 점수와 완화 점수를 나란히, 시점별 트리거 표, 사건별 처음 뽑은 시각.
쓰는 법: python3 code/report.py  →  runs/report.md (README가 이 표를 옮겨 쓴다)

완화 규칙(결과를 본 뒤에 정했다. 돌리기 전 규칙이 아니다. 엄격 점수도 같이 적는다):
 ① 사진 설명
   a. 채점 칸을 사진 AI가 직접 판단하는 4칸(자세, 병 들기, 따르기, 마시기)으로 한정한다. person(사람 보임)과 cup_place(식탁 위·싱크대 안)는
      실제 흐름에서 World State(사람 감지, 트윈 좌표)가 정하는 값이라 뺀다.
   b. 「답을 비움」은 오답으로 세지 않고 따로 센다. 점수 = 답한 것 중 맞은 비율, 응답률 = 답한 비율.
   c. 정답이 바뀌는 경계에서는 앞뒤 1프레임(±1.5초) 안의 정답값과 같으면 맞은 것으로 본다(두 방법·모든 칸에 똑같이).
 ②′ 트리거
   a. 「잘못 고른 트리거」는 정답 사건 창(시작 2초 전 ~ 끝 8초 뒤)에서 앞뒤 1프레임(1.5초) 더 벗어난 것만 센다.
   b. 연달아 같은 트리거를 고른 것은 한 번으로 센다.
   「잡은 사건」은 원래 규칙(석준 plan-lang-compare.md)이 이미 후해서 바꾸지 않는다.
"""
import json
import os
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUNS = os.path.join(ROOT, "runs")
EMPTY = {"unknown", "not_visible"}
SLOTS4 = ["posture", "holding_bottle", "pouring", "drinking"]
SLOTS6 = ["person", "posture", "cup_place", "holding_bottle", "pouring", "drinking"]
STEP = 1.5
NAMES = {"A": "A 27B 줄글", "D": "D 9B 줄글", "C": "C 27B 온톨로지", "B": "B 9B 온톨로지", "Cv2": "C v2", "Bv2": "B v2"}


def rj(name):
    with open(os.path.join(RUNS, name), encoding="utf8") as f:
        return json.load(f)


def rl(name):
    with open(os.path.join(RUNS, name), encoding="utf8") as f:
        return [json.loads(l) for l in f if l.strip()]


g1, g2 = rj("graded.json"), rj("graded-v2.json")
KEY = {k["t"]: k for k in g1["key"]}
EVENTS = json.load(open(os.path.join(ROOT, "data", "answer_key.json"), encoding="utf8"))["events"]
ROWS = {"A": [r for r in g1["rows"] if r["arm"] == "A"], "D": [r for r in g1["rows"] if r["arm"] == "D"],
        "C": [r for r in g1["rows"] if r["arm"] == "C"], "B": [r for r in g1["rows"] if r["arm"] == "B"],
        "Cv2": [r for r in g2["rows"] if r["arm"] == "C"], "Bv2": [r for r in g2["rows"] if r["arm"] == "B"]}
ORDER = ["A", "D", "C", "B", "Cv2", "Bv2"]


def neighbors(t, slot):
    vals = {KEY[t][slot]} if t in KEY else set()
    for d in (-STEP, STEP):
        u = round(t + d, 1)
        if u in KEY and KEY[u][slot] != "skip":
            vals.add(KEY[u][slot])
    return vals


def score1(rows, slots, relaxed):
    ok = wrong = blank = n = 0
    for r in rows:
        if r["rep"] != 1 or not r.get("slots"):
            continue
        for s in slots:
            truth = KEY[r["t"]][s]
            if truth == "skip":
                continue
            v = r["slots"][s]
            n += 1
            if v == truth or (relaxed and v in neighbors(r["t"], s)):
                ok += 1
            elif v in EMPTY:
                blank += 1
            else:
                wrong += 1
    return ok, wrong, blank, n


def consistency(rows):
    same = pairs = 0
    byk = defaultdict(dict)
    for r in rows:
        if r.get("slots"):
            byk[r["i"]][r["rep"]] = r["slots"]
    for i, d in byk.items():
        if 1 in d and 2 in d:
            for s in SLOTS6:
                pairs += 1
                same += d[1][s] == d[2][s]
    return same / pairs if pairs else float("nan")


def eff(rows):
    ok = [r for r in rows if r.get("usage")]
    m = lambda xs: sum(xs) / len(xs)
    return {"in": m([r["usage"]["prompt"] for r in ok]), "out": m([r["usage"]["completion"] for r in ok]),
            "ms": m([r["ms"] for r in ok]), "cost": m([r["usage"].get("cost") or 0 for r in ok])}


# ---- ② 트리거 ----
def picks(prefix, arm):
    return {p["t"]: p for p in rl(f"{prefix}-{arm}.jsonl")}


TRIG = {"A": picks("trigger2", "A"), "D": picks("trigger2", "D"), "C": picks("trigger2", "C"), "B": picks("trigger2", "B"),
        "Cv2": picks("trigger2-v2", "C"), "Bv2": picks("trigger2-v2", "B")}
TIMES = sorted(TRIG["A"])
MAIN = [e for e in EVENTS if e.get("main", True)]


def window(e, extra=0.0):
    return e["start"] - 2 - extra, e["end"] + 8 + extra


def score2(picks_by_t, relaxed):
    chosen = [(t, p["trigger"]) for t, p in sorted(picks_by_t.items()) if p["trigger"] not in ("none", "seat out of view")]
    caught = [e for e in MAIN if any(tr == e["trigger"] and window(e)[0] <= t <= window(e)[1] for t, tr in chosen)]
    extra = STEP if relaxed else 0.0
    wrong = []
    for t, tr in chosen:
        if not any(tr == e["trigger"] and window(e, extra)[0] <= t <= window(e, extra)[1] for e in EVENTS):
            wrong.append((t, tr))
    if relaxed:
        merged, last = [], None
        for t, tr in wrong:
            if last and last[1] == tr and abs(t - last[0]) <= STEP + 0.01:
                last = (t, tr)
                continue
            merged.append((t, tr))
            last = (t, tr)
        wrong = merged
    return len(caught), len(MAIN), wrong


def first_pick(picks_by_t, trig, lo, hi):
    ts = [t for t, p in sorted(picks_by_t.items()) if p["trigger"] == trig and lo <= t <= hi]
    return ts[0] if ts else None


def md_table(head, rows):
    return "\n".join(["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + ["| " + " | ".join(str(c) for c in r) + " |" for r in rows])


out = []
# ① 표
rows = []
for a in ORDER:
    ok, wr, bl, n = score1(ROWS[a], SLOTS6, False)
    ok4, wr4, bl4, n4 = score1(ROWS[a], SLOTS4, True)
    rows.append([NAMES[a], f"{ok}/{n} ({ok / n * 100:.1f}%)", f"{ok4}/{ok4 + wr4} ({ok4 / (ok4 + wr4) * 100:.1f}%)", bl4, f"{(ok4 + wr4) / n4 * 100:.0f}%", f"{consistency(ROWS[a]) * 100:.0f}%"])
out.append("### ① 사진 설명\n\n" + md_table(["방법", "엄격: 맞은 칸 / 6칸 전체", "**완화: 답한 것 중 맞음 (4칸)**", "비움(4칸)", "응답률(4칸)", "일관성(같은 사진 2회)"], rows))

# ① 엄격 분해
rows = []
for a in ORDER:
    ok, wr, bl, n = score1(ROWS[a], SLOTS6, False)
    rows.append([NAMES[a], ok, wr, bl, n])
out.append("### ① 엄격 점수의 분해 (6칸, 프레임마다 정확히 맞아야 함)\n\n" + md_table(["방법", "맞음", "오답", "비움", "채점 칸"], rows))

# 효율
base = eff(ROWS["A"])
rows = []
for a in ORDER:
    e = eff(ROWS[a])
    rows.append([NAMES[a], round(e["in"]), round(e["out"]), f"{e['ms'] / 1000:.1f}", f"{e['out'] / base['out']:.2f}", f"{e['ms'] / base['ms']:.2f}", f"{e['cost'] / base['cost']:.2f}"])
out.append("### ① 효율 (호출당 평균, A = 1.0, 시간은 API 측정)\n\n" + md_table(["방법", "입력 토큰", "출력 토큰", "시간(초)", "출력 비율", "시간 비율", "비용 비율"], rows))

# ②′ 요약
rows = []
for a in ORDER:
    c, of, wr = score2(TRIG[a], False)
    c2, _, wr2 = score2(TRIG[a], True)
    rows.append([NAMES[a], f"{c}/{of}", len(wr), f"**{len(wr2)}**"])
out.append("### ②′ 트리거: 잡은 사건과 잘못 고른 것\n\n" + md_table(["방법", "잡은 사건(12개 중)", "잘못 고른 것(엄격)", "잘못 고른 것(완화)"], rows))

# 시점별 표
label_events = defaultdict(list)
for e in EVENTS:
    for t in TIMES:
        if e["start"] - 1.5 <= t <= e["end"] + 1.49 and e.get("main", True):
            label_events[t].append(e["trigger"] + ("(병)" if e.get("note", "").startswith("물병") else ""))
cell = lambda a, t: (TRIG[a][t]["trigger"] if TRIG[a][t]["trigger"] != "none" else "·")
rows = [[(f"{t:g}"), cell("A", t), cell("C", t), cell("D", t), cell("B", t), ", ".join(label_events.get(t, []))] for t in TIMES]
out.append("### 시점마다 고른 트리거 (②′, 영상 33개 시점, 원래 지시문)\n\n`·`은 「아무 트리거도 안 고름」, 맨 오른쪽은 정답 사건표(앞뒤 1프레임 안에 있는 사건)다.\n\n"
           + md_table(["시각(초)", "A 27B 줄글", "C 27B 온톨로지", "D 9B 줄글", "B 9B 온톨로지", "정답 사건"], rows))
rows = [[f"{t:g}", cell("C", t), cell("Cv2", t), cell("B", t), cell("Bv2", t), ", ".join(label_events.get(t, []))] for t in TIMES]
out.append("### 같은 표: 온톨로지 원래 지시문(v1) vs 완화 지시문(v2)\n\n" + md_table(["시각(초)", "C v1", "C v2", "B v1", "B v2", "정답 사건"], rows))

# 사건별 처음 뽑은 시각
EV = [("앉음", "sat down", 9, 11), ("따름", "poured into cup", 15, 17), ("마시기 시작", "drinking started", 23, 23), ("컵을 싱크대에 넣음", "put cup in sink", 42, 42)]
rows = []
for name, trig, s, e in EV:
    r = [f"{name} ({s}초)"]
    for a in ["A", "D", "C", "B", "Cv2", "Bv2"]:
        t = first_pick(TRIG[a], trig, s - 2, e + 8)
        r.append("못 뽑음" if t is None else (f"{t:g}초 (+{(t - s) / STEP:.0f}장)" if t >= s else f"{t:g}초 (정시)"))
    rows.append(r)
out.append("### 사건마다 처음 뽑은 시각 (사건 시작 기준, 괄호는 시작 뒤 사진 몇 장째인지)\n\n" + md_table(["사건", "A 27B 줄글", "D 9B 줄글", "C 27B 온톨로지", "B 9B 온톨로지", "C v2", "B v2"], rows))

# 사진 AI가 관계를 처음 답한 시각 (온톨로지)
def first_rel(arm, tag, pred, lo, hi):
    ts = []
    for rep in (1, 2):
        got = None
        for r in rl(f"describe-{arm}{tag}-r{rep}.jsonl"):
            if "error" in r or not (lo <= r["t"] <= hi):
                continue
            try:
                j = json.loads(r["text"])
            except Exception:
                continue
            if any(pred(o) for o in j.get("observations", [])):
                got = r["t"]
                break
        ts.append(got)
    return ts


rows = []
for name, pred, lo, hi in [("자세 sitting_on (9~11초)", lambda o: o["state"].startswith("sitting_on"), 6, 20), ("따름 pouring_into (15~17초)", lambda o: o["state"] == "pouring_into", 12, 24), ("마시기 drinking_from·mouth_on (23~27초)", lambda o: o["state"] in ("drinking_from", "mouth_on"), 21, 30)]:
    r = [name]
    for arm, tag in [("C", ""), ("B", ""), ("C", "-v2"), ("B", "-v2")]:
        v = first_rel(arm, tag, pred, lo, hi)
        r.append(" / ".join("없음" if x is None else f"{x:g}초" for x in v))
    rows.append(r)
out.append("### 사진 AI가 그 관계를 처음 답한 시각 (1회차 / 2회차)\n\n" + md_table(["관계", "C 27B v1", "B 9B v1", "C v2", "B v2"], rows))

with open(os.path.join(RUNS, "report.md"), "w", encoding="utf8") as f:
    f.write("\n\n".join(out) + "\n")
print("\n\n".join(out))
