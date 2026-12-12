"""간격 실험 조건 하나의 사진 결과로 거르기만 바꿔 판단 시험지를 다시 만든다(12-09, GPU 판정 AI로 다시 묻기용).
    python filter_sheet.py <조건 폴더> <새 폴더> <인정 초> <바라봄 끝 초> <몸 줄 끝 초>
인정 초는 줄 시작·새 물건·다시 시작에 같이 쓴다(실제로 쓸 설정과 같은 짜임). 새 폴더에 처리 기록을 복사하고 acc/에 시험지·키워드를 쓴다.
"""
import shutil
import sys
from pathlib import Path

import keywords_rules as k

src, out = Path(sys.argv[1]), Path(sys.argv[2])
k.START_S = k.RESTART_S = k.NEW_S = float(sys.argv[3])
k.END_S, k.BODY_END_S = float(sys.argv[4]), float(sys.argv[5])
import accuracy  # noqa: E402  위 값을 keywords·objects가 가져가도록 이 뒤에 부른다
import keywords  # noqa: E402
import objects  # noqa: E402

assert keywords.START_S == keywords.RESTART_S == objects.NEW_S == k.START_S
shutil.rmtree(out, ignore_errors=True)
out.mkdir(parents=True)
for f in ("info.json", "judges.jsonl", "photos.jsonl", "gpu.csv"):
    shutil.copy(src / f, out / f)
shutil.copytree(src / "raw", out / "raw")
step = __import__("json").loads((src / "info.json").read_text(encoding="utf-8"))["photo_every"]
print(out.name, "인정", k.photos(k.START_S, step), "장, 바라봄 끝", k.photos(k.END_S, step), "장, 몸 줄 끝", k.photos(k.BODY_END_S, step), "장",
      accuracy.sheets(out)[1])
