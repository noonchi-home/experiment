#!/usr/bin/env python3
# 사용: [BASE=http://...:8000] [KEY_NAME=SJH] apitest.py q9|q27 [이미지경로]  — 키는 api_keys.txt에서 읽고 출력하지 않는다.
import base64, json, os, sys, time, urllib.request

model = sys.argv[1]
img = sys.argv[2] if len(sys.argv) > 2 else None
who = os.environ.get("KEY_NAME", "SJH")
key = [l.split()[1] for l in open("/srv/noonchi/secrets/api_keys.txt") if l.split()[:1] == [who]][0]
URL = os.environ.get("BASE", "http://127.0.0.1:8000") + "/v1/chat/completions"


def call(content, label):
    body = {"model": model, "messages": [{"role": "user", "content": content}],
            "max_tokens": 300, "chat_template_kwargs": {"enable_thinking": False}}
    req = urllib.request.Request(URL, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            j = json.load(r)
    except urllib.error.HTTPError as e:
        print(f"[{label}] HTTP {e.code}: {e.read().decode()[:300]}"); return
    dt = time.time() - t0
    c = j["choices"][0]
    u = j.get("usage", {})
    print(f"[{label}] model={j.get('model')} {dt:.2f}s finish={c.get('finish_reason')} in={u.get('prompt_tokens')} out={u.get('completion_tokens')}")
    print("  " + (c["message"].get("content") or "").strip().replace("\n", " ")[:400])


# 키 없이 부르면 막히는지
try:
    urllib.request.urlopen(urllib.request.Request(URL, data=b"{}", headers={"Content-Type": "application/json"}), timeout=10)
    print("[no-key] 통과됨(문제!)")
except urllib.error.HTTPError as e:
    print(f"[no-key] HTTP {e.code} (막힘, 정상)")

call("한 문장으로 자기소개해.", "text")
if img:
    b64 = base64.b64encode(open(img, "rb").read()).decode()
    call([{"type": "text", "text": "Describe what the person is doing in this photo in one or two sentences."},
          {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64}"}}], "image")
