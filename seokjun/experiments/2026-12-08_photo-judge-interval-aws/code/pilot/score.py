"""raw/*.jsonl을 정답(answers.json)과 비교해 out/결과표.md를 만든다(CPU로 된다).

    python score.py   (기본: 영상 runtime/pilot-videos, 결과 runtime/pilot-out)
"""
import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

from common import OUT, RUNTIME, VIDEOS, DRINK, LHAND, PASS, RHAND, gaze_on, in_spans, load_answers, mouth_near_drink, read_raw, seen


def pct(hit, n):
    return None if n == 0 else hit / n


def fmt(v, line=None):
    if v is None:
        return "—"
    mark = "" if line is None else (" ○" if v >= line else " ×")
    return f"{v * 100:.0f}%{mark}"


def score_video(rows, ans):
    r = {}
    m = [x for x in rows if in_spans(x["t"], ans["mouth"])]
    r["mouth_n"] = len(m)
    r["yolo_drink"] = pct(sum(seen(x, DRINK) for x in m), len(m))
    r["rtmw_mouth"] = pct(sum(mouth_near_drink(x) for x in m), len(m))
    r["look"] = {}
    for cls, spans in ans["look"].items():
        lk = [x for x in rows if in_spans(x["t"], spans)]
        r["look"][cls] = {"n": len(lk), "yolo": pct(sum(seen(x, {cls}) for x in lk), len(lk)),
                          "gaze": pct(sum(gaze_on(x, cls) for x in lk), len(lk))}
    ids = defaultdict(set)
    for x in rows:
        for d in x["yolo"]:
            if d["id"] is not None:
                ids["drink" if d["cls"] in DRINK else d["cls"]].add(d["id"])
    r["track"] = {k: (len(ids[k]), c, len(ids[k]) - c) for k, c in ans["count"].items()}
    hand = [p[2] for x in rows if x["kpts"] for i, p in enumerate(x["kpts"]) if i in LHAND or i in RHAND]
    r["hand_score"] = float(np.mean(hand)) if hand else None
    r["inout_mean"] = float(np.mean([x["gaze"]["inout"] for x in rows if x["gaze"]])) if any(x["gaze"] for x in rows) else None
    r["head"] = {s: sum(x["head_src"] == s for x in rows) for s in ("face", "head", "none")}
    r["photos"] = len(rows)
    r["person"] = sum(any(d["cls"] == "person" for d in x["yolo"]) for x in rows)
    return r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(OUT))
    a = ap.parse_args()
    out = Path(a.out)
    answers = load_answers()
    res = {raw.stem: score_video(read_raw(raw), answers[raw.stem]) for raw in sorted((out / "raw").glob("*.jsonl"))}

    L = ["# 사전 시험 결과표", "", f"합격선: YOLO 찾은 비율 {PASS['yolo']:.0%} 이상, 추적 번호 바뀜 영상당 {PASS['track']}번 이하, "
         f"RTMW 입이 컵 근처 {PASS['rtmw']:.0%} 이상, 시선이 대상 안 {PASS['gaze']:.0%} 이상. ○ 넘음, × 못 넘음, — 해당 구간 없음.", ""]
    L += ["## 1. 마시기 (정답 «입에 댐» 구간의 사진만)", "", "| 영상 | 사진 수 | 컵·병 찾음 (YOLO) | 입이 컵 근처 (RTMW) |", "|---|---|---|---|"]
    tot = defaultdict(lambda: [0, 0])
    for v, r in res.items():
        L.append(f"| {v} | {r['mouth_n']} | {fmt(r['yolo_drink'], PASS['yolo'])} | {fmt(r['rtmw_mouth'], PASS['rtmw'])} |")
        for k in ("yolo_drink", "rtmw_mouth"):
            if r[k] is not None:
                tot[k][0] += r[k] * r["mouth_n"]; tot[k][1] += r["mouth_n"]
    L.append(f"| **전체** | {tot['yolo_drink'][1]} | {fmt(pct(*tot['yolo_drink']), PASS['yolo'])} | {fmt(pct(*tot['rtmw_mouth']), PASS['rtmw'])} |")
    L += ["", "## 2. 바라봄 (정답 «바라봄» 구간의 사진만)", "", "| 영상 | 대상 | 사진 수 | 대상 찾음 (YOLO) | 시선이 대상 안 (Gaze-LLE) |", "|---|---|---|---|---|"]
    for v, r in res.items():
        for cls, x in r["look"].items():
            L.append(f"| {v} | {cls} | {x['n']} | {fmt(x['yolo'], PASS['yolo'])} | {fmt(x['gaze'], PASS['gaze'])} |")
            for k in ("yolo", "gaze"):
                if x[k] is not None:
                    tot["look_" + k][0] += x[k] * x["n"]; tot["look_" + k][1] += x["n"]
    L.append(f"| **전체** | | {tot['look_yolo'][1]} | {fmt(pct(*tot['look_yolo']), PASS['yolo'])} | {fmt(pct(*tot['look_gaze']), PASS['gaze'])} |")
    L += ["", "## 3. 추적 (영상 전체에서 그 종류에 붙은 번호 개수 − 실제 개수 = 바뀐 횟수로 셈)", "",
          "카메라가 다른 방·다른 장면으로 넘어가면 번호가 새로 붙는 것이 정상이다. 겹쳐 그린 영상으로 확인한다.", "",
          "| 영상 | 종류: 번호 개수 / 실제 개수 (바뀐 횟수) | 가장 많이 바뀐 횟수 |", "|---|---|---|"]
    for v, r in res.items():
        worst = max([d for _, _, d in r["track"].values()] or [0])
        cells = ", ".join(f"{k}: {n}/{c} ({d:+d})" for k, (n, c, d) in r["track"].items())
        L.append(f"| {v} | {cells} | {worst}{' ○' if worst <= PASS['track'] else ' ×'} |")
    L += ["", "## 4. 참고", "", "| 영상 | 사진 수 | 사람 찾은 사진 | 손가락 점 확신 평균 | 시선 화면 안 점수 평균 | 머리 상자: 얼굴 점 / 코·눈·귀 / 못 찾음 |", "|---|---|---|---|---|---|"]
    for v, r in res.items():
        hs = "—" if r["hand_score"] is None else f"{r['hand_score']:.2f}"
        io = "—" if r["inout_mean"] is None else f"{r['inout_mean']:.2f}"
        L.append(f"| {v} | {r['photos']} | {r['person']} | {hs} | {io} | {r['head']['face']} / {r['head']['head']} / {r['head']['none']} |")
    run = out / "run.json"
    if run.exists():
        j = json.loads(run.read_text(encoding="utf-8"))
        L += ["", "## 5. 속도·메모리 (Qwen 없이 혼자 돌림, 첫 영상 앞 20장 예열 뺌)", "",
              f"GPU: {j.get('gpu')}, 시작 전 GPU 메모리 {j.get('gpu_mem_before_mb')}MB, torch 최대 {j.get('torch_max_alloc_mb')}MB", "",
              "| 영상 | 사진 수 | YOLO 중간값·95% (ms) | RTMW 중간값·95% (ms) | Gaze-LLE 중간값·95% (ms) | 끝난 뒤 GPU 메모리 (MB) |", "|---|---|---|---|---|---|"]
        for v, x in j["videos"].items():
            L.append(f"| {v} | {x['photos']} | {x['yolo_ms_median']} · {x['yolo_ms_p95']} | {x['rtmw_ms_median']} · {x['rtmw_ms_p95']} | "
                     f"{x['gaze_ms_median']} · {x['gaze_ms_p95']} | {x['gpu_mem_mb']} |")
    (out / "결과표.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print("\n".join(L))


if __name__ == "__main__":
    main()
