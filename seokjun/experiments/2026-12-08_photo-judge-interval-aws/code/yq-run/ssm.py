# 서버(noonchi-gpu)에 셸 글을 SSM으로 보내고 끝날 때까지 기다려 출력을 보여 준다. 열쇠는 다루지 않는다(aws 프로필 team).
#   python -I ssm.py <script.sh> [기다릴 초=600] [글에 넘길 낱말...]
# runs/aws-2026-12-04/work/ssm.py와 같고, 낱말 넘기기와 임시 파일 자리만 바꿈(12-08 간격 실험).
# 서버 출력은 ASCII로 바꿔(한글은 \uXXXX) 받고 여기서 되돌린다. 이 컴퓨터의 aws 명령이 cp949로 못 찍기 때문이다.
import json, os, re, shlex, subprocess, sys, tempfile, time
INST = "i-04d9b669b52a354f3"
BASE = ["aws", "--profile", "team", "--region", "ap-northeast-2"]
ENV = {**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
TO_ASCII = r"""python3 -c 'import sys; d=open("/tmp/ssm-job.out","rb").read().decode("utf-8","replace"); sys.stdout.write(d[-20000:].encode("ascii","backslashreplace").decode())'"""

def aws(*args):
    r = subprocess.run(BASE + list(args), capture_output=True, env=ENV)
    return r.returncode, r.stdout.decode("utf-8", "replace"), r.stderr.decode("utf-8", "replace")

script, wait = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 600
words = " ".join(shlex.quote(w) for w in sys.argv[3:])
body = open(script, encoding="utf-8").read().splitlines()
lines = ["cat > /tmp/ssm-job.sh <<'EOSSM'", *body, "EOSSM", f"bash /tmp/ssm-job.sh {words} > /tmp/ssm-job.out 2>&1; rc=$?", TO_ASCII, "exit $rc"]
fd, params = tempfile.mkstemp(suffix=".json")
with os.fdopen(fd, "w", encoding="ascii") as f:
    json.dump({"commands": lines, "executionTimeout": [str(max(wait, 60))]}, f, ensure_ascii=True)
try:
    code, out, err = aws("ssm", "send-command", "--instance-ids", INST, "--document-name", "AWS-RunShellScript",
                         "--parameters", "file://" + params, "--query", "Command.CommandId", "--output", "text")
finally:
    os.remove(params)
cid = out.strip()
if code or len(cid) != 36:
    sys.exit("보내기 실패: " + err[:400])
end = time.time() + wait + 60
while True:
    time.sleep(5)
    code, out, err = aws("ssm", "get-command-invocation", "--command-id", cid, "--instance-id", INST, "--output", "json")
    if code:
        if "InvocationDoesNotExist" in err and time.time() < end:
            continue
        sys.exit("상태 읽기 실패: " + err[:400])
    d = json.loads(out)
    if d["Status"] not in ("Pending", "InProgress", "Delayed") or time.time() > end:
        break
raw = re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), d.get("StandardOutputContent", ""))
sys.stdout.buffer.write(f"[{d['Status']} · 종료 코드 {d.get('ResponseCode')}]\n{raw}\n".encode("utf-8"))
if d.get("StandardErrorContent"):
    sys.stdout.buffer.write(("[stderr]\n" + d["StandardErrorContent"][-3000:] + "\n").encode("utf-8"))
sys.exit(0 if d.get("ResponseCode") == 0 else 1)
