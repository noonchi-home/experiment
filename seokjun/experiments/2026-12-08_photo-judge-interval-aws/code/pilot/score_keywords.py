"""키워드 줄(keywords.py 결과)을 정답(answers/<영상>.json)과 비교해 점수표를 만든다 (final-plan.md 작업 3·«채점하는 법»).

    python score_keywords.py --answers ../../data/answers --results <keywords.py 결과 폴더> --out <결과 폴더>

- 이름 맞추기: 정답 물건마다 같은 종류 우리 이름 중 그 물건 정답 구간과 가장 많이 겹치는 이름을 짝으로. 그 물건 구간과 겹치는 다른 이름 수 = 같은 시간 같은 종류 다른 이름(참고용).
- 이름 합격: 정답 물건마다 짝 이름이 있음(주된 물건만 채점 (12-07)). 같은 시간 같은 종류 다른 이름은 싱크대 옆 다른 컵 같은
  배경 물건도 들어가 판정에 안 쓴다. 진짜 쪼개짐은 새 이름 줄이 채점에서 빠져 놓침으로 드러난다.
- 잡음: 같은 주어·관계·대상의 우리 줄이 정답 구간 길이의 절반 이상 겹침. 바라봄은 정답 대상 중 하나만 맞아도 됨.
- 시각 차이: 가장 많이 겹친 우리 줄과 시작·끝 차이(초). 0.2초 안은 0(정답을 0.2초 간격으로 봄).
- 헛줄: 정답 구간과 하나도 안 겹치는 우리 줄(unknown 구간 안 시간은 뺌. unknown에 물건(o)이 적혀 있으면 그 물건 줄만). 정답에 없는 배경 물건·쪼개진 이름의 줄은 세지 않음.
- 이름 바꿈: 이름 바꿈 줄({옛}{renamed_to}{새})을 판정 AI처럼 읽어 옛 이름 줄도 새 이름 줄로 친다(12-07 2회차).
- 가구 이름: 도면 이름(sofa·fridge·sink_counter, 끝 번호 _2 포함)과 YOLO 이름(couch·refrigerator·sink)을 같은 이름으로 맞춰 비교.
"""
import argparse
import json
import re
import statistics
from collections import defaultdict
from pathlib import Path

from common import OBJECTS

OBJ_WORDS = {w.replace(" ", "_") for w in OBJECTS}   # 물건 이름(cup_1 등)의 앞부분이 될 수 있는 말
# 도면(twin placement.json의 type)·정답 가구 이름 → YOLO 이름. 정답과 우리 줄 양쪽에 씀. 같은 것만 묶음(tv_stand처럼 YOLO에 없는 것은 그대로)
ALIAS = {"sink_counter": "sink", "dining_chair": "chair", "armchair": "chair", "coffee_table": "dining_table",
         "sofa": "couch", "fridge": "refrigerator", "kimchi_fridge": "refrigerator", "freezer": "refrigerator",
         "bed_queen": "bed", "bed_single": "bed"}
SAME_S = 0.2
PASS = {"caught": 0.8, "median_err": 0.5, "false_per_min": 1.0}


def parse(atom):
    p = re.findall(r"\{([^}]*)\}", atom)
    return p[0], p[1], (p[2] if len(p) > 2 else None)


def our_spans(result, end):
    """keywords.py 결과 → [(s, r, o, t0, t1)]. 영상 끝까지 이어진 줄은 end에서 끝."""
    alias = {}
    for e in result["events"]:
        if e["kind"] == "rename":
            old, _, new = parse(e["atom"])
            alias[old] = new

    def final(n):
        while n in alias:
            n = alias[n]
        return n

    def parse2(atom):
        s, r, o = parse(atom)
        return final(s), r, (final(o) if o else o)
    open_, out = {}, []
    for e in sorted(result["events"], key=lambda e: e["t"]):
        if e["kind"] == "start":
            open_[e["atom"]] = e["t"]
        elif e["atom"] in open_:
            out.append((*parse2(e["atom"]), open_.pop(e["atom"]), e["t"]))
    out += [(*parse2(a), t0, end) for a, t0 in open_.items()]
    return out


def overlap(a0, a1, b0, b1):
    return max(0.0, min(a1, b1) - max(a0, b0))


def union_overlap(spans, a0, a1):
    """여러 구간을 합친 것과 [a0, a1]이 겹친 길이."""
    cut = sorted((max(t0, a0), min(t1, a1)) for t0, t1 in spans if min(t1, a1) > max(t0, a0))
    tot, cur0, cur1 = 0.0, None, None
    for t0, t1 in cut:
        if cur1 is None or t0 > cur1:
            tot += 0 if cur1 is None else cur1 - cur0
            cur0, cur1 = t0, t1
        else:
            cur1 = max(cur1, t1)
    return tot + (0 if cur1 is None else cur1 - cur0)


