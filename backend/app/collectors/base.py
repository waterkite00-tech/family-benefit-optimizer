import time
import urllib.robotparser
from urllib.parse import urlparse

import httpx

from ..config import settings


class CollectorError(Exception):
    pass


class PoliteClient:
    """요청 간격 제한 + (웹 페이지 수집 시) robots.txt 준수. 접근 제한은 우회하지 않는다."""

    def __init__(self, respect_robots: bool = False):
        self.client = httpx.Client(timeout=settings.http_timeout_sec, headers={"User-Agent": settings.http_user_agent}, follow_redirects=True)
        self.respect_robots = respect_robots
        self._robots: dict[str, urllib.robotparser.RobotFileParser | None] = {}
        self._last = 0.0

    def _allowed(self, url: str) -> bool:
        if not self.respect_robots:
            return True
        u = urlparse(url)
        base = f"{u.scheme}://{u.netloc}"
        if base not in self._robots:
            rp = urllib.robotparser.RobotFileParser()
            try:
                r = self.client.get(base + "/robots.txt")
                if r.status_code >= 400:
                    rp = None  # robots.txt 없음 → 일반 허용
                else:
                    rp.parse(r.text.splitlines())
            except httpx.HTTPError:
                rp = None
            self._robots[base] = rp
        rp = self._robots[base]
        return True if rp is None else rp.can_fetch(settings.http_user_agent, url)

    def get(self, url: str, params: dict | None = None) -> httpx.Response:
        if not self._allowed(url):
            raise CollectorError(f"robots.txt 에 의해 수집 불가: {url}")
        wait = settings.request_interval_sec - (time.monotonic() - self._last)
        if wait > 0:
            time.sleep(wait)
        self._last = time.monotonic()
        r = self.client.get(url, params=params)
        if r.status_code in (401, 403):
            raise CollectorError(f"접근 거부({r.status_code}) — 인증키·권한 확인 필요: {url}")
        if r.status_code == 429:
            raise CollectorError("요청 한도 초과(429) — 다음 스케줄에 재시도")
        r.raise_for_status()
        return r

    def close(self) -> None:
        self.client.close()


def xml_items(text: str, item_tag: str) -> list[dict]:
    from bs4 import BeautifulSoup

    soup = BeautifulSoup(text, "xml")
    err = soup.find("returnAuthMsg") or soup.find("errMsg")
    if err and err.text and "NORMAL" not in err.text.upper():
        raise CollectorError(f"API 오류: {err.text}")
    out = []
    for it in soup.find_all(item_tag):
        d = {}
        for ch in it.find_all(recursive=False):
            if ch.name:
                d[ch.name] = ch.get_text(strip=True)
        out.append(d)
    return out
