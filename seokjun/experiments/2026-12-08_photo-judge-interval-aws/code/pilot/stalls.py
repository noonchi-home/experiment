"""판정 AI 멈춤 세기(12-09 결정): 판단 하나가 답 길이로 볼 때보다 5초 넘게 더 걸리면 멈춤.
답 길이로 볼 때 = 0.5초 + 답 토큰당 12ms (시범 두 번 판단 297번: 0.28~0.45초 + 10.3~12.4ms). 실패한 판단은 세지 않는다(실패는 따로 뺌).
멈춘 조건은 서버 실행 끝에 한 번 더 돌린다(run.sh, 이름 redo-<조건>).

    python stalls.py <judges.jsonl>      → 멈춤 수 (파일이 없으면 0)
"""
import json
import sys
from pathlib import Path

BASE_MS, PER_TOKEN_MS, EXTRA_MS = 500, 12, 5000


def stalls(judges):
    return [j for j in judges if not j["error"] and j["ms"] > BASE_MS + PER_TOKEN_MS * (j.get("completion_tokens") or 0) + EXTRA_MS]


def main():
    p = Path(sys.argv[1])
    print(len(stalls([json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l])) if p.exists() else 0)


if __name__ == "__main__":
    main()