def is_object(name, cls_of):
    """물건 이름(cup_1)인지. 도면 가구 이름도 끝에 번호가 붙을 수 있어(tv_stand_2) 앞부분이 물건 말인지 본다."""
    if name in cls_of:
        return True
    m = re.fullmatch(r"(.+)_\d+", name or "")
    return bool(m) and m.group(1) in OBJ_WORDS


def furn(name):
    """가구 이름을 한 가지로: 끝 번호를 떼고(tv_stand_2 → tv_stand) 도면 이름을 YOLO 이름으로."""
    if name is None:
        return None
    base = re.sub(r"_\d+$", "", name)
    return ALIAS.get(base, base)


def targets(o):
    if o is None:
        return {None}
    return {furn(x) for x in (o if isinstance(o, list) else [o])}


def err(x):
    x = abs(x)
    return 0.0 if x <= SAME_S + 1e-9 else round(x, 1)


def video_end(result):
    """영상 끝(초): 결과의 end(마지막 사진 + 사진 간격). 옛 결과는 사진 수 × 0.1초(사진 간격 0.1초일 때만 맞음)."""
    if "end" in result:
        return result["end"]
    return result["photos"] * 0.1 if "photos" in result else None


def score(answer, result, end=None):
    scored = [s for s in answer["spans"] if None not in s["t"]]
    end = end if end is not None else max(s["t"][1] for s in scored)
    cls_of = {o["name"]: o["cls"].replace(" ", "_") for o in result.get("objects", [])}
    ours = our_spans(result, end)
    mentioned = sorted({x for s, _, o, _, _ in ours for x in (s, o) if x and is_object(x, cls_of)})

    # 이름 맞추기
    names, pair, used, split = {}, {}, set(), set()
    for obj, cls in answer["objects"].items():
        mine = [(a, b) for s in scored for a, b in [s["t"]] if obj == s["s"] or obj in targets(s["o"])]
        cand = {n: sum(overlap(t0, t1, a, b) for s, _, o, t0, t1 in ours if n in (s, o) for a, b in mine)
                for n in mentioned if cls_of.get(n, n.rsplit("_", 1)[0]) == cls and n not in used}
        best = max(cand, key=cand.get) if cand and max(cand.values()) > 0 else None
        if best:
            used.add(best)
            pair[best] = obj
        others = [n for n, v in cand.items() if n != best and v > 0]
        split.update(others)
        names[obj] = {"paired": best, "split": len(others), "split_names": others}
    background = [n for n in mentioned if n not in pair and n not in split]

    lines = [(pair.get(s, s), r, pair.get(o, furn(o)), t0, t1) for s, r, o, t0, t1 in ours
             if not {s, o} & (set(background) | split)]
    unknown = defaultdict(list)   # 관계 → [(시작, 끝, 물건 또는 None)]
    for u in answer.get("unknown", []):
        unknown[u["r"]].append((u["t"][0], u["t"][1], u.get("o")))

    kw = defaultdict(lambda: {"answer": 0, "caught": 0, "start_err": [], "end_err": [], "false_n": 0,
                              "false_sec": 0.0, "unknown_sec": 0.0, "missed": [], "false": []})
    for r, us in unknown.items():
        kw[r]["unknown_sec"] = round(sum(b - a for a, b, _ in us), 1)
    for sp in scored:
        k, (a, b) = kw[sp["r"]], sp["t"]
        k["answer"] += 1
        tg = targets(sp["o"])
        match = [(t0, t1) for s, r, o, t0, t1 in lines if s == sp["s"] and r == sp["r"] and o in tg]
        if union_overlap(match, a, b) >= 0.5 * (b - a) - 1e-9 and match:
            t0, t1 = max(match, key=lambda m: overlap(m[0], m[1], a, b))
            k["caught"] += 1
            k["start_err"].append(err(t0 - a))
            k["end_err"].append(err(t1 - b))
        else:
            k["missed"].append(sp)
    for s, r, o, t0, t1 in lines:
        mine = [tuple(sp["t"]) for sp in scored if sp["r"] == r and sp["s"] == s and o in targets(sp["o"])]
        excuse = [(a, b) for a, b, uo in unknown[r] if uo is None or uo in (s, o)]
        outside = (t1 - t0) - union_overlap(mine + excuse, t0, t1)
        if outside <= 1e-9:
            continue
        kw[r]["false_sec"] = round(kw[r]["false_sec"] + outside, 1)
        if union_overlap(mine, t0, t1) <= 0:
            kw[r]["false_n"] += 1
            kw[r]["false"].append({"s": s, "r": r, "o": o, "t": [t0, t1]})

    tot = {"answer": sum(k["answer"] for k in kw.values()), "caught": sum(k["caught"] for k in kw.values()),
           "false_n": sum(k["false_n"] for k in kw.values())}
    errs = [e for k in kw.values() for e in k["start_err"] + k["end_err"]]
    tot["caught_rate"] = tot["caught"] / tot["answer"] if tot["answer"] else None
    tot["median_err"] = statistics.median(errs) if errs else None
    tot["false_per_min"] = tot["false_n"] / (end / 60) if end else None
    tot["one_name"] = all(v["paired"] for v in names.values())
    tot["pass"] = bool(tot["caught_rate"] is not None and tot["caught_rate"] >= PASS["caught"]
                       and tot["median_err"] is not None and tot["median_err"] <= PASS["median_err"]
                       and tot["false_per_min"] <= PASS["false_per_min"] and tot["one_name"])
    return {"video": answer["video"], "end": end, "keywords": dict(kw), "names": names,
            "background_names": background, "unscored": len(answer["spans"]) - len(scored), "total": tot}


