"""Draw the report figure from the keyword logs in notes/e2e-2026-12-03/run5-vote-2s/ and run6-vote-1s/.

Run from this experiment folder:  python code/make_report_figures.py
Writes figures/report_drinking.pdf: true drinking spans (from the answer timeline,
notes/keyword-video-2026-12-01/answer-timeline.md) and the video time at which each
{person}{drinking_from}{...} line started, for the 2-second and 1-second runs after the fixes.

Video time of a line = its clock time minus the offset (t - sec) of the same log, where t is the
clock time of a record and sec its video time (both in *.keywords.world.jsonl).
"""
import json
import re
from datetime import datetime
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
E2E = ROOT / "notes" / "e2e-2026-12-03"
VIDEOS = [("kw-water", "Water"), ("kw-water2", "Water 2"), ("kw-sink", "Sink"), ("kw-reenter", "Leave and re-enter"), ("kw-tv", "TV")]
# True drinking spans in video seconds, copied from the answer timeline (scoring window: 2 s before to 4 s after).
TRUTH = {"kw-water": [(14, 16)], "kw-water2": [(23, 27)], "kw-sink": [(31, 34)], "kw-reenter": [(22, 25), (68, 71)], "kw-tv": []}
RUNS = [("run5-vote-2s", "2 s", "#4C72B0", 0.15), ("run6-vote-1s", "1 s", "#DD8452", -0.15)]
LINE = re.compile(r"^(\d\d):(\d\d):(\d\d) start \{person\}\{drinking_from\}")


def drinking_starts(run, video):
    world = E2E / run / f"{video}.keywords.world.jsonl"
    first = json.loads(world.read_text(encoding="utf-8").splitlines()[0])
    t = datetime.fromisoformat(first["t"])
    offset = t.hour * 3600 + t.minute * 60 + t.second + t.microsecond / 1e6 - first["sec"]
    starts = set()
    for raw in (E2E / run / f"{video}.keywords.jsonl").read_text(encoding="utf-8").splitlines():
        if not raw.strip():
            continue
        for line in json.loads(raw)["text"].splitlines():
            m = LINE.match(line)
            if m:
                h, mi, s = map(int, m.groups())
                starts.add(h * 3600 + mi * 60 + s - offset)
    return sorted(starts)


def main():
    fig, ax = plt.subplots(figsize=(7.0, 2.6))
    for y, (video, label) in enumerate(VIDEOS):
        for a, b in TRUTH[video]:
            ax.barh(y, b - a, left=a, height=0.6, color="#DDDDDD", edgecolor="#999999")
        for run, name, color, dy in RUNS:
            xs = drinking_starts(run, video)
            print(video, run, [round(x, 1) for x in xs])
            ax.scatter(xs, [y + dy] * len(xs), color=color, s=22, zorder=3, label=name if y == 0 else None)
    ax.barh([], [], color="#DDDDDD", edgecolor="#999999", label="True drinking")
    ax.set_yticks(range(len(VIDEOS)))
    ax.set_yticklabels([v[1] for v in VIDEOS], fontsize=8)
    ax.invert_yaxis()
    ax.set_xlabel("Video time (s); dots = a drinking line starts")
    ax.grid(axis="x", color="#eeeeee")
    ax.legend(fontsize=7, frameon=False, loc="upper right")
    fig.tight_layout()
    out = ROOT / "figures" / "report_drinking.pdf"
    out.parent.mkdir(exist_ok=True)
    fig.savefig(out)
    print(out)


if __name__ == "__main__":
    main()
