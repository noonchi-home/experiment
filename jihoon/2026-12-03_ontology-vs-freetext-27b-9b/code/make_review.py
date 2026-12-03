#!/usr/bin/env python3
"""정답표 검토 페이지 생성: data/answer_key.json + data/frames/fNN.jpg -> review/answer_review.html

사용: python3 code/make_review.py   (실험 폴더에서, 표준 라이브러리만 사용)
사진을 base64로 박은 단일 HTML이라 더블클릭으로 열린다. 커밋 대상 아님(사진 포함).
"""
import base64
import html
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KEY = json.loads((ROOT / "data" / "answer_key.json").read_text(encoding="utf-8"))
OUT = ROOT / "review" / "answer_review.html"

# 팀 사건표 「물 마시기 2」 (answer-timeline.md 72~93행) 그대로. (시작초, 끝초, 문장)
TIMELINE = [
    (0, 0, "부엌 쪽(냉장고)이 보임. 사람 없음"),
    (1, 4, "컵을 들고 부엌에서 나와 식탁으로 걸어옴"),
    (5, 5, "식탁에 컵을 내려놓음. 식탁 위에 물병"),
    (6, 8, "식탁 옆에 서서 의자를 뺌"),
    (9, 10, "앉는 중(몸 숙임)"),
    (11, 11, "의자에 앉아 있음"),
    (12, 14, "물병을 들고 뚜껑을 엶"),
    (15, 17, "물병으로 컵에 물을 따름"),
    (18, 21, "물병 뚜껑을 닫고 식탁에 내려놓음"),
    (22, 22, "컵을 잡아 듦"),
    (23, 27, "컵으로 마심"),
    (28, 29, "컵을 식탁에 내려놓음"),
    (30, 31, "일어나는 중"),
    (32, 33, "서 있음. 식탁 위 컵을 집음"),
    (34, 41, "컵을 들고 부엌으로 걸어감"),
    (42, 45, "싱크대에 컵을 넣음"),
    (46, 46, "손을 빼고 떠남"),
    (47, 48, "싱크대 안에 컵, 사람은 화면에 없음"),
]

# 이전 메모의 "특히 볼 곳": (프레임 번호, 칸)
WATCH = (
    {(i, "holding_bottle") for i in range(9, 16)}
    | {(7, "posture"), (8, "posture"), (16, "drinking"), (20, "drinking")}
    | {(21, "posture"), (22, "posture"), (1, "posture"), (32, "posture"), (33, "posture"), (31, "posture")}
)

SCORED = [  # (키, 이름, 선택지)
    ("posture", "자세", ["sitting", "standing", "skip"]),
    ("holding_bottle", "병 들기", ["yes", "no", "skip"]),
    ("pouring", "따르기", ["yes", "no", "skip"]),
    ("drinking", "마시기", ["yes", "no", "skip"]),
    ("cup_place", "컵 자리", ["in_hand", "on_table", "in_sink", "skip"]),
]
REF = [
    ("person", "사람 보임(참고)", ["present", "absent", "skip"]),
]


def timeline_at(t: float) -> str:
    s = math.floor(t)
    for a, b, text in TIMELINE:
        if a <= s <= b:
            return f"0:{a:02d}" + (f"~0:{b:02d}" if b != a else "") + " " + text
    return ""


def select(i: int, key: str, name: str, opts: list, val: str, scored: bool) -> str:
    o = "".join(
        f'<option value="{v}"{" selected" if v == val else ""}>{v}</option>' for v in opts
    )
    cls = "cell" + ("" if scored else " ref") + (" watch" if (i, key) in WATCH else "")
    return (
        f'<label class="{cls}" data-orig="{val}"><span>{name}</span>'
        f'<select data-f="{i}" data-k="{key}">{o}</select></label>'
    )


rows = []
for idx, fr in enumerate(KEY["frames"], 1):
    jpg = ROOT / "data" / "frames" / f"f{idx:02d}.jpg"
    b64 = base64.b64encode(jpg.read_bytes()).decode()
    cells = "".join(select(idx, k, n, o, fr[k], True) for k, n, o in SCORED)
    cells += "".join(select(idx, k, n, o, fr[k], False) for k, n, o in REF)
    rows.append(
        f'<section class="row" id="f{idx:02d}">'
        f'<div class="pic"><img loading="lazy" src="data:image/jpeg;base64,{b64}" alt="f{idx:02d}"></div>'
        f'<div class="info"><h3>f{idx:02d} · {fr["t"]:g}초 <small>(영상 0:{math.floor(fr["t"]):02d})</small></h3>'
        f'<p class="tl">{html.escape(timeline_at(fr["t"]))}</p>'
        f'<div class="cells">{cells}</div></div></section>'
    )

ev_rows = "".join(
    f'<tr><td>{html.escape(e["trigger"])}</td><td>{e["start"]}~{e["end"]}초</td>'
    f'<td>{e["start"]-2}~{e["end"]+8}초</td><td>{html.escape(e.get("note", "") + (" (본 집계 제외)" if e.get("main") is False else ""))}</td></tr>'
    for e in KEY["events"]
)

