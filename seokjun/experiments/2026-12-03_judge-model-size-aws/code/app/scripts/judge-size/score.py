"""판단 AI 크기 비교 실험 채점(계획서 1·5절).

쓰는 법: python scripts/judge-size/score.py <기준 결과.jsonl> <비교 결과.jsonl> [...]
첫 파일이 기준(27B)이다. 균형 정답률 = 채점 기준 상태마다 맞힌 비율의 평균.
95% 범위는 영상마다 이어진 판단 10개(느린 영상 20초) 묶음을 다시 뽑아(블록 부트스트랩 10,000번) 구한다.
"""
import json
import random
import statistics
import sys
from collections import Counter, defaultdict


def load(path):
    rows = [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
    return {(r["day"], r["i"]): r for r in rows}


def balanced(rows):
    by = defaultdict(list)
    for r in rows:
        by[r["primary"]].append(r["correct"])
    per = {k: sum(v) / len(v) for k, v in by.items()}
    return sum(per.values()) / len(per), per


def blocks(keys, size=10):
    out, cur, last = [], [], None
    for k in sorted(keys):
        if cur and (k[0] != last or len(cur) == size):
            out.append(cur)
            cur = []
        cur.append(k)
        last = k[0]
    return out + ([cur] if cur else [])


def main(paths):
    runs = [load(p) for p in paths]
    keys = sorted(set.intersection(*[set(r) for r in runs]))
    base = runs[0]
    name = lambda run: next(iter(run.values()))["model"]
    print(f"공통 문제 {len(keys)}개, 상태별 문제 수 {dict(Counter(base[k]['primary'] for k in keys))}")
    for run in runs:
        rows = [run[k] for k in keys]
        b, per = balanced(rows)
        ms = [r["ms"] for r in rows if not r.get("error")]
        st = Counter(r["state"] for r in rows)
        trig = Counter(r["triggerStatus"] for r in rows)
        print(f"\n== {name(run)}")
        print(f"  균형 정답률 {b*100:.1f}점 · 전체 정답률 {sum(r['correct'] for r in rows)/len(rows)*100:.1f}%")
        print("  상태별:", {k: f"{v*100:.0f}%" for k, v in sorted(per.items())})
        print("  답한 상태:", dict(st))
        print("  트리거(혼자 고른 것):", dict(trig))
        if ms:
            q = statistics.quantiles(ms, n=20)
            print(f"  판단 시간 중간값 {statistics.median(ms)/1000:.2f}초 · 95번째 {q[18]/1000:.2f}초 (OpenRouter라 실제 서버 속도 아님)")
        cost = sum((r.get("usage") or {}).get("cost_usd") or 0 for r in rows)
        toks = [(r.get("usage") or {}).get("completion", 0) for r in rows]
        print(f"  출력 조각 중간값 {statistics.median(toks):.0f}개")
    bl = blocks(keys)
    rng = random.Random(0)
    for run in runs[1:]:
        diff0 = balanced([run[k] for k in keys])[0] - balanced([base[k] for k in keys])[0]
        ds = []
        for _ in range(10_000):
            pick = [k for blk in (rng.choice(bl) for _ in bl) for k in blk]
            try:
                ds.append(balanced([run[k] for k in pick])[0] - balanced([base[k] for k in pick])[0])
            except ZeroDivisionError:
                continue
        ds.sort()
        lo, hi = ds[int(0.025 * len(ds))], ds[int(0.975 * len(ds)) - 1]
        verdict = "합격(상태 점수)" if lo > -0.10 else "탈락(상태 점수)" if hi < -0.10 else "모름"
        only_b = sum(base[k]["correct"] and not run[k]["correct"] for k in keys)
        only_r = sum(run[k]["correct"] and not base[k]["correct"] for k in keys)
        print(f"\n{name(run)} − {name(base)}: {diff0*100:+.1f}점, 95% 범위 {lo*100:+.1f} ~ {hi*100:+.1f}점 → {verdict}")
        print(f"  기준만 맞힘 {only_b}개, 비교만 맞힘 {only_r}개")


if __name__ == "__main__":
    main(sys.argv[1:])
