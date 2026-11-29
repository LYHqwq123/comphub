"""Validate a published §2 snapshot without touching either upstream site."""

import argparse
from collections import Counter, defaultdict
from datetime import datetime
import json
from pathlib import Path
from zoneinfo import ZoneInfo

from pipeline.core import models
from pipeline.core.ics_builder import build_ics


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def by_id(rows):
    index = {row["id"]: row for row in rows}
    if len(index) != len(rows):
        raise ValueError("重复 id")
    return index


def counts(rows, matches):
    return {
        "total": len(rows), "dualMatches": len(matches),
        "active": sum(row["status"] in ("upcoming", "ongoing") for row in rows),
        "whitelistMatched": sum(row["inNationalWhitelist"] for row in rows),
    }


def current_notices(rows, year):
    notices = defaultdict(list)
    for row in rows:
        if row["year"] == year and row["catalogId"]:
            notices[row["catalogId"]].append(row["id"])
    return {key: sorted(ids) for key, ids in notices.items()}


def validate_directory(out):
    meta = read_json(out / "meta.json")
    listing = read_json(out / "competitions.json")
    catalog = read_json(out / "catalog.json")
    for name, data, schema in (
        ("meta", meta, models.META), ("competitions", listing, models.COMPETITIONS),
        ("catalog", catalog, models.CATALOG),
    ):
        models.validate(data, schema, name)
        if data["generatedAt"] != meta["generatedAt"]:
            raise ValueError(f"{name}.generatedAt 与 meta 不一致")

    rows = listing["competitions"]
    matches = listing["dualMatches"]
    competitions = by_id(rows)
    sources = by_id(meta["sources"])
    items = by_id(catalog["items"])
    source_counts = Counter(row["sourceId"] for row in rows)
    if meta["counts"] != counts(rows, matches):
        raise ValueError("meta.counts 与实际数据不一致")
    for source in sources.values():
        if source["count"] != source_counts[source["id"]]:
            raise ValueError(f"{source['id']} 的赛事数量不一致")
        if source["status"] == "fallback_cached" and not source["degradedFromCache"]:
            raise ValueError("回退来源缺少缓存标记")
        if source["status"] == "error" and source["count"]:
            raise ValueError("没有缓存的失败来源仍然包含赛事")
    for row in rows:
        source = sources.get(row["sourceId"])
        if not source or (source["name"], source["category"]) != (row["sourceName"], row["sourceCategory"]):
            raise ValueError(f"{row['id']} 的数据源不一致")
        is_member = row["inNationalWhitelist"]
        item = items.get(row["catalogId"])
        if (row["catalogId"] is not None) != is_member or (item is not None) != is_member:
            raise ValueError(f"{row['id']} 白名单引用不一致")
        if is_member != (row["tier"] in models.NATIONAL_TIERS):
            raise ValueError(f"{row['id']} 参考分级不一致")
        if "other" in row["categories"] and len(row["categories"]) != 1:
            raise ValueError("other 只能用于未分类赛事")
        if row["endDate"] and row["startDate"] and row["endDate"] < row["startDate"]:
            raise ValueError(f"{row['id']} 的比赛结束日期早于开始日期")
    paired = set()
    for pair in matches:
        s, p = pair["schoolCompetitionId"], pair["provincialCompetitionId"]
        if (pair["id"] != f"{s}__{p}" or s in paired or p in paired
                or competitions.get(s, {}).get("sourceId") != "liaodong_school"
                or competitions.get(p, {}).get("sourceId") != "liaoning_provincial"):
            raise ValueError(f"双报引用或一对一约束错误：{pair['id']}")
        paired.update((s, p))
    generated = datetime.fromisoformat(meta["generatedAt"])
    notices = current_notices(rows, generated.astimezone(ZoneInfo("Asia/Shanghai")).year)
    for key, item in items.items():
        if sorted(item["matchedCompetitionIds"]) != notices.get(key, []):
            raise ValueError(f"{key} 的当年通知引用不一致")
    if (out / "calendar.ics").read_bytes() != build_ics(rows, generated):
        raise ValueError("calendar.ics 与本次赛事日期或订阅格式不一致")
    return meta


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "web/public/data")
    args = parser.parse_args()
    meta = validate_directory(args.out)
    print(f"契约校验通过，{meta['counts']['total']} 项赛事，{meta['counts']['dualMatches']} 组双报")


if __name__ == "__main__":
    main()
