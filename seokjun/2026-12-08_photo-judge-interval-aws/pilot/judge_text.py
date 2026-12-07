"""판정 AI 시험지: 키워드(우리 것 또는 정답)를 2초마다 앱 판단 글 모양으로 바꾼다 (judge-plan.md 3·4절).

    python judge_text.py --keywords ours|answer --out <시험지.jsonl>

글 모양은 앱 main `src/brain/keyword/text.ts` KeywordGraph와 같다: 최근 10초의 «HH:MM:SS start|end <줄>»(시각 차례),
그다음 지금 이어지는 줄 «[ongoing] <줄> since HH:MM:SS (Ns)»(시작 차례). 시각은 영상 처음 = 00:00:00.
방·TV는 두 키워드에 똑같이 자동으로 넣는다(12-07 결정): 사람 방 = 발목 점에서 바닥으로 그은 직선이 닿는 도면 방
(발이 안 보이면 마지막 방), 물건 방 = 놓인 가구의 방 또는 손에 있으면 사람 방, TV = kw-tv 정답 시각의 켜짐·꺼짐.
`(new)` 표시는 판정 AI 실행기(앱 TriggerPicker)가 붙인다.
"""
import argparse
import json
import re
from pathlib import Path

import numpy as np

from common import KPT_THR, RUNTIME, read_raw

HERE = Path(__file__).resolve().parent
ANSWERS = HERE.parent / "answers"
GT = HERE.parents[1] / "judge-model-size-2026-12-03" / "gt-spans.json"
FINAL = RUNTIME / "pilot-out" / "final-r3"
WORLD = {"kw-water2": RUNTIME / "pilot-out/final-r0/vggt/kw-water2", "kw-tv": RUNTIME / "pilot-out/tvsplit/joined",
         "kw-reenter": RUNTIME / "pilot-out/final-r0/vggt/kw-reenter"}   # 얼린 3회차가 쓴 카메라 길(decisions.md 12-07)
VIDEOS = ["kw-water2", "kw-tv", "kw-reenter"]
WINDOW = 10.0   # 앱 KeywordGraph windowMs 기본값
EVERY = 2.0     # 판단 간격(앱과 같음)
STEP = 0.1      # 키워드 사진 간격
ANKLES = (15, 16)   # RTMW(COCO-WholeBody) 왼·오른 발목
TV = "tv_living"
SAME_ROOM = {"sink": "sink_counter", "couch": "sofa"}   # 정답 키워드 가구 낱말 → 도면 가구 종류


def clock(t):
    s = int(np.floor(t + 1e-9))
    return f"{s // 3600:02d}:{s // 60 % 60:02d}:{s % 60:02d}"


def atom(s, r, o=None):
    return f"{{{s}}}{{{r}}}" + (f"{{{o}}}" if o is not None else "")


def our_spans(kw, end):
    """우리 키워드 파일(keywords-3d/<영상>.json)의 start·end를 (줄, 시작, 끝)으로. 끝이 없는 줄은 영상 끝까지. 이름 바꿈 기록은 뺀다."""
    open_, out = {}, []
    for e in sorted(kw["events"], key=lambda e: e["t"]):
        if "{renamed_to}" in e["atom"]:
            continue
        if e["kind"] == "start":
            open_[e["atom"]] = e["t"]
        elif e["atom"] in open_:
            out.append((e["atom"], open_.pop(e["atom"]), e["t"]))
    return out + [(a, t, end) for a, t in open_.items()]


def answer_spans(ans):
    """정답 키워드(answers/<영상>.json)를 같은 줄 모양으로. 한국어 물건 이름은 종류마다 번호(컵 → cup_1), 여러 물건 중 하나인 정답은 첫째."""
    ids, n = {}, {}
    for ko, cls in ans["objects"].items():
        n[cls] = n.get(cls, 0) + 1
        ids[ko] = f"{cls}_{n[cls]}"
    name = lambda x: ids.get(x, "sofa" if x == "couch" else x)   # 앱 낱말은 sofa
    out = []
    for s in ans["spans"]:
        o = s["o"][0] if isinstance(s["o"], list) else s["o"]
        out.append((atom(name(s["s"]), s["r"], None if o is None else name(o)), s["t"][0], s["t"][1]))
    return out


