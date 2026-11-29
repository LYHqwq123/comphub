"""HTTP transport for the public competition sources."""

import ssl
import time

import requests
from requests.adapters import HTTPAdapter


class SourceError(ValueError):
    """The source did not provide a verifiable list."""


class _LegacyTlsAdapter(HTTPAdapter):
    """Keep full certificate verification while allowing RFC 5746 legacy servers on OpenSSL 3.x."""

    def _create_ssl_context(self) -> ssl.SSLContext:
        ctx = ssl.create_default_context()
        ctx.options |= getattr(ssl, "OP_LEGACY_SERVER_CONNECT", 0x4)
        return ctx

    def init_poolmanager(self, *args, **kwargs):
        kwargs["ssl_context"] = self._create_ssl_context()
        return super().init_poolmanager(*args, **kwargs)

    def proxy_manager_for(self, *args, **kwargs):
        kwargs["ssl_context"] = self._create_ssl_context()
        return super().proxy_manager_for(*args, **kwargs)


_DEFAULT_GET = requests.get
_SESSION = requests.Session()
_SESSION.headers.update({
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 CompHub/1.0"
    ),
})
_SESSION.mount("https://", _LegacyTlsAdapter())


def fetch_bytes(url: str) -> bytes:
    getter = _SESSION.get if requests.get is _DEFAULT_GET else requests.get
    for attempt in range(3):
        try:
            with getter(url, timeout=15, allow_redirects=False) as response:
                if 300 <= response.status_code < 400:
                    raise SourceError("公开列表发生重定向")
                response.raise_for_status()
                return response.content
        except requests.HTTPError as exc:
            if exc.response.status_code < 500 or attempt == 2:
                raise SourceError(f"HTTP {exc.response.status_code}") from exc
        except requests.RequestException as exc:
            if attempt == 2:
                raise SourceError(f"网络请求失败（{type(exc).__name__}）") from exc
        time.sleep(2 ** attempt)
    raise AssertionError("unreachable")
