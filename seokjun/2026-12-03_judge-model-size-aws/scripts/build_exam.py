"""판단 AI 크기 비교 실험: 고정한 판단 글과 정답 규칙으로 시험지(exam.json)를 만든다.

쓰는 법: python scripts/judge-size/build_exam.py <판단 글 폴더> <exam.json>
판단 글 폴더에는 scripts/keyword-video.ts가 쓴 <clip>-slow15.keywords.jsonl·.keywords.world.jsonl이 있다.
정답 규칙: docs/experiments/judge-model-size-2026-12-03/gt-spans.json (계획서 4절).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GT = json.loads((ROOT / "docs/experiments/judge-model-size-2026-12-03/gt-spans.json").read_text(encoding="utf-8"))


def labels(day: dict, orig: float) -> tuple[str, set[str]]:
    """원래 영상 orig초의 채점 기준 상태와 맞음으로 세는 상태들."""
    last = max(b for _, b, _ in day["primary"]) + 1
    x = min(max(orig, 0.0), last - 1e-6)
    primary = next(s for a, b, s in day["primary"] if a <= x < b + 1)
    ok = {primary} | {s for a, b, s in day["also"] if a <= x < b + 1}
    return primary, ok


def main(src: Path, out: Path) -> None:
    slow, lag = GT["slow"], GT["lagSlowSeconds"] / GT["slow"]
    rows = []
    for day in GT["days"]:
        base = src / f"{day['clip']}-slow15.keywords"
        if not Path(f"{base}.jsonl").exists():
            print(f"없음, 건너뜀: {day['clip']}")
            continue
        texts = [json.loads(l) for l in Path(f"{base}.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
        worlds = [json.loads(l) for l in Path(f"{base}.world.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
        assert len(texts) == len(worlds), (day["clip"], len(texts), len(worlds))
        current, prev, last_sec = "idle", "", None
        for i, (tx, w) in enumerate(zip(texts, worlds)):
            # 영상이 끝난 뒤 남긴 줄(같은 초가 이어짐)은 빼고, 끝난 첫 줄 하나만 둔다
            if w["sec"] < 0 or w["sec"] == last_sec:
                continue
            last_sec = w["sec"]
            orig = w["sec"] / slow
            primary, ok = labels(day, orig)
            # 늦음 허용: 바뀐 뒤 느린 영상 4초 안이면 바뀌기 전 상태도 맞음
            k = orig - lag
            while k < orig:
                ok |= {labels(day, k)[0]}
                k += 0.1
            rows.append({"day": day["day"], "clip": day["clip"], "fsm": day["fsm"], "i": i, "at": w["at"], "sec": w["sec"],
                         "orig": round(orig, 2), "text": tx["text"], "prevText": prev, "current": current,
                         "primary": primary, "accepted": sorted(ok)})
            prev = tx["text"]
            if primary != "unknown":
                current = primary
    out.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    by = {}
    for r in rows:
        by.setdefault(r["primary"], 0)
        by[r["primary"]] += 1
    print(f"문제 {len(rows)}개", by)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
