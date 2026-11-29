"""受限的 HTTP 抓取：只允許公開的 http/https 位址。

衣櫃貼連結與靈感庫 preview 共用，避免 SSRF、無限制重新導向與過大回應。
"""

from __future__ import annotations

import ipaddress
import socket
from dataclasses import dataclass
from urllib.parse import urljoin, urlparse

import httpx

from ..config import (
    SAFE_FETCH_MAX_BYTES,
    SAFE_FETCH_MAX_REDIRECTS,
    SAFE_FETCH_TIMEOUT,
)

USER_AGENT = (
    "Mozilla/5.0 (compatible; OOTDBoxBot/1.0; "
    "+https://localhost) AppleWebKit/537.36"
)
REDIRECT_CODES = {301, 302, 303, 307, 308}


class SafeFetchError(Exception):
    pass


@dataclass
class FetchResult:
    url: str
    status: int
    content_type: str
    content: bytes

    @property
    def text(self) -> str:
        charset = "utf-8"
        if "charset=" in self.content_type.lower():
            charset = self.content_type.lower().split("charset=", 1)[1].split(
                ";"
            )[0].strip() or "utf-8"
        try:
            return self.content.decode(charset, errors="replace")
        except LookupError:
            return self.content.decode("utf-8", errors="replace")


def validate_public_url(url: str) -> None:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise SafeFetchError("只允許 http 或 https 連結")
    host = parsed.hostname
    if not host:
        raise SafeFetchError("連結沒有主機名稱")
    if host.lower() in {"localhost", "localhost.localdomain"}:
        raise SafeFetchError("不可抓取本機位址")
    try:
        infos = socket.getaddrinfo(
            host,
            parsed.port or (443 if parsed.scheme == "https" else 80),
            type=socket.SOCK_STREAM,
        )
    except socket.gaierror as exc:
        raise SafeFetchError("無法解析連結主機") from exc
    if not infos:
        raise SafeFetchError("無法解析連結主機")
    for info in infos:
        address = info[4][0]
        try:
            ip = ipaddress.ip_address(address)
        except ValueError as exc:
            raise SafeFetchError("連結主機位址不正確") from exc
        if not ip.is_global:
            raise SafeFetchError("不可抓取內網或本機位址")


def safe_fetch(
    url: str,
    *,
    max_bytes: int = SAFE_FETCH_MAX_BYTES,
    max_redirects: int = SAFE_FETCH_MAX_REDIRECTS,
    timeout: float = SAFE_FETCH_TIMEOUT,
    headers: dict[str, str] | None = None,
) -> FetchResult:
    current = url
    request_headers = {"User-Agent": USER_AGENT, "Accept": "*/*"}
    if headers:
        request_headers.update(headers)

    with httpx.Client(
        follow_redirects=False,
        timeout=timeout,
        verify=True,
    ) as client:
        for _ in range(max_redirects + 1):
            validate_public_url(current)
            try:
                with client.stream(
                    "GET", current, headers=request_headers
                ) as response:
                    if response.status_code in REDIRECT_CODES:
                        location = response.headers.get("location")
                        if not location:
                            raise SafeFetchError("重新導向缺少目標")
                        current = urljoin(current, location)
                        continue
                    response.raise_for_status()
                    declared = response.headers.get("content-length")
                    if declared and declared.isdigit() and int(declared) > max_bytes:
                        raise SafeFetchError("回應內容過大")
                    chunks: list[bytes] = []
                    total = 0
                    for chunk in response.iter_bytes():
                        total += len(chunk)
                        if total > max_bytes:
                            raise SafeFetchError("回應內容過大")
                        chunks.append(chunk)
                    return FetchResult(
                        url=str(response.url),
                        status=response.status_code,
                        content_type=response.headers.get("content-type", ""),
                        content=b"".join(chunks),
                    )
            except httpx.HTTPStatusError as exc:
                raise SafeFetchError(
                    f"連結回應錯誤（{exc.response.status_code}）"
                ) from exc
            except httpx.HTTPError as exc:
                raise SafeFetchError("無法讀取連結") from exc
    raise SafeFetchError("重新導向次數過多")
