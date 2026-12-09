"""표 2·3의 LaTeX 줄을 tables/table2-cells.csv에서 만든다(보고서 report.tex에 붙여 넣은 것). 쓰는 법: python -I make_tex_tables.py <table2-cells.csv>"""
import csv
import sys

B = chr(92)
r = list(csv.DictReader(open(sys.argv[1], encoding="utf-8-sig")))
K = list(r[0].keys())
g = lambda x, s: x[[k for k in K if k.startswith(s)][0]]
by = {(int(x["간격 설정(ms)"]), int(x["장수"])): x for x in r}
ivs, ns = [2000, 1500, 1000, 500], [3, 5, 8, 12, 20]
act = {iv: float(by[(iv, 3)]["실제 간격 중간값(초)"]) for iv in ivs}
print("% 표 2")
for iv in ivs:
    cs = []
    for n in ns:
        x = by[(iv, n)]
        s = f"{float(g(x, '사건 잡음(')):.1f} / {float(x['오경보']):.1f}"
        if int(x["판 수"]) >= 3:
            s += "$^{*}$"
        if x["참고: 모으는 시간이 사진 AI 답 중간값보다 짧음"]:
            s += "$^{" + B + "dagger}$"
        cs.append(s)
    print(f"{act[iv]:.2f}{B},s & " + " & ".join(cs) + " " + B + B)
print("% 표 3")
for (iv, n), x in sorted(by.items(), key=lambda kv: (-kv[0][0], kv[0][1])):
    if int(x["판 수"]) < 3:
        continue
    rg = lambda k: x[k].replace("~", "--")
    print(f"{act[iv]:.2f}{B},s & {n} & {float(g(x, '사건 잡음(')):.1f} ({rg('사건 잡음 판별 범위')}) & {float(g(x, '마시기만')):.1f} & {float(x['오경보']):.1f} ({rg('오경보 판별 범위')}) & "
          f"{float(g(x, '맞은')):.1f} & {float(g(x, '글 줄')):.1f} & {float(x['판단 시간 중간값(초)']):.2f} / {float(x['판단 시간 95%(초)']):.2f} & {float(x['늦음 중간값(초)']):.1f} " + B + B)
