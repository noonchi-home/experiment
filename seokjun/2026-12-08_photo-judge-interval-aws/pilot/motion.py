"""잡은 물건의 움직임: 올라감·내려감(final-design 3.3), 옮김(3.4). 높이·평면 자리는 잡은 손의 집 안 자리.

올라감·내려감: 사진마다 «지금 높이 − HEIGHT_WIN초 전 높이»가 HEIGHT_THR를 넘으면 그 창 안에서 움직임이 있다.
겹치는 창을 합친 구간에서 실제로 높이가 바뀐 사진까지로 자른다(올라감: 가장 낮은 사진 → 가장 높은 사진).
창이 이어짐 확인을 대신하므로 5장 규칙(원칙 7)을 쓰지 않는다.
"""
from keywords_rules import HEIGHT_THR, HEIGHT_WIN


def height_lines(series, thr=HEIGHT_THR, win=HEIGHT_WIN):
    """series: 물건 이름 → [(시각, 높이 m)] (높이를 모르는 사진은 빠짐). 결과: [(시작, 끝, 줄)] 시각 차례."""
    out = []
    for name, pts in series.items():
        h = {round(t, 1): z for t, z in pts}
        for sign, rel in ((1, "moving_up"), (-1, "moving_down")):
            spans = []
            for t in sorted(h):
                t0 = round(t - win, 1)
                if t0 in h and sign * (h[t] - h[t0]) > thr:
                    if spans and t0 <= spans[-1][1] + 1e-6:
                        spans[-1][1] = t
                    else:
                        spans.append([t0, t])
            for a, b in spans:
                ts = [t for t in sorted(h) if a - 1e-6 <= t <= b + 1e-6]
                top = max(ts, key=lambda t: (sign * h[t], -t))              # 가장 많이 간 첫 사진
                before = [t for t in ts if t <= top]
                low = min(before, key=lambda t: (sign * h[t], -t))          # 그 전 가장 덜 간 마지막 사진
                if low < top:
                    out.append((low, top, f"{{{name}}}{{{rel}}}"))
    return sorted(out)
