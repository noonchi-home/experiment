"""LG NetCast TV를 와이파이(ROAP)로 다룬다. 표준 라이브러리만 쓴다.

2012년형 이후는 /roap/api, 2011년형 이전은 /hdcp/api 경로를 쓴다(pylgnetcast와 같다).
페어링은 AuthKeyReq로 TV 화면에 번호를 띄우고, 그 번호로 AuthReq를 보내 session을 받는다.
TV가 꺼지면 와이파이도 꺼지므로 응답이 있으면 켜짐으로 본다. 켜기는 와이파이로 못 한다.
"""

from __future__ import annotations

import socket
import urllib.error
import urllib.request
from xml.etree import ElementTree

PORTS = (8080, 60128)
KEY_POWER = 1
XML = '<?xml version="1.0" encoding="utf-8"?>'


class NetCastError(Exception):
    pass


def reachable(host: str, ports=PORTS, timeout: float = 0.8) -> int | None:
    """TCP로 열린 포트를 찾는다(ping 권한 필요 없음). 열린 첫 포트, 없으면 None."""
    for p in ports:
        try:
            with socket.create_connection((host, p), timeout=timeout):
                return p
        except OSError:
            continue
    return None


class NetCast:
    """한 TV와의 연결. 페어링 번호(key)가 있으면 명령 전에 session을 받는다."""

    def __init__(self, host: str, port: int = 8080, protocol: str = "roap", key: str | None = None, timeout: float = 3.0):
        self.host, self.port, self.protocol, self.key, self.timeout = host, port, protocol, key, timeout
        self.session: str | None = None

    # ---- HTTP
    def _url(self, kind: str, proto: str | None = None) -> str:
        proto = proto or self.protocol
        if proto == "hdcp" and kind != "command":
            kind = "dtv_wifirc"
        return f"http://{self.host}:{self.port}/{proto}/api/{kind}"

    def _req(self, url: str, body: str | None = None, ua: str | None = None) -> tuple[int, str]:
        headers = {"Content-Type": "application/atom+xml"}
        if ua:
            headers["User-Agent"] = ua
        req = urllib.request.Request(url, data=body.encode() if body is not None else None, headers=headers,
                                     method="POST" if body is not None else "GET")
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                return r.status, r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode("utf-8", "replace")

    # ---- 알아보기
    def detect_protocol(self) -> str:
        """roap(2012~) 또는 hdcp(~2011). 둘 다 404면 roap로 둔다. 페어링 번호를 띄우지 않는 GET만 쓴다."""
        for proto in ("roap", "hdcp"):
            try:
                code, _ = self._req(self._url("data", proto) + "?target=volume_info")
            except OSError:
                continue
            if code != 404:
                self.protocol = proto
                return proto
        return self.protocol

    def device_info(self) -> dict | None:
        """모델명 등(UDAP rootservice.xml). 안 주는 TV도 있다."""
        try:
            code, text = self._req(f"http://{self.host}:{self.port}/udap/api/data?target=rootservice.xml", ua="UDAP/2.0")
            if code != 200:
                return None
            tree = ElementTree.fromstring(text.encode())
        except (OSError, ElementTree.ParseError):
            return None
        return {"model_name": tree.findtext("device/modelName"), "friendly_name": tree.findtext("device/friendlyName"),
                "uuid": tree.findtext("device/uuid")}

    # ---- 페어링
    def show_key(self) -> int:
        """TV 화면에 페어링 번호를 띄운다. HTTP 상태 코드를 돌려준다."""
        code, _ = self._req(self._url("auth"), XML + "<auth><type>AuthKeyReq</type></auth>")
        return code

    def pair(self, key: str | None = None) -> str:
        if key:
            self.key = key.strip()
        if not self.key:
            raise NetCastError("페어링 번호가 없어요")
        code, text = self._req(self._url("auth"), XML + f"<auth><type>AuthReq</type><value>{self.key}</value></auth>")
        if code != 200:
            raise NetCastError(f"페어링 실패 (HTTP {code}). 번호를 다시 확인하세요")
        try:
            session = ElementTree.fromstring(text.encode()).findtext("session")
        except ElementTree.ParseError:
            session = None
        if not session:
            raise NetCastError("TV가 session을 주지 않았어요")
        self.session = session
        return session

    # ---- 명령·조회
    def send_key(self, key_code: int) -> None:
        for attempt in range(2):                     # session이 만료됐으면 한 번 다시 페어링
            if not self.session:
                self.pair()
            body = XML + (f"<command><session>{self.session}</session><type>HandleKeyInput</type>"
                          f"<value>{key_code}</value></command>")
            code, _ = self._req(self._url("command"), body)
            if code == 200:
                return
            self.session = None
            if attempt:
                raise NetCastError(f"명령 실패 (HTTP {code})")

    def power_off(self) -> None:
        self.send_key(KEY_POWER)
