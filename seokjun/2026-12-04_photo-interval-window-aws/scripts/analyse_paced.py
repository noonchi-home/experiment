"""공백 끔/켬 같이 돌린 시험 요약 (계획: docs/experiments/photo-interval-window-2026-12-04/plan-compact.md).
쓰는 법: python3 analyse_paced.py <paced 결과 폴더> <paced 판단 폴더> <이름/간격> [<이름/간격> ...]   예: off/i2000 on/i2000
"""
import glob, json, statistics as st, sys
R, C = sys.argv[1], sys.argv[2]
def q(v, p): v = sorted(v); return v[min(len(v) - 1, int(len(v) * p))] if v else float("nan")
print("| 실험 | 사진 요청 | 한 장 시간 중간/95%(초) | 답 토큰 중간 | 시간 초과 % | 모양 깨짐 % | 판단 문제 수 | 판단 시간 중간/95%/최대(초) | 2초 넘긴 % | 밀림 마지막(초) |")
print("|---|---|---|---|---|---|---|---|---|---|")
for k in sys.argv[3:]:
    calls, photos = [], []
    for f in glob.glob(f"{R}/{k}/*/raw.jsonl"):
        for l in open(f, encoding="utf-8"):
            if not l.strip(): continue
            r = json.loads(l)
            if r["kind"] == "call" and r.get("ok") and r.get("usage"): calls.append(r)
            if r["kind"] == "photo": photos.append(r["result"])
    n = len(photos); tmo = sum(x == "timeout" for x in photos); bad = sum(x not in ("ok", "timeout") for x in photos)
    j = [json.loads(l) for l in open(f"{C}/{k}/judge.jsonl", encoding="utf-8") if l.strip()]
    ms = [r["ms"] / 1000 for r in j]
    print(f"| {k} | {n} | {st.median(r['ms']/1000 for r in calls):.2f} / {q([r['ms']/1000 for r in calls],.95):.2f} | {st.median(r['usage']['completion'] for r in calls):.0f} | {100*tmo/n:.1f} | {100*bad/n:.1f} | {len(j)} | {st.median(ms):.2f} / {q(ms,.95):.2f} / {max(ms):.2f} | {100*sum(m>2 for m in ms)/len(ms):.0f} | {j[-1]['lagMs']/1000:.1f} |")
