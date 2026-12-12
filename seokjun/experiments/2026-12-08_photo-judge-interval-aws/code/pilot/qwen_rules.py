"""YOLO 규칙과 같은 키워드 뜻·같은 사진으로 Qwen에게 키워드를 묻는다(12-09, 사진 읽기 비교 공정하게 한 번).

서버:  python qwen_rules.py ask <영상.mp4> <YOLO photos.jsonl> <vLLM 주소> <열쇠 파일> <답.jsonl>
이 PC: python qwen_rules.py lines <답.jsonl> <결과 폴더>   → keywords.json(시작·끝 사건) · 키워드.jsonl · 점수(score_keywords와 같은 채점기)

- 사진: YOLO 실행(y-r1)이 읽은 99장과 같은 시각(0.5초마다). 사진마다 바로 앞 사진(0.5초 전)과 함께 보낸다(오르내림·옮김은 두 장을 봐야 앎).
- 뜻: 정답표 «키워드 뜻(결정)» — YOLO 규칙이 맞춘 뜻 그대로 — 을 영어로 옮겨 지시문에 넣는다. 낱말은 정답과 같은 10개.
- 줄 만들기: YOLO 실제 설정과 같은 장수 — 줄 시작은 2장(1.0초) 연달아, 바라봄 끝은 1장(0.5초) 안 나옴, 다른 줄 끝은 2장(1.0초) 안 나옴.
"""
import base64
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RELS = ["holding", "placed_on", "moving_up", "moving_down", "carrying", "mouth_on", "looking_at", "sitting_on", "standing_at", "not_visible"]
SUBJ = ["person", "cup_1", "cup_2", "bottle_1", "bottle_2", "bowl_1"]
FURN = ["dining_table", "dining_chair", "sink_counter", "refrigerator", "couch", "coffee_table", "tv"]
OBJ = ["cup_1", "cup_2", "bottle_1", "bottle_2", "bowl_1", *FURN, "none"]
SCHEMA = {"type": "object", "additionalProperties": False, "required": ["relations"],
          "properties": {"relations": {"type": "array", "items": {"type": "object", "additionalProperties": False, "required": ["s", "r", "o"],
                                                                   "properties": {"s": {"type": "string", "enum": SUBJ}, "r": {"type": "string", "enum": RELS},
                                                                                  "o": {"type": "string", "enum": OBJ}}}}}}
PROMPT = """You see two photos from a phone camera in a home: PREVIOUS (0.5 s earlier) and CURRENT. List every fact below that is true in CURRENT, as {s, r, o}.
Facts (use exactly these meanings):
- holding (s person, o object): a hand of the person touches the object, in the air or on a surface.
- placed_on (s object, o furniture): the object is on that furniture. Position only: it counts even while the person holds it, as long as it is on the furniture. An object in the sink basin is placed_on sink_counter.
- moving_up / moving_down (s object, o none): the height of an object the person holds is rising / falling between PREVIOUS and CURRENT.
- carrying (s person, o object): the person is taking a held object to another place.
- mouth_on (s person, o object): the object touches the person's mouth.
- looking_at (s person, o object or furniture): the person's gaze is on it.
- sitting_on (s person, o furniture): the person sits on it.
- standing_at (s person, o none): the person is standing.
- not_visible (s person, o none): no person is in CURRENT.
Object names: cup_1 / bottle_1 / bowl_1 = the one the person is touching, or if none, the one nearest the person; cup_2 / bottle_2 = another one. Furniture: """ + ", ".join(FURN) + """.
Report only what the photos show. Leave a fact out when unsure."""


def frames(video, times):
    import cv2
    cap = cv2.VideoCapture(str(video))
    out = {}
    for t in sorted(set(times)):
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, img = cap.read()
        if not ok:
            continue
        h, w = img.shape[:2]
        if w > 1280:
            img = cv2.resize(img, (1280, round(h * 1280 / w)))
        out[t] = base64.b64encode(cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 85])[1].tobytes()).decode()
    return out


