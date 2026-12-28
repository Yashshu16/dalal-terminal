from __future__ import annotations

import html
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from typing import Any

import httpx

from app.config import settings
from app.db.cache import SQLiteTTLCache

IST = timezone(timedelta(hours=5, minutes=30))

RSS_FEEDS: list[tuple[str, str]] = [
    ("Economic Times", "https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms"),
    ("LiveMint", "https://www.livemint.com/rss/markets"),
    ("Moneycontrol", "https://www.moneycontrol.com/rss/buzzingstocks.xml"),
]

_TAG_RE = re.compile(r"<[^>]+>")


def _clean_text(raw: str | None) -> str:
    if not raw:
        return ""
    text = html.unescape(html.unescape(raw))
    if any(marker in text for marker in ("â\x80", "Ã")):
        try:
            text = text.encode("latin-1").decode("utf-8")
        except Exception:
            pass
    stripped = _TAG_RE.sub("", text)
    return re.sub(r"\s+", " ", stripped).strip()


def _fallback_news() -> list[dict[str, Any]]:
    now = datetime.now(IST)
    headlines = [
        ("Economic Times", "NIFTY 50 holds firm above key moving averages led by private banks and heavyweight energy", "MARKETS"),
        ("LiveMint", "FII outflows moderate while domestic institutional SIP flows stay resilient in large caps", "FLOWS"),
        ("Moneycontrol", "Reliance Industries, HDFC Bank and ICICI Bank drive benchmark index breadth in steady session", "EQUITIES"),
        ("Economic Times", "India VIX cools off ahead of weekly index expiry as put writers defend ATM support zones", "F&O"),
        ("LiveMint", "IT index sees selective consolidation ahead of US macro prints and client deal commentary", "IT SECTOR"),
        ("Moneycontrol", "Auto and infra stocks outperform on domestic capex momentum and festive demand trends", "SECTORS"),
        ("Economic Times", "RBI liquidity operations keep overnight money market rates anchored near the policy corridor", "MACRO"),
        ("LiveMint", "Pharma exporters gain traction on USFDA approvals and steady specialty margin outlook", "PHARMA"),
        ("Moneycontrol", "AMFI data shows sustained equity mutual fund inflows led by flexi-cap and index schemes", "MUTUAL FUNDS"),
        ("Economic Times", "PSU power and defence counters attract strong delivery volumes from institutional desks", "PSU"),
    ]
    return [
        {
            "source": src,
            "title": title,
            "summary": "Offline snapshot headline — connect online in AUTO/LIVE mode to stream real-time RSS feeds.",
            "link": "",
            "published": (now - timedelta(minutes=25 * i)).strftime("%d %b %Y %H:%M IST"),
            "tag": tag,
        }
        for i, (src, title, tag) in enumerate(headlines)
    ]


class NewsService:
    def __init__(self, cache: SQLiteTTLCache) -> None:
        self.cache = cache

    def get_news(self, source_filter: str = "", limit: int = 30) -> dict[str, Any]:
        cache_key = "news:all"
        cached = self.cache.get(cache_key)
        if cached is not None:
            items = cached[0]["items"]
            src_mode = cached[0]["data_source"]
        else:
            items = []
            if settings.data_mode.lower() != "demo":
                headers = {"User-Agent": "Mozilla/5.0 DalalTerminal/1.0"}
                with httpx.Client(headers=headers, timeout=4.0, follow_redirects=True) as client:
                    for feed_name, url in RSS_FEEDS:
                        try:
                            resp = client.get(url)
                            if resp.status_code != 200 or not resp.content:
                                continue
                            root = ET.fromstring(resp.content)
                            for entry in root.findall(".//item")[:12]:
                                title = _clean_text(entry.findtext("title"))
                                link = _clean_text(entry.findtext("link"))
                                pub = _clean_text(entry.findtext("pubDate"))
                                desc = _clean_text(entry.findtext("description"))[:220]
                                if title:
                                    tag = "MARKETS"
                                    tl = title.lower()
                                    if any(k in tl for k in ("nifty", "sensex", "index")):
                                        tag = "INDICES"
                                    elif any(k in tl for k in ("fii", "dii", "flow")):
                                        tag = "FLOWS"
                                    elif any(k in tl for k in ("rbi", "inflation", "gdp", "rupee")):
                                        tag = "MACRO"
                                    elif any(k in tl for k in ("option", "f&o", "expiry", "vix")):
                                        tag = "F&O"
                                    elif any(k in tl for k in ("fund", "amfi", "sip", "nav")):
                                        tag = "MF"
                                    items.append(
                                        {
                                            "source": feed_name,
                                            "title": title,
                                            "summary": desc,
                                            "link": link if link.startswith(("http://", "https://")) else "",
                                            "published": pub,
                                            "tag": tag,
                                        }
                                    )
                        except Exception:
                            continue

            if items:
                seen_titles: set[str] = set()
                cutoff = datetime.now(IST) - timedelta(days=45)
                cleaned_items: list[dict[str, Any]] = []
                for entry in items:
                    key = entry["title"].lower()
                    if key in seen_titles:
                        continue
                    pub_raw = entry.get("published", "")
                    if pub_raw:
                        try:
                            pub_dt = parsedate_to_datetime(pub_raw)
                            if pub_dt.tzinfo is None:
                                pub_dt = pub_dt.replace(tzinfo=timezone.utc)
                            if pub_dt < cutoff:
                                continue
                        except Exception:
                            pass
                    seen_titles.add(key)
                    cleaned_items.append(entry)
                if cleaned_items:
                    items = cleaned_items
                    src_mode = "live"
                else:
                    items = _fallback_news()
                    src_mode = "snapshot"
            else:
                items = _fallback_news()
                src_mode = "snapshot"

            self.cache.set(cache_key, {"items": items, "data_source": src_mode}, settings.cache_ttl_news, source=src_mode)

        filtered = items
        if source_filter and source_filter.lower() != "all":
            sf = source_filter.lower()
            filtered = [i for i in items if sf in i["source"].lower() or sf == i["tag"].lower()]

        return {
            "count": len(filtered[:limit]),
            "sources": ["All"] + [name for name, _ in RSS_FEEDS],
            "items": filtered[:limit],
            "data_source": src_mode,
        }
