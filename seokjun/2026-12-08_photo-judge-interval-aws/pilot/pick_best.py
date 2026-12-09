"""간격 실험에서 가장 좋은 간격 고르기(12-09 결정, 돌리기 전에 정함 — decisions.md).

    python pick_best.py <결과 폴더(조건 폴더들)> [<결과.json>]

본 조건(p<사진 간격>-<판정 방식>) 가운데 차례대로 줄인다:
1. GPU 판단 실패가 있는 조건은 뺀다.
2. 우리 키워드로 맞힌 신호 수(다시 묻기 3번의 가운데 값): 가장 좋은 조건과 차이가 흔들림 이하면 같은 수준으로 남긴다.
3. 가짜 신호 수(3번의 가운데 값): 가장 적은 조건과 차이가 흔들림 이하면 남긴다.
4. 여유: 사진 AI·판정 AI 바쁜 시간(영상 시간 중 일한 비율) 합이 가장 적은 조건.
5. 그래도 여럿이면 늦음 가운데 값이 짧은 조건.
흔들림 = 반복 확인 두 쌍(같은 조건을 두 번 돌림)에서 생긴 맞힘·가짜 차이 중 큰 값.
판정 AI가 멈춰 한 번 더 돌린 조건(redo-<조건>)은 다시 돈 것을 쓴다(12-09 결정, stalls.py). 처음 것도 표에 남긴다.
"""
import json
import sys
from pathlib import Path

import numpy as np

from speed_report import load
from stalls import stalls

PAIRS = [("p0.1-continuous", "again-p0.1-continuous"), ("p0.2-fixed2", "again-p0.2-fixed2")]


def acc_numbers(d):
    """우리 키워드 다시 묻기(ours-1..3)의 가운데 값: (맞힌 신호 수, 가짜 수, 늦음 가운데 초)."""
    res = json.load(open(Path(d) / "acc" / "judge.json", encoding="utf-8"))
    runs = [res[k] for k in sorted(res) if k.rsplit("-", 1)[0] == "ours"]
    if not runs:
        raise ValueError(f"{Path(d).name}: 우리 키워드 다시 묻기 결과 없음")
    late = [r["늦음"]["가운데"] for r in runs if r["늦음"]["가운데"] is not None]
    return (float(np.median([int(r["앱이 낸 신호"]["맞음"].split("/")[0]) for r in runs])),
            float(np.median([r["앱이 낸 신호"]["가짜"] for r in runs])),
            float(np.median(late)) if late else None)


def row(d):
    s = load(d)
    hit, fake, late = acc_numbers(d)
    j = Path(d) / "judges.jsonl"
    stall = len(stalls([json.loads(l) for l in j.read_text(encoding="utf-8").splitlines() if l])) if j.exists() else 0
    return {"조건": Path(d).name, "판단 실패": s.get("판단 실패", 0), "멈춤": stall, "맞힘": hit, "가짜": fake,
            "바쁜 시간 합(%)": round(s.get("사진 AI 바쁜 시간(%)", 0) + s.get("판정 AI 바쁜 시간(%)", 0), 1), "늦음": late}


def effective(rows):
    """다시 돌린 조건은 다시 돈 것으로 바꾼다(이름은 원래 조건, «다시 돌림» 표시). redo- 줄 자체는 뺀다."""
    redo = {r["조건"][len("redo-"):]: r for r in rows if r["조건"].startswith("redo-")}
    return [{**redo[r["조건"]], "조건": r["조건"], "다시 돌림": True} if r["조건"] in redo else r
            for r in rows if not r["조건"].startswith("redo-")]


def noise(rows):
    """흔들림: 반복 확인 쌍마다 두 번의 맞힘·가짜 차이, 그중 큰 값."""
    by = {r["조건"]: r for r in rows}
    missing = [x for a, b in PAIRS for x in (a, b) if x not in by]
    if missing:
        raise ValueError(f"반복 확인 쌍이 모자람: {missing}")
    return (max(abs(by[a]["맞힘"] - by[b]["맞힘"]) for a, b in PAIRS),
            max(abs(by[a]["가짜"] - by[b]["가짜"]) for a, b in PAIRS))


def pick(rows, m_hit, m_fake):
    """규칙 차례대로 줄인 후보 [(단계, 남은 조건 이름들)]와 고른 줄. rows = 본 조건만."""
    steps = []
    c = [r for r in rows if r["판단 실패"] == 0]
    steps.append(("판단 실패 없음", c))
    best = max(r["맞힘"] for r in c)
    c = [r for r in c if r["맞힘"] >= best - m_hit]
    steps.append((f"맞힘 ≥ {best:g} − 흔들림 {m_hit:g}", c))
    best = min(r["가짜"] for r in c)
    c = [r for r in c if r["가짜"] <= best + m_fake]
    steps.append((f"가짜 ≤ {best:g} + 흔들림 {m_fake:g}", c))
    best = min(r["바쁜 시간 합(%)"] for r in c)
    c = [r for r in c if r["바쁜 시간 합(%)"] == best]
    steps.append((f"바쁜 시간 합 가장 적음({best:g}%)", c))
    c = sorted(c, key=lambda r: (r["늦음"] is None, r["늦음"] or 0.0))
    steps.append(("늦음 가장 짧음", c[:1]))
    return [(name, [r["조건"] for r in rs]) for name, rs in steps], c[0]


def main():
    root = Path(sys.argv[1])
    dirs = [d for d in sorted(root.iterdir()) if (d / "acc" / "judge.json").exists()]
    rows = [row(d) for d in dirs]
    eff = effective(rows)
    m_hit, m_fake = noise(eff)
    main_rows = [r for r in eff if r["조건"].startswith("p")]
    steps, chosen = pick(main_rows, m_hit, m_fake)
    print("| 조건 | 판단 실패 | 판정 AI 멈춤 | 맞힘 | 가짜 | 바쁜 시간 합(%) | 늦음 가운데(초) |")
    print("|---|---|---|---|---|---|---|")
    for r in rows:
        print(f"| {r['조건']} | {r['판단 실패']} | {r['멈춤']} | {r['맞힘']:g} | {r['가짜']:g} | {r['바쁜 시간 합(%)']} | {r['늦음']} |")
    print(f"\n흔들림: 맞힘 {m_hit:g}, 가짜 {m_fake:g}")
    for name, left in steps:
        print(f"- {name}: {', '.join(left)}")
    print(f"\n고른 조건: {chosen['조건']}")
    if len(sys.argv) > 2:
        Path(sys.argv[2]).write_text(json.dumps({"흔들림": {"맞힘": m_hit, "가짜": m_fake}, "단계": steps, "고른 조건": chosen, "조건": rows},
                                                ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