VESSELS = ("cup", "bottle")   # 앱 마실 그릇(vessel) 중 우리 낱말에 있는 것


def to_app(a):
    """앱 트리거 낱말로(12-07 결정): 식탁 의자 → chair(자리 떠남·앉음), 컵·병을 싱크대 조리대에 놓음 → 싱크대에 넣음."""
    a = a.replace("{sitting_on}{dining_chair}", "{sitting_on}{chair}")
    m = re.match(r"^\{((?:%s)_\d+)\}\{placed_on\}\{(?:sink_counter|sink)\}$" % "|".join(VESSELS), a)
    return atom(m.group(1), "inside", "sink") if m else a


def runs(samples, end):
    """[(시각, 값 또는 None)] → 같은 값이 이어진 (값, 시작, 끝). 한 표본은 다음 표본 시각까지."""
    out, cur = [], None
    for i, (t, v) in enumerate(samples):
        if cur and cur[0] != v:
            out.append((cur[0], cur[1], t))
            cur = None
        if v is not None and cur is None:
            cur = (v, t)
    if cur:
        out.append((cur[0], cur[1], end))
    return out


def active(spans, t):
    return {a for a, s, e in spans if s <= t < e}


def place_spans(spans, person_rooms, furniture_room, end):
    """방 줄: {person}{방}(사람이 보일 때, 방을 알면. 앉아 있으면 앉은 가구의 방), {물건}{방}(놓인 가구의 방, 손에 있으면 사람 방).
    앉은 가구를 먼저 보는 까닭: 식탁에 앉으면 발목이 식탁에 가려 바닥 자리가 벽 너머 방으로 찍힌다(kw-water2 11.5~12.2초 bath_center, 12-07)."""
    rel = re.compile(r"^\{([^}]+)\}\{([^}]+)\}(?:\{([^}]+)\})?$")
    objs = sorted({m.group(1) for a, _, _ in spans if (m := rel.match(a)) and m.group(2) == "placed_on"} |
                  {m.group(3) for a, _, _ in spans if (m := rel.match(a)) and m.group(2) in ("holding", "carrying")})
    person, things = [], {o: [] for o in objs}
    for t, room in person_rooms:
        now = active(spans, t)
        seat = [rel.match(a).group(3) for a in now if a.startswith("{person}{sitting_on}")]
        room = furniture_room.get(SAME_ROOM.get(seat[0], seat[0]), room) if seat else room
        person.append((t, None if "{person}{not_visible}" in now else room))
        for o in objs:
            put = [rel.match(a).group(3) for a in now if a.startswith(f"{{{o}}}{{placed_on}}")]
            if put:
                things[o].append((t, furniture_room.get(SAME_ROOM.get(put[0], put[0]))))
            elif any(a in now for a in (atom("person", "holding", o), atom("person", "carrying", o))):
                things[o].append((t, room))
            else:
                things[o].append((t, None))
    out = [(atom("person", r), s, e) for r, s, e in runs(person, end)]
    for o in objs:
        out += [(atom(o, r), s, e) for r, s, e in runs(things[o], end)]
    return out


def tv_spans(switches, end):
    """TV 화면 줄: 켜짐·꺼짐 신호 시각(차례로 켜짐, 꺼짐, …)대로. 신호가 없으면 내내 꺼짐."""
    out, t0, on = [], 0.0, False
    for t in switches:
        out.append((atom(TV, "turned_on" if on else "turned_off", "living"), t0, t))
        t0, on = t, not on
    return out + [(atom(TV, "turned_on" if on else "turned_off", "living"), t0, end)]


