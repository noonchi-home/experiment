"""Draw the report figure from the grade table in runs/장면별_답변과_채점.md (per-scene answers and grading).

Run from this experiment folder:  python code/make_report_figures.py
Writes figures/report_grades.pdf (grades per method, 15 scenes).
The grade words in the table are Korean: 맞음 = correct, 일부 맞음 = partly correct, 틀림 = wrong.
"""
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
GRADES = [("맞음", "Correct", "#55A868"), ("일부 맞음", "Partly correct", "#DDB452"), ("틀림", "Wrong", "#C44E52")]
METHODS = ["Read the whole log", "Summarize as state changes", "Inverse planning"]


def grade_rows():
    text = (ROOT / "runs" / "장면별_답변과_채점.md").read_text(encoding="utf-8")
    section = text.split("## 장면 목록", 1)[1].split("\n## ", 1)[0]
    rows = [line for line in section.splitlines() if line.startswith("| [")]
    return [[cell.strip() for cell in row.strip("|").split("|")][1:4] for row in rows]


def main():
    rows = grade_rows()
    assert len(rows) == 15, len(rows)
    counts = {m: {g: 0 for g, _, _ in GRADES} for m in range(3)}
    for row in rows:
        for m, grade in enumerate(row):
            counts[m][grade] += 1
    fig, ax = plt.subplots(figsize=(6.2, 2.0))
    left = [0, 0, 0]
    for grade, label, color in GRADES:
        values = [counts[m][grade] for m in range(3)]
        ax.barh(range(3), values, left=left, color=color, label=label)
        for m, v in enumerate(values):
            if v:
                ax.text(left[m] + v / 2, m, str(v), ha="center", va="center", fontsize=8, color="white")
        left = [a + b for a, b in zip(left, values)]
    ax.set_yticks(range(3))
    ax.set_yticklabels(METHODS, fontsize=8)
    ax.invert_yaxis()
    ax.set_xlim(0, 15)
    ax.set_xlabel("Scenes (of 15)")
    ax.legend(fontsize=7, frameon=False, ncol=3, loc="lower center", bbox_to_anchor=(0.5, 1.0))
    fig.tight_layout()
    out = ROOT / "figures" / "report_grades.pdf"
    out.parent.mkdir(exist_ok=True)
    fig.savefig(out)
    print(out, {METHODS[m]: counts[m] for m in range(3)})


if __name__ == "__main__":
    main()
