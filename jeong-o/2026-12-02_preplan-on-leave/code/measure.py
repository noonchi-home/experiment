"""04 남은 컵 정리 촬영 두 번(미리 계획 전·후)의 원장에서 판단 → 계획 → 첫 단계 시간을 잰다.

python -X utf8 code/measure.py <전 noonchi.db> <후 noonchi.db>

원장(noonchi.db)은 촬영마다 recorded-attempts/<take>/runtime/video-execution/manual-sessions/<세션>/ 아래에 있다.
runs/<before|after>.jsonl(판단·계획·로봇 사건)과 runs/summary.json(잰 값)을 쓴다.
"""
import json, sqlite3, sys
from pathlib import Path

KINDS = ("pam_text", "decision", "planner", "plan", "robot", "execution")
INSPECT = "컵 내용물 미확인"
CLEAR = "원래 컵이 식탁에 남고 비었음을 확인"
IDLE = ("지켜봄", "살펴보는 중")


def events(db: str) -> list[dict]:
    c = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    t0 = c.execute("select min(at_ms) from events").fetchone()[0]
    out = []
    for at, kind, text, data in c.execute(
        f"select at_ms, kind, text, data from events where kind in ({','.join('?' * len(KINDS))}) order by at_ms, id", KINDS):
        e = {"t_ms": at - t0, "kind": kind, "text": text}
        if kind == "planner":
            d = json.loads(data)
            e["planner"] = {"ms": d.get("ms"), "usage": d.get("usage"), "steps": [s.get("act") for s in d.get("steps", [])]}
        out.append(e)
    return out


def measure(ev: list[dict]) -> dict:
    def after(t: int, pred) -> dict:
        return next(e for e in ev if e["t_ms"] >= t and pred(e))
    step = lambda e: e["kind"] == "robot" and e["text"] not in IDLE
    inspect = after(0, lambda e: e["kind"] == "pam_text" and e["text"] == INSPECT)["t_ms"]
    clear = after(0, lambda e: e["kind"] == "pam_text" and e["text"] == CLEAR)["t_ms"]
    planners = [e for e in ev if e["kind"] == "planner"]
    return {
        "inspect_decision_to_first_step_ms": after(inspect, step)["t_ms"] - inspect,
        "clear_decision_to_plan_ready_ms": after(clear, lambda e: e["kind"] == "plan" and e["text"] == "컵 치우기 계획됨")["t_ms"] - clear,
        "clear_decision_to_pick_ms": after(clear, lambda e: e["kind"] == "robot" and e["text"] == "컵 집기")["t_ms"] - clear,
        "planner_calls": len(planners),
        "planner_model_ms_total": sum(p["planner"]["ms"] for p in planners),
        "planner_calls_detail": [{"t_ms": p["t_ms"], "text": p["text"], **p["planner"]} for p in planners],
    }


if __name__ == "__main__":
    here = Path(__file__).resolve().parent.parent / "runs"
    summary = {}
    for label, db in zip(("before", "after"), sys.argv[1:3]):
        ev = events(db)
        (here / f"{label}.jsonl").write_text("".join(json.dumps(e, ensure_ascii=False) + "\n" for e in ev), encoding="utf-8")
        summary[label] = measure(ev)
    (here / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for label, m in summary.items():
        print(label, {k: v for k, v in m.items() if k != "planner_calls_detail"})