PAGE = """<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>정답표 검토 (물 마시기 2)</title>
<style>
body{font:14px/1.5 -apple-system,"Apple SD Gothic Neo",sans-serif;margin:0;background:#f4f4f2;color:#222}
header{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid #ddd;padding:10px 20px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
header b{font-size:16px} button{padding:6px 12px;border:1px solid #888;border-radius:6px;background:#fafafa;cursor:pointer}
#cnt{color:#b00;font-weight:600}
main{max-width:1100px;margin:0 auto;padding:16px}
details{background:#fff;border:1px solid #ddd;border-radius:8px;padding:8px 14px;margin-bottom:14px}
table{border-collapse:collapse;width:100%} td,th{border-bottom:1px solid #eee;padding:3px 8px;text-align:left;font-size:13px}
.row{display:flex;gap:16px;background:#fff;border:1px solid #ddd;border-radius:8px;margin-bottom:12px;padding:10px}
.pic{flex:0 0 560px}.pic img{width:560px;border-radius:4px;display:block}
.info{flex:1;min-width:260px}.info h3{margin:0 0 4px}.info small{color:#777;font-weight:400}
.tl{margin:0 0 8px;padding:4px 8px;background:#eef4ff;border-radius:4px;color:#234}
.cells{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.cell{display:flex;justify-content:space-between;align-items:center;border:1px solid #ccc;border-radius:6px;padding:4px 8px;background:#fff}
.cell.ref{background:#f7f7f7;color:#666;font-size:12px}
.cell.watch{border:2px solid #e6a800;background:#fffbe6}
.cell.changed{background:#ffd9d9;border-color:#d33}
select{font:inherit}
.note{color:#666;font-size:12px}
</style></head><body>
<header><b>정답표 검토 · 물 마시기 2 (33장)</b><span>바꾼 칸: <span id="cnt">0</span>개</span>
<button id="exp">answer_key.reviewed.json 내보내기</button><button id="copy">변경 목록 복사</button><button id="reset">전부 원래대로</button>
<span class="note">노란 테두리 = 지난번에 "특히 볼 곳"으로 적어 둔 칸 · 자동 저장됨</span></header>
<main>
<details><summary>보는 법·규칙 (눌러서 펼치기)</summary>
<p class="note">채점은 5칸(자세·병 들기·따르기·마시기·컵 자리, 2026-12-03 컵 자리 추가). 사람 보임은 참고. <b>skip</b> = 바뀌는 중(앉는 중·내려놓는 중·집는 중)이거나 가려져서 정답을 정할 수 없는 장면 → 채점에서 뺌. 정답이 바뀌는 앞뒤 1프레임(±1.5초)은 어느 쪽이든 허용하므로 경계는 너무 따지지 않아도 됨. 파란 줄은 팀 사건표(영상 시각 0:SS는 [SS, SS+1)초)에서 그 사진 시각이 속한 문장.</p></details>
<details><summary>사건 정답 12개 + 왼쪽 자리(보기만)</summary>
<table><tr><th>트리거</th><th>정답 시각</th><th>인정 창(2초 전~8초 뒤)</th><th>비고</th></tr>__EV__</table></details>
__ROWS__
</main>
<script>
const KEY=__KEY__;const LS='answer_review_v1';
const sels=[...document.querySelectorAll('select')];
const saved=JSON.parse(localStorage.getItem(LS)||'{}');
function refresh(){let n=0;sels.forEach(s=>{const lab=s.parentElement;const ch=s.value!==lab.dataset.orig;lab.classList.toggle('changed',ch);if(ch)n++});document.getElementById('cnt').textContent=n}
sels.forEach(s=>{const k=s.dataset.f+'.'+s.dataset.k;if(saved[k])s.value=saved[k];
 s.addEventListener('change',()=>{const o=JSON.parse(localStorage.getItem(LS)||'{}');o[k]=s.value;localStorage.setItem(LS,JSON.stringify(o));refresh()})});
refresh();
function diffs(){return sels.filter(s=>s.value!==s.parentElement.dataset.orig).map(s=>`f${String(s.dataset.f).padStart(2,'0')} ${s.dataset.k}: ${s.parentElement.dataset.orig} → ${s.value}`)}
document.getElementById('exp').onclick=()=>{const out=JSON.parse(JSON.stringify(KEY));
 sels.forEach(s=>{out.frames[s.dataset.f-1][s.dataset.k]=s.value});
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,1)],{type:'application/json'}));a.download='answer_key.reviewed.json';a.click()};
document.getElementById('copy').onclick=()=>{const t=diffs().join('\\n')||'(변경 없음)';navigator.clipboard.writeText(t);alert('복사됨:\\n'+t)};
document.getElementById('reset').onclick=()=>{if(confirm('바꾼 것을 모두 되돌릴까요?')){localStorage.removeItem(LS);location.reload()}};
</script></body></html>"""

OUT.parent.mkdir(exist_ok=True)
OUT.write_text(
    PAGE.replace("__EV__", ev_rows).replace("__ROWS__", "\n".join(rows)).replace("__KEY__", json.dumps(KEY, ensure_ascii=False)),
    encoding="utf-8",
)
print(f"wrote {OUT} ({OUT.stat().st_size/1e6:.1f} MB, {len(rows)} rows)")