def render(spans, T, end, window=WINDOW):
    """T초 판단 글. 바뀐 줄(창 안, 시각 차례; 같은 시각이면 생김 먼저) 다음 지금 이어지는 줄(시작 차례)."""
    ev = [(s, 0, f"start {a}") for a, s, e in spans if T - window <= s <= T] + \
         [(e, 1, f"end {a}") for a, s, e in spans if e < end and T - window <= e <= T]
    lines = [f"{clock(t)} {x}" for t, _, x in sorted(ev, key=lambda x: (x[0], x[1]))]
    now = sorted([(s, a) for a, s, e in spans if s <= T < e])
    lines += [f"[ongoing] {a} since {clock(s)} ({int(np.floor(T - s + 0.5))}s)" for s, a in now]
    return "\n".join(lines)


def person_rooms(rows, world, rooms):
    """사진마다 사람 방: 보이는 발목 점 가운데에서 바닥(높이 0)으로 그은 직선이 닿는 자리가 든 도면 방. 모르면 마지막 방."""
    out, last = [], None
    for r in rows:
        k = np.array(r["kpts"], float) if r.get("kpts") else None
        cam = world.at(r["t"])
        if k is not None and cam is not None:
            feet = [k[i, :2] for i in ANKLES if k[i, 2] >= KPT_THR]
            if feet:
                o, d = cam.ray(*np.mean(feet, axis=0))
                if d[2] < -1e-6:
                    p = o[:2] + (-o[2] / d[2]) * d[:2]
                    last = next((name for name, path in rooms if path.contains_point(p)), last)
        out.append((round(r["t"], 1), last))
    return out


def furniture_rooms(rooms):
    from world3d import load_seats, load_surfaces
    out = {}
    for f in load_surfaces() + load_seats():
        out.setdefault(f["type"], next((name for name, path in rooms if path.contains_point(f["center"][:2])), None))
    return out


def current_state(primary, T):
    """[Current state]: 직전 판단(T−2초)까지의 정답 상태 중 «모름»이 아닌 마지막 것, 없으면 idle (judge-plan.md 4절)."""
    last = "idle"
    for a, b, s in primary:
        if a <= T - EVERY and s != "unknown":
            last = s
    return last


def sheet(video, keywords):
    from matplotlib.path import Path as MPath

    from world3d import HOME, World
    plan = json.load(open(HOME / "floorplan.json", encoding="utf-8"))
    rooms = [(r["id"], MPath(r["polygon"])) for r in plan["rooms"]]
    rows = read_raw(FINAL / "raw" / f"{video}.jsonl")
    end = round(rows[-1]["t"] + STEP, 1)
    ans = json.load(open(ANSWERS / f"{video}.json", encoding="utf-8"))
    spans = our_spans(json.load(open(FINAL / "keywords-3d" / f"{video}.json", encoding="utf-8")), end) if keywords == "ours" \
        else answer_spans(ans)
    world = World(str(WORLD[video]), rows[0]["w"], rows[0]["h"])
    spans += place_spans(spans, person_rooms(rows, world, rooms), furniture_rooms(rooms), end)
    spans += tv_spans([e["t"] for e in ans.get("events", []) if e["what"].startswith("TV")], end)
    spans = [(to_app(a), s, e) for a, s, e in spans]
    day = next(d for d in json.load(open(GT, encoding="utf-8"))["days"] if d["clip"] == video)
    out = []
    for T in np.arange(EVERY, end, EVERY):
        T = float(round(T, 1))
        out.append({"video": video, "t": T, "fsm": day["fsm"], "current": current_state(day["primary"], T),
                    "text": render(spans, T, end)})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--keywords", choices=["ours", "answer"], required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        for v in VIDEOS:
            for q in sheet(v, a.keywords):
                f.write(json.dumps(q, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
