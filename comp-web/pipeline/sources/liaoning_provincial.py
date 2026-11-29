from datetime import date
import json
from urllib.parse import urlencode

from pipeline.core.date_parser import YEAR, competition_year, infer_status, iso_date
from pipeline.sources.base import SourceError, fetch_bytes


HOME = "https://cxcy.upln.cn/match"
ENDPOINT = "https://cxcy.upln.cn/provincial/match/competition/queryOngoing"
SOURCE = {"id": "liaoning_provincial", "name": "辽宁省大创竞赛平台", "category": "provincial", "homeUrl": HOME}


def query_years(today: date) -> list[int]:
    if today.month <= 2:
        return [today.year - 1, today.year]
    if today.month >= 11:
        return [today.year, today.year + 1]
    return [today.year]


def optional_text(value: object) -> str | None:
    if isinstance(value, str):
        value = value.strip()
        if value and value != "null":
            return value
    return None


def parse_page(
    body: str | bytes, today: date, page_no: int | None = None, query_year: int | None = None
) -> tuple[list[dict], int]:
    root = json.loads(body)
    if not isinstance(root, dict) or root.get("success") is not True:
        raise SourceError("省赛接口返回失败")
    if str(root.get("code", "")).startswith(("4", "5")):
        raise SourceError("省赛接口返回错误码")
    result = root.get("result")
    if not isinstance(result, dict) or not isinstance(result.get("records"), list):
        raise SourceError("省赛接口缺少 records")
    records, total = result["records"], result.get("total")
    if type(total) is not int or total < len(records):
        raise SourceError("省赛接口分页总数异常")
    if page_no is not None and "current" in result and str(result["current"]) != str(page_no):
        raise SourceError("省赛接口返回了错误页码")
    rows = []
    for record in records:
        if not isinstance(record, dict):
            raise SourceError("省赛接口记录格式异常")
        raw_id = record.get("id")
        key = str(raw_id) if type(raw_id) is int else optional_text(raw_id)
        title = optional_text(record.get("name"))
        if not key or not title:
            raise SourceError("省赛记录缺少 id 或赛事名称")
        year_value = str(record.get("year", ""))
        year = int(year_value) if YEAR.fullmatch(year_value) else None
        if year and not YEAR.search(title):
            title = f"{year}年{title}"
        start, end = (optional_text(record.get(k)) for k in ("startTime", "endTime"))
        schedule = " 至 ".join(t for t in (start, end) if t)
        dates = {"startDate": iso_date(start), "endDate": iso_date(end)}
        rows.append({
            "id": f"provincial:{key}", "title": title, "url": f"{HOME}/details?{urlencode({'comId': key})}",
            "sourceId": SOURCE["id"], "sourceName": SOURCE["name"], "sourceCategory": SOURCE["category"],
            "organizer": optional_text(record.get("organizer")),
            "year": year or competition_year(title, dates) or query_year,
            "status": infer_status(today, dates["startDate"], dates["endDate"]),
            "registrationDeadline": None, "registrationDeadlineRaw": None,
            "scheduleText": f"比赛时间：{schedule}" if schedule else None, **dates,
        })
    return rows, total


def fetch_year(year: int, today: date) -> list[dict]:
    rows = {}
    expected_total = None
    for page_no in range(1, 101):
        params = {"year": year, "code": 3, "pageNo": page_no, "pageSize": 50, "column": "createTime", "order": "desc"}
        batch, total = parse_page(fetch_bytes(f"{ENDPOINT}?{urlencode(params)}"), today, page_no, year)
        if total > 5000 or (expected_total is not None and total != expected_total):
            raise SourceError(f"{year} 年省赛分页总数异常")
        expected_total = total
        previous_size = len(rows)
        for row in batch:
            rows[row["id"]] = row
        if len(rows) == total:
            return list(rows.values())
        if len(rows) <= previous_size or len(rows) > total:
            raise SourceError(f"{year} 年省赛分页未前进或记录数超过声明总数")
    raise SourceError(f"{year} 年省赛超过 100 页，列表不完整")


def fetch(today: date) -> tuple[list[dict], str, str]:
    rows = {}
    years = query_years(today)
    for year in years:
        for row in fetch_year(year, today):
            # If a record occurs in both result sets, prefer this year's entry.
            if row["id"] not in rows or year == today.year:
                rows[row["id"]] = row
    return list(rows.values()), "ok", f"已同步 {'–'.join(map(str, years))} 年公开省赛 {len(rows)} 项"
