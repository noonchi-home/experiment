"""간격 실험 GPU 판단 글용 키워드(12-09): 0.1초 사진 결과에서 every초마다 사진만 골라 키워드를 다시 만든다.
사진 간격마다 로봇이 알 수 있는 줄과 그 시각(known)이 다르므로, «새 줄이 생기면 바로» 부르기와 보내는 글이 그 간격을 따르게 한다.

    python interval_keywords.py <결과 폴더> 0.2 0.5 1.0      → <결과 폴더>/p0.2/keywords-3d/<영상>.json …
0.1초는 최종 키워드(prep-r7) 그대로다(같은 사진 결과·같은 카메라 길).
"""
import argparse
import json
from pathlib import Path

import keywords
from accuracy import WORLD
from common import RUNTIME, read_raw

R = RUNTIME / "pilot-out"
RAW = {"kw-water2": R / "final-r3/raw/kw-water2.jsonl", "kw-tv": R / "final-r3/raw/kw-tv.jsonl",
       "kw-reenter": R / "final-r3/raw/kw-reenter.jsonl", "kw-s3": R / "s3-r5/raw/kw-s3.jsonl"}   # prep-r7을 만든 사진 결과(kw_all)


def every_rows(rows, every):
    """사진 시각이 every의 배수인 줄만(GPU 실행이 every초마다 고르는 사진과 같음: live_speed.photo_loop)."""
    return [r for r in rows if abs(r["t"] / every - round(r["t"] / every)) < 1e-6]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("every", type=float, nargs="+")
    a = ap.parse_args()
    for every in a.every:
        d = Path(a.out) / f"p{every}"
        (d / "raw").mkdir(parents=True, exist_ok=True)
        for v, raw in RAW.items():
            rows = every_rows(read_raw(raw), every)
            f = d / "raw" / f"{v}.jsonl"
            f.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
            r = keywords.run(f, d / "keywords-3d", WORLD[v])
            print(f"p{every} {v}: 사진 {len(rows)}장, 사건 {len(r['events'])}개", flush=True)


if __name__ == "__main__":
    main()
