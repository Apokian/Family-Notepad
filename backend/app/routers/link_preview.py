import ipaddress
import re
import socket
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup
from fastapi import APIRouter, Query

from ..schemas import LinkPreviewOut

router = APIRouter(tags=["link-preview"])

MAX_BYTES = 2 * 1024 * 1024
TIMEOUT = 5.0
USER_AGENT = "Mozilla/5.0 (compatible; NotepadCanvasBot/1.0)"


def _is_safe_host(hostname: str) -> bool:
    try:
        infos = socket.getaddrinfo(hostname, None)
    except socket.gaierror:
        return False
    if not infos:
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved or ip.is_unspecified:
            return False
    return True


async def _safe_fetch(url: str, max_redirects: int = 5) -> str | None:
    async with httpx.AsyncClient(follow_redirects=False, timeout=TIMEOUT) as client:
        for _ in range(max_redirects):
            parsed = urlparse(url)
            if parsed.scheme not in ("http", "https") or not parsed.hostname:
                return None
            if not _is_safe_host(parsed.hostname):
                return None
            try:
                async with client.stream("GET", url, headers={"User-Agent": USER_AGENT}) as resp:
                    if resp.status_code in (301, 302, 303, 307, 308) and "location" in resp.headers:
                        url = urljoin(url, resp.headers["location"])
                        continue
                    if resp.status_code >= 400:
                        return None
                    content_type = resp.headers.get("content-type", "")
                    if "text/html" not in content_type:
                        return None
                    body = b""
                    async for chunk in resp.aiter_bytes():
                        body += chunk
                        if len(body) >= MAX_BYTES:
                            break
                    return body.decode(resp.encoding or "utf-8", errors="ignore")
            except httpx.HTTPError:
                return None
    return None


@router.get("/link-preview", response_model=LinkPreviewOut)
async def link_preview(url: str = Query(...)):
    if not re.match(r"^https?://", url, re.I):
        url = "https://" + url
    parsed = urlparse(url)
    domain = (parsed.hostname or url).removeprefix("www.")
    fallback = LinkPreviewOut(url=url, domain=domain, title=domain)

    html = await _safe_fetch(url)
    if not html:
        return fallback

    soup = BeautifulSoup(html, "html.parser")

    def meta(prop: str) -> str | None:
        tag = soup.find("meta", property=prop) or soup.find("meta", attrs={"name": prop})
        content = tag.get("content") if tag else None
        return content.strip() if content else None

    title = meta("og:title") or (soup.title.string.strip() if soup.title and soup.title.string else None) or domain
    description = meta("og:description") or meta("description")
    image = meta("og:image")
    if image:
        image = urljoin(url, image)

    return LinkPreviewOut(url=url, domain=domain, title=title, description=description, image=image)
