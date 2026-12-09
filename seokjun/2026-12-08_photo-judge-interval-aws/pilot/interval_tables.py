"""간격 실험 보고서 표(12-09): 간격 × 판정 방식 표 둘 — 다시 묻기(미리 정한 방식)와 GPU 판정 AI가 실제로 낸 답.

    python interval_tables.py <결과 폴더(interval-full·interval-gpu가 든 곳)> <보고서 폴더>
    → 표-간격-방식.md(간격 × 판정 방식 표 둘, 사진 0.5초에서 판정 AI가 쉴 때·돌 때 모델별 시간)
"""
import json
import statistics
import sys
from pathlib import Path

from interval_report import EVERY, POLICIES
from pick_best import row
from speed_report import load


def n(x):
    return f"{x:g}"


def answer_hits(d):
    """정답 키워드로 다시 물은 3번의 맞힌 신호 가운데 값."""
    res = json.loads((d / "acc" / "judge.json").read_text(encoding="utf-8"))
    return sorted(int(res[f"answer-{i}"]["앱이 낸 신호"]["맞음"].split("/")[0]) for i in (1, 2, 3))[1]


def split_times(d):
    """사진마다 처리 시간이 판정 AI 부름과 겹쳤는지로 나눈 가운데 값(ms): {«쉴 때»|«돌 때»: (사진 수, 한 장, YOLOE, 한 번 더, RTMW, 시선)}.
    판정 AI가 없는 조건(판단 기록 없음)은 {«없음»: ...} 하나. RTMW·시선은 값이 있는 사진(사람이 보인 사진)만."""
    jsonl = lambda f: [json.loads(x) for x in (d / f).read_text(encoding="utf-8").splitlines() if x] if (d / f).exists() else []
    busy = {}
    for j in jsonl("judges.jsonl"):
        busy.setdefault(j["video"], []).append((j["start"], j["end"]))
    out = {}
    for name, keep in (("쉴 때" if busy else "없음", False), ("돌 때", True)):
        ps = [p for p in jsonl("photos.jsonl") if any(s < p["end"] and p["start"] < e for s, e in busy.get(p["video"], [])) == keep]
        med = lambda k: round(statistics.median(v), 1) if (v := [p[k] for p in ps if p[k] is not None]) else None
        if ps:
            out[name] = (len(ps), med("total_ms"), med("yolo_ms"), med("low_ms"), med("rtmw_ms"), med("gaze_ms"))
    return out


def main(root, out):
    root, out = Path(root), Path(out)
    lines = ["### 다시 묻기(미리 정한 방식, 우리 키워드 3번의 가운데 값)", "",
             "| 사진 간격 | 판정 방식 | 맞힌 신호 | 가짜 신호 | 늦음(초) | 바쁜 시간 합(%) | 버린 사진(%) | 정답 키워드로 맞힌 신호 |",
             "|---|---|---|---|---|---|---|---|"]
    for e in EVERY:
        for p, name in POLICIES:
            d = root / "interval-full" / f"p{e}-{p}"
            r, s = row(d), load(d)
            lines.append(f"| {n(e)}초 | {name} | {n(r['맞힘'])}/64 | {n(r['가짜'])} | {r['늦음']:.1f} | {r['바쁜 시간 합(%)']} | "
                         f"{s.get('버린 사진(%)', 0)} | {answer_hits(d)}/64 |")
    lines += ["", "### GPU 판정 AI가 실제로 낸 답(맞힌 신호 · 가짜 신호)", "",
              "| 사진 간격 | " + " | ".join(name for _, name in POLICIES) + " |", "|---" * (len(POLICIES) + 1) + "|"]
    for e in EVERY:
        cells = [(lambda r: f"{n(r['맞힘'])} · {n(r['가짜'])}")(row(root / "interval-gpu" / f"p{e}-{p}")) for p, _ in POLICIES]
        lines.append(f"| {n(e)}초 | " + " | ".join(cells) + " |")
    lines += ["", "### 사진 0.5초 간격: 판정 AI가 쉴 때·돌 때 사진 AI 시간(가운데 값, ms)", "",
              "| 조건 | 판정 AI | 사진 수 | 한 장 | YOLOE | 한 번 더 YOLOE | RTMW | 시선 |", "|---|---|---|---|---|---|---|---|"]
    for name, d in [("사진 AI만(0.1초)", root / "interval-full" / "base-photo0.1")] + \
            [(f"0.5초 · {pn}", root / "interval-full" / f"p0.5-{p}") for p, pn in POLICIES]:
        for when, v in split_times(d).items():
            lines.append(f"| {name} | {when} | {v[0]} | " + " | ".join("-" if x is None else f"{x:.1f}" for x in v[1:]) + " |")
    out.mkdir(parents=True, exist_ok=True)
    (out / "표-간격-방식.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
