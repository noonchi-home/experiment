"""간격 실험 보고서 표(12-09): 간격 × 판정 방식 표 둘 — 다시 묻기(미리 정한 방식)와 GPU 판정 AI가 실제로 낸 답.

    python interval_tables.py <결과 폴더(interval-full·interval-gpu가 든 곳)> <보고서 폴더>
    → 표-간격-방식.md
"""
import json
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
    out.mkdir(parents=True, exist_ok=True)
    (out / "표-간격-방식.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
