"""YOLO 대 Qwen 키워드 손 채점표(빈 칸)를 만든다(12-09). 규칙은 yolo-vs-qwen-plan.md «키워드 점수»(score_keywords.py와 같음)를 손으로 따라 하게 옮긴 것.
    python score_sheet.py <runs(키워드/<실행>.jsonl이 있는 폴더)> <answers/kw-water2.json> <채점표.md>
뽑은 줄은 낱말만 맞춰(Q_MAP) 적고, 맞음·헛줄 칸은 비워 둔다.
"""
import json
import sys
from pathlib import Path

from yq import TOGETHER, q_atom

REL = {"holding": "잡고 있음", "mouth_on": "입에 댐", "placed_on": "위에 놓여 있음", "sitting_on": "앉아 있음", "standing_at": "서 있음",
       "not_visible": "사람 안 보임", "carrying": "들고 옮김", "looking_at": "바라봄", "moving_up": "올라가는 중", "moving_down": "내려가는 중", "lying_on": "누워 있음"}
WORD = {"person": "사람", "dining_table": "식탁", "sink_counter": "싱크대", "dining_chair": "의자", "chair": "의자", "sink": "싱크대"}
RUNS = ["y-r1", "y-r2", "y-r3", "q2-r1", "q2-r2", "q2-r3", "q1-r1", "q1-r2", "q1-r3"]   # 키워드 폴더에 있는 실행만 쓴다(12-09 지금 Qwen 다시 재기: y·q2만)
NAME = {"y": "YOLO 0.5초마다", "q2": "Qwen 2초마다", "q1": "Qwen 1초마다"}

runs, gold_p, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
RUNS = [r for r in RUNS if (runs / "키워드" / f"{r}.jsonl").exists()]
gold = json.loads(gold_p.read_text(encoding="utf-8"))
w = lambda x: " 또는 ".join(WORD.get(v, v) for v in x) if isinstance(x, list) else WORD.get(x, x)


def josa(word, two):
    """받침이 있으면 앞 조사, 없으면 뒤 조사(이/가, 을/를, 이/가)."""
    c = word[-1]
    has = "가" <= c <= "힣" and (ord(c) - 0xAC00) % 28 != 0
    return word + (two[0] if has else two[1])


def gold_text(g):
    s, r, o = w(g["s"]), g["r"], g["o"] and w(g["o"])
    if r == "not_visible":
        return "사람 안 보임"
    if r == "mouth_on":
        return f"{josa(s, '이가')} {o}에 입을 댐"
    if r == "placed_on":
        return f"{josa(s, '이가')} {o} 위에 놓여 있음"
    if r == "sitting_on":
        return f"{josa(s, '이가')} {o}에 앉아 있음"
    if r in ("holding", "carrying", "looking_at"):
        return f"{josa(s, '이가')} {josa(o, '을를')} {REL[r]}"
    return f"{josa(s, '이가')} {REL[r]}"


def scored(run, x):
    """뽑은 줄 → (채점 낱말, 뺀 까닭)."""
    raw = "".join(f"{{{v}}}" for v in (x["s"], x["r"], x["o"]) if v is not None)
    if run.startswith("q"):
        a = q_atom(raw)
        return (a, "") if a else ("", "방·내용물 줄(정답에 없는 종류)")
    return (raw, "") if x["r"] in REL else ("", "정답에 없는 종류")


