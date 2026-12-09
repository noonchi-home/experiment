"""GPU 판정 AI 답이 OpenRouter 답과 같은지(준비 작업 15번). 간격 실험 조건 폴더 하나의 judges.jsonl에서
판단마다 서버가 보낸 글을 그대로 다시 만들어(live_speed.judge_loop와 같은 «(new)» 표시) OpenRouter의 같은 모델
(Qwen3.5-35B-A3B, DeepInfra FP8, 생각 끔, 온도 0, 답 한도 600)에 보내고 두 답을 비교한다.

    python compare_vllm.py <조건 폴더> <그 조건의 판단 글 파일(speed-prompts-10-p<사진 간격>.json)> [--limit 40]

결과: <조건 폴더>/compare-openrouter.jsonl(판단마다 두 답)와 화면 요약(글자까지 같음·고른 신호가 같음·베낀 줄까지 같음).
열쇠는 환경변수 OPENROUTER_API_KEY에서만 읽고 Authorization 머리글로만 보낸다. 실패하면 상태 번호만 찍는다.
"""
import argparse
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

from live_speed import marked, watched

URL = "https://openrouter.ai/api/v1/chat/completions"
MODEL = "qwen/qwen3.5-35b-a3b"
PROVIDER = {"only": ["deepinfra"], "quantizations": ["fp8"], "allow_fallbacks": False}


def replay(p, judges):
    """한 영상의 판단(차례대로)마다 (판단 줄, 서버가 보낸 사용자 글). 실패한 판단도 «본 줄»은 바꾼다(live_speed와 같음)."""
    text_at = {round(t, 3): x for t, x in p["obs"]}
    seen, out = set(), []
    for j in judges:
        text = "" if j["obs_t"] is None else text_at[round(j["obs_t"], 3)]   # 아직 처리한 사진이 없으면 빈 글(live_speed.text_at)
        out.append((j, p["head"] + "\n" + (marked(text, seen) or "(none)")))
        seen = watched(text)
    return out


def picks(raw):
    """답 JSON → (고른 신호 목록, (신호, 베낀 줄) 목록). JSON이 아니면 None."""
    try:
        d = json.loads(raw)
        ts = d.get("triggers") or []
        return sorted(t.get("trigger") for t in ts), sorted((t.get("trigger"), t.get("line")) for t in ts)
    except (TypeError, ValueError, AttributeError):
        return None


def ask(key, system, user, max_tokens=600):
    body = {"model": MODEL, "provider": PROVIDER, "reasoning": {"enabled": False}, "temperature": 0, "max_tokens": max_tokens,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": [{"type": "text", "text": user}]}]}
    req = urllib.request.Request(URL, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    for i in range(10):   # 429(요청 한도)는 최대 약 6분 기다리며 다시(12-09 시범에서 6번·62초로는 모자랐음)
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())["choices"][0]["message"]["content"]
        except urllib.error.HTTPError as e:
            if e.code != 429 or i == 9:
                raise RuntimeError(f"OpenRouter 상태 {e.code}") from None
            time.sleep(min(60, 2 * 2 ** i))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cond")
    ap.add_argument("prompts")
    ap.add_argument("--limit", type=int, default=40, help="영상마다 앞에서 이만큼(돈: 한 번 약 $0.0003)")
    a = ap.parse_args()
    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        raise SystemExit("OPENROUTER_API_KEY가 없다")
    cond = Path(a.cond)
    prompts = json.load(open(a.prompts, encoding="utf-8"))
    judges = [json.loads(x) for x in open(cond / "judges.jsonl", encoding="utf-8") if x.strip()]
    rows = []
    for v in dict.fromkeys(j["video"] for j in judges):
        p = prompts[v]
        for j, user in replay(p, [j for j in judges if j["video"] == v])[:a.limit]:
            if j["error"]:
                continue
            o = ask(key, p["system"], user)
            g, r = picks(j["raw"]), picks(o)
            rows.append({"video": v, "obs_t": j["obs_t"], "gpu": j["raw"], "openrouter": o, "same_text": j["raw"] == o,
                         "same_triggers": g is not None and r is not None and g[0] == r[0],
                         "same_lines": g is not None and r is not None and g[1] == r[1], "gpu_json": g is not None, "openrouter_json": r is not None})
    (cond / "compare-openrouter.jsonl").write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in rows), encoding="utf-8")
    n = len(rows)
    for k, name in (("same_text", "글자까지 같음"), ("same_triggers", "고른 신호 같음"), ("same_lines", "베낀 줄까지 같음"),
                    ("gpu_json", "GPU 답 JSON"), ("openrouter_json", "OpenRouter 답 JSON")):
        print(f"{name}: {sum(x[k] for x in rows)}/{n}")
    for x in [x for x in rows if not x["same_triggers"]][:5]:
        print(" 다름", x["video"], x["obs_t"], "| GPU", x["gpu"][:120], "| OpenRouter", x["openrouter"][:120])


if __name__ == "__main__":
    main()