def ask(video, photos_jsonl, base, key_file, out):
    times = [round(json.loads(l)["due"], 2) for l in open(photos_jsonl, encoding="utf-8") if l.strip()]
    key = Path(key_file).read_text().strip()
    img = frames(video, times + [max(0.0, round(t - 0.5, 2)) for t in times])

    def one(t):
        prev = max(0.0, round(t - 0.5, 2))
        content = [{"type": "text", "text": "PREVIOUS"}, {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + img[prev]}},
                   {"type": "text", "text": "CURRENT"}, {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + img[t]}}]
        body = {"model": "q35", "temperature": 0, "max_tokens": 800, "messages": [{"role": "system", "content": PROMPT}, {"role": "user", "content": content}],
                "response_format": {"type": "json_schema", "json_schema": {"name": "facts", "strict": True, "schema": SCHEMA}},
                "chat_template_kwargs": {"enable_thinking": False}}
        req = urllib.request.Request(f"{base}/chat/completions", json.dumps(body).encode(), {"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
        t0 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                text = json.loads(r.read())["choices"][0]["message"]["content"]
            rel = json.loads(text)["relations"]
            return {"t": t, "ms": round((time.time() - t0) * 1000), "relations": rel}
        except Exception as e:   # 열쇠가 든 요청은 남기지 않고 까닭 종류만
            return {"t": t, "ms": round((time.time() - t0) * 1000), "error": type(e).__name__}

    with ThreadPoolExecutor(8) as ex:
        rows = list(ex.map(one, times))
    Path(out).write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    print("사진", len(rows), "실패", sum("error" in r for r in rows), "가운데 ms", sorted(r["ms"] for r in rows)[len(rows) // 2])


def lines(answers, out_dir, step=0.5, start_n=2, end_look=1, end_body=2):
    rows = sorted((json.loads(l) for l in open(answers, encoding="utf-8") if l.strip()), key=lambda r: r["t"])
    times = [r["t"] for r in rows]
    seen = [{"".join(f"{{{x}}}" for x in (a["s"], a["r"], a["o"]) if x != "none") for a in r.get("relations", [])} for r in rows]
    end_t = round(times[-1] + step, 2)
    events, spans = [], []
    for atom in sorted(set().union(*seen)):
        need_end = end_look if "{looking_at}" in atom else end_body
        on, run, miss, s0 = False, 0, 0, None
        for i, t in enumerate(times):
            if atom in seen[i]:
                miss = 0
                run += 1
                if not on and run == 1:
                    s0 = t
                if not on and run >= start_n:
                    on = True
                    events.append({"t": s0, "kind": "start", "atom": atom})
            else:
                run = 0
                if on:
                    miss += 1
                    if miss >= need_end:
                        e = times[i - need_end + 1]
                        events.append({"t": e, "kind": "end", "atom": atom})
                        spans.append((atom, s0, e))
                        on, miss = False, 0
        if on:
            spans.append((atom, s0, end_t))
    events.sort(key=lambda e: (e["t"], e["kind"] == "start"))
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    result = {"events": events, "objects": [], "end": end_t}
    (out / "keywords-events.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / "키워드.jsonl").write_text("".join(json.dumps({"line": a, "start": s, "end": e}, ensure_ascii=False) + "\n" for a, s, e in sorted(spans, key=lambda x: x[1])), encoding="utf-8")
    sys.path.insert(0, str(Path(__file__).parent))
    import score_keywords
    from yq import ANS, V, kw_summary
    ans = json.loads((ANS / f"{V}.json").read_text(encoding="utf-8"))
    s = kw_summary(score_keywords.score(ans, result, end=end_t))
    (out / "점수.json").write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8")
    print("줄", len(spans), "잡음", s["잡음"], "헛줄", s["헛줄"], "둘 다 쓰는 관계", s["둘 다 쓰는 관계 잡음"], "시각 차이", s["시각 차이"])
    print(json.dumps(s["관계마다"], ensure_ascii=False))


if __name__ == "__main__":
    if sys.argv[1] == "ask":
        ask(*sys.argv[2:7])
    else:
        lines(sys.argv[2], sys.argv[3])