def table(rs):
    pc = lambda a, b: "—" if not b else f"{a / b * 100:.0f}%"
    md = lambda xs: "—" if not xs else f"{statistics.median(xs):.1f}"
    out = ["# 키워드 점수표", "", f"통과선: 잡음 {PASS['caught']*100:.0f}% 이상, 시각 차이 중간값 {PASS['median_err']}초 이하, "
           f"헛줄 1분당 {PASS['false_per_min']}개 이하, 정답 물건마다 짝 이름 있음", "",
           "| 영상 | 키워드 | 잡음 | 시작 차이 중간(초) | 끝 차이 중간(초) | 헛줄 | 헛줄 시간(초) | 뺀 시간(초) |", "|---|---|---|---|---|---|---|---|"]
    for r in rs:
        for name, k in sorted(r["keywords"].items()):
            out.append(f"| {r['video']} | {name} | {k['caught']}/{k['answer']} ({pc(k['caught'], k['answer'])}) | "
                       f"{md(k['start_err'])} | {md(k['end_err'])} | {k['false_n']} | {k['false_sec']} | {k['unknown_sec']} |")
        t = r["total"]
        out.append(f"| {r['video']} | **합계** | {t['caught']}/{t['answer']} ({pc(t['caught'], t['answer'])}) | | | {t['false_n']} | | |")
    out += ["", "| 영상 | 잡음 | 시각 차이 중간(초) | 헛줄 1분당 | 정답 물건마다 짝 이름 | 판정 |", "|---|---|---|---|---|---|"]
    for r in rs:
        t = r["total"]
        out.append(f"| {r['video']} | {pc(t['caught'], t['answer'])} | {'—' if t['median_err'] is None else t['median_err']} | "
                   f"{t['false_per_min']:.1f} | {'예' if t['one_name'] else '아니오'} | {'통과' if t['pass'] else '미달'} |")
    for r in rs:
        out += ["", f"## {r['video']} 틀린 줄", "", "| 종류 | 시각(초) | 줄 |", "|---|---|---|"]
        for name, k in sorted(r["keywords"].items()):
            out += [f"| 놓침 | {m['t'][0]}~{m['t'][1]} | {m['s']} {name} {m['o']} |" for m in k["missed"]]
            out += [f"| 헛줄 | {f['t'][0]}~{f['t'][1]} | {f['s']} {name} {f['o']} |" for f in k["false"]]
        out.append(f"\n이름: " + ", ".join(f"{o} → {v['paired']} (같은 시간 같은 종류 다른 이름 {v['split']}개, 판정에 안 씀)" for o, v in r["names"].items())
                   + f" / 정답에 없는 이름 {len(r['background_names'])}개: {', '.join(r['background_names']) or '없음'}"
                   + f" / 채점 안 한 정답 구간(시작 모름) {r['unscored']}개")
    return "\n".join(out) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--answers", default=str(Path(__file__).resolve().parents[2] / "data" / "answers"))
    ap.add_argument("--results", required=True, help="keywords.py 결과 폴더(<영상>.json)")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    rs = []
    for ap_ in sorted(Path(a.answers).glob("*.json")):
        res = Path(a.results) / ap_.name
        if res.exists():
            ans = json.loads(ap_.read_text(encoding="utf-8"))
            r = json.loads(res.read_text(encoding="utf-8"))
            rs.append(score(ans, r, end=video_end(r)))
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "점수표.md").write_text(table(rs), encoding="utf-8")
    (out / "점수.json").write_text(json.dumps(rs, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    print(f"{len(rs)}개 영상 채점 → {out / '점수표.md'}")


if __name__ == "__main__":
    main()