md = ["# YOLO 대 Qwen 키워드 채점표 (물 마시는 영상 kw-water2, 2026-12-09)", "",
      "결과를 보기 전에 정한 규칙(`yolo-vs-qwen-plan.md` «키워드 점수», 자동 채점기 `pilot/score_keywords.py`와 같은 규칙)을 손으로 따라 하게 옮겼다. 빈 칸을 채운다.", "",
      "## 규칙", "", *([f"이 표의 Qwen은 지금 앱 방식(최신 main 6f9b1761, 장면 그래프로 물음)이다. YOLO는 3번의 키워드가 똑같다.", ""] if "scene" in str(runs) else []),
      "1. **정답:** 영상을 0.5초마다 한 장씩 보고 만든 정답 31줄(`answers/kw-water2.json`, 4판). 아래 «정답 줄» 표.",
      "2. **채점하는 뽑은 줄:** 정답에 있는 종류의 관계 줄만. Qwen의 방 줄(`{person}{unknown}` 등)·내용물 줄(`contents_unknown` 등)·TV 줄·시연자 줄은 뺀다(표에 «뺌»으로 적어 둠).",
      "3. **낱말 맞추기(Qwen 결과 보기 전에 정함):** `inside` → `placed_on`, `table` → 식탁, `counter` → 싱크대, `standing_at`은 대상을 지운다. 가구는 `sink`=싱크대, `chair`=의자.",
      "4. **물건 이름 짝:** 정답 물건(컵·물병)마다, 그 실행의 같은 종류 이름(cup_1, cup_2…) 가운데 그 물건 정답 줄들과 시간이 가장 많이 겹치는 이름 **하나**를 짝으로 정한다. 짝이 아닌 같은 종류 이름의 줄은 채점하지 않는다(배경 물건이나 쪼개진 이름 — 쪼개지면 놓침으로 드러남).",
      "5. **맞음:** 누가·관계·무엇이 같은 뽑은 줄이 정답 줄 시간의 **절반 이상** 겹치면 맞음. 겹친 비율 = 겹친 시간 ÷ 정답 줄 길이. 바라봄은 정답 대상 중 하나만 맞아도 된다.",
      "6. **시간 차이:** 맞은 줄의 시작 차이·끝 차이(뽑은 줄 − 정답, 초). 0.2초 안은 0으로 적는다(정답을 0.2초 간격으로 봄).",
      "7. **헛줄:** 채점하는 뽑은 줄 가운데, 같은 뜻의 정답 줄과 시간이 **하나도** 안 겹치는 줄. 바라봄은 «채점에서 빼는 구간» 안의 시간은 빼고 본다.",
      "8. **점수 두 가지:** 전체 31줄 중 맞음, 그리고 두 방식이 다 쓰는 관계(잡고 있음·입에 댐·위에 놓여 있음·앉아 있음·서 있음·사람 안 보임) 14줄 중 맞음. Qwen 키워드 글에는 바라봄·들고 옮김·올라가는/내려가는 중 줄이 나오지 않기 때문이다.",
      "9. **한계:** 이 영상은 YOLO 키워드 규칙을 맞출 때 쓴 영상이라 YOLO에 유리하다.", "",
      "예) 정답 4번 «사람이 컵에 입을 댐» 23.4~27.9초, 뽑은 줄 `{person}{mouth_on}{cup_1}` 24.0~28.0초 → 겹친 시간 3.9초 ÷ 4.5초 = 0.87 → 맞음, 시작 차이 +0.6, 끝 차이 0(0.1이라 0.2 안).", "",
      "## 채점에서 빼는 구간(바라봄만)", "", "| 시작(초) | 끝(초) | 까닭 |", "|---|---|---|"]
md += [f"| {u['t'][0]} | {u['t'][1]} | {u['why']} |" for u in gold["unknown"]]
md += ["", "## 정답 줄", "", "| 번호 | 정답 줄 | 시작(초) | 끝(초) | 두 방식이 다 쓰는 관계 |", "|---|---|---|---|---|"]
for i, g in enumerate(gold["spans"], 1):
    md.append(f"| {i} | {gold_text(g)} | {g['t'][0]} | {g['t'][1]} | {'○' if g['r'] in TOGETHER else ''} |")
md += ["", "## 점수 모음", "", "| 실행 | 컵 짝 이름 | 물병 짝 이름 | 맞음(31줄 중) | 맞음(14줄 중) | 헛줄 | 시작 차이 가운데(초) | 끝 차이 가운데(초) |", "|---|---|---|---|---|---|---|---|"]
md += [f"| {r} ({NAME[r.split('-')[0]]}) | | | | | | | |" for r in RUNS]
for r in RUNS:
    lines = [json.loads(l) for l in open(runs / "키워드" / f"{r}.jsonl", encoding="utf-8")]
    md += ["", f"## {r} — {NAME[r.split('-')[0]]} {r[-1]}회차", "", "컵 짝 이름: ____ · 물병 짝 이름: ____", "",
           "| 정답 번호 | 정답 줄 | 정답 시작 | 정답 끝 | 짝 줄 번호 | 겹친 비율 | 맞음 | 시작 차이 | 끝 차이 |", "|---|---|---|---|---|---|---|---|---|"]
    md += [f"| {i} | {gold_text(g)} | {g['t'][0]} | {g['t'][1]} | | | | | |" for i, g in enumerate(gold["spans"], 1)]
    md += ["", "| 줄 번호 | 뽑은 줄(그대로) | 채점 낱말 | 시작(초) | 끝(초) | 채점 | 헛줄 |", "|---|---|---|---|---|---|---|"]
    for n, x in enumerate(lines, 1):
        raw = "".join(f"{{{v}}}" for v in (x["s"], x["r"], x["o"]) if v is not None)
        a, why = scored(r, x)
        md.append(f"| {n} | `{raw}` | {'`' + a + '`' if a else ''} | {x['start']} | {x['end']} | {'넣음' if a else '뺌: ' + why} | |")
out.write_text("\n".join(md) + "\n", encoding="utf-8", newline="\n")
print("썼음", out, "실행", len(RUNS), "정답 줄", len(gold["spans"]))
