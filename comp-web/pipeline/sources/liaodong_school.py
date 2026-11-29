from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date
import re
from urllib.parse import parse_qs, urljoin, urlsplit

from bs4 import BeautifulSoup, Tag

from pipeline.core.date_parser import FIELD, competition_year, field_text, infer_status, school_dates
from pipeline.sources.base import SourceError, fetch_bytes


HOME = "https://sc.liaodongu.edu.cn/comp/front/comp/list"
SOURCE = {"id": "liaodong_school", "name": "辽东学院校赛", "category": "school", "homeUrl": HOME}
PAGINATION = re.compile(r"\.pagination\s*\(\s*\{(.*?)\}\s*\)", re.S)
ROUTE = re.compile(
    r"""window\.location\.href\s*=\s*['"]([^'"]*\?page=)['"]\s*\+\s*api\.getCurrent\(\)\s*\+\s*['"]([^'"]*)['"]"""
)
NAV_LABELS = {"查看详情", "比赛详情", "赛事详情", "全部赛事", "双创竞赛", "立即报名", "了解更多"}


def school_url(base_url: str, href: str, path: str) -> str | None:
    if any(ch in href for ch in "\\\r\n\t"):
        return None
    try:
        url = urljoin(base_url, href)
        target = urlsplit(url)
        if (target.scheme == "https" and target.hostname == urlsplit(HOME).hostname
                and target.port in (None, 443) and target.username is None and target.password is None
                and target.path.rstrip("/") == path and not target.fragment):
            return url
    except ValueError:
        pass
    return None


@dataclass(frozen=True)
class Pagination:
    total: int
    page_size: int
    current: int
    prefix: str
    suffix: str

    @property
    def pages(self) -> int:
        return max(1, (self.total + self.page_size - 1) // self.page_size)

    def url_for(self, page: int) -> str:
        if not 1 <= page <= self.pages:
            raise ValueError("页码超出范围")
        target = school_url(HOME, f"{self.prefix}{page}{self.suffix}", urlsplit(HOME).path)
        if not target or parse_qs(urlsplit(target).query).get("page") != [str(page)]:
            raise SourceError("校赛翻页地址异常")
        return target


def parse_pagination(doc: BeautifulSoup) -> Pagination | None:
    scripts = "\n".join(script.get_text() for script in doc.select("script:not([src])"))
    block = PAGINATION.search(scripts)
    if not block:
        return None
    numbers = []
    for key in ("totalData", "showData", "current"):
        value = re.search(rf"\b{key}\s*:\s*(\d+)(?=\s*[,}}])", block[1])
        if not value:
            return None
        numbers.append(int(value[1]))
    route = ROUTE.search(block[1])
    if not route or min(numbers[1:]) <= 0:
        return None
    pagination = Pagination(*numbers, *route.groups())
    pagination.url_for(1)  # Reject a cross-origin template before following any link.
    return pagination


def item_scope(anchor: Tag) -> Tag:
    current = anchor
    for _ in range(3):
        if current.name in ("li", "article") or any(
            re.search("item|card", name, re.I) for name in current.get("class", [])
        ):
            break
        parent = current.parent
        if not isinstance(parent, Tag) or parent.name in ("html", "body", "[document]"):
            break
        if len(parent.select("a[href]", limit=5)) > 4:
            break
        current = parent
    return current


def parse_page(html: str | bytes, today: date) -> tuple[list[dict], Pagination | None]:
    doc = BeautifulSoup(html, "html.parser")
    rows = {}
    for anchor in doc.select("a[href]"):
        url = school_url(HOME, anchor["href"], "/comp/front/comp/info")
        if not url:
            continue
        ids = parse_qs(urlsplit(url).query).get("id", [])
        if len(ids) != 1 or not ids[0].strip():
            continue
        heading = anchor.select_one('h1,h2,h3,h4,[class*="title"],[class*="name"]')
        raw_title = anchor.get("title") or (heading or anchor).get_text(" ", strip=True)
        title = " ".join(FIELD.split(raw_title, maxsplit=1)[0].split())
        if not 4 <= len(title) <= 300 or title in NAV_LABELS:
            continue
        card = item_scope(anchor)
        text = card.get_text(" ", strip=True)
        org = card.select_one(".org span")
        organizer = org.get_text(" ", strip=True) if org else field_text(text, r"(?:主办方|主办单位)")
        dates = school_dates(text)
        key = f"school:{ids[0]}"
        rows[key] = {
            "id": key, "title": title, "url": url,
            "sourceId": SOURCE["id"], "sourceName": SOURCE["name"], "sourceCategory": SOURCE["category"],
            "organizer": organizer or None, "year": competition_year(title, dates),
            "status": infer_status(today, dates["startDate"], dates["endDate"], text), **dates,
        }
    return list(rows.values()), parse_pagination(doc)


def fetch(today: date) -> tuple[list[dict], str, str]:
    rows, first = parse_page(fetch_bytes(HOME), today)
    if first is None:
        if rows:
            return rows, "partial", f"已读取首页 {len(rows)} 项校赛，分页信息缺失"
        raise SourceError("未识别到公开校赛列表或分页")
    if first.pages > 100 or first.current != 1 or len(rows) != min(first.page_size, first.total):
        raise SourceError("校赛首页条目数或分页信息异常")

    def fetch_page(number: int) -> list[dict]:
        batch, page = parse_page(fetch_bytes(first.url_for(number)), today)
        if not page or (page.current, page.total, page.page_size) != (number, first.total, first.page_size):
            raise SourceError(f"校赛第 {number} 页分页信息不一致")
        expected = min(first.page_size, first.total - (number - 1) * first.page_size)
        if len(batch) != expected:
            raise SourceError(f"校赛第 {number} 页条目数不完整")
        return batch

    # Chunk scheduling also stops further requests after an incomplete page.
    with ThreadPoolExecutor(max_workers=4) as pool:
        for begin in range(2, first.pages + 1, 4):
            for page_rows in pool.map(fetch_page, range(begin, min(begin + 4, first.pages + 1))):
                rows.extend(page_rows)
    if len({row["id"] for row in rows}) != first.total:
        raise SourceError("校赛列表存在重复记录，未取得声明的总数")
    return rows, "ok", f"已同步全部 {len(rows)} 项公开校赛（{first.pages} 页）"
