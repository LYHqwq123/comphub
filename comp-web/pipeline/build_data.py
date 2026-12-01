"""Build the four v1.0 static contract files in web/public/data/."""

from __future__ import annotations

import argparse
from collections import defaultdict
from datetime import date, datetime
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
from typing import Callable
from zoneinfo import ZoneInfo

from filelock import FileLock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from pipeline import validate as contract_validate  # noqa: E402
from pipeline.core import classifier, date_parser, ics_builder, matcher, models  # noqa: E402
from pipeline.sources import liaodong_school, liaoning_provincial  # noqa: E402

SHANGHAI = ZoneInfo("Asia/Shanghai")
SCHEMA_VERSION = "1.0"

SourceEntry = tuple[dict, Callable[[date], tuple[list[dict], str, str]]]

SOURCES: dict[str, SourceEntry] = {
    "liaodong_school": (liaodong_school.SOURCE, liaodong_school.fetch),
    "liaoning_provincial": (liaoning_provincial.SOURCE, liaoning_provincial.fetch),
}


def _read_json_optional(path: Path | None) -> dict | None:
    if not path or not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
        return data if isinstance(data, dict) else None
    except (OSError, json.JSONDecodeError):
        return None


def _is_valid_timestamp(value: object) -> bool:
    if not isinstance(value, str) or "T" not in value:
        return False
    try:
        return datetime.fromisoformat(value).utcoffset() is not None
    except ValueError:
        return False


def _load_catalog_and_overrides(data_dir: Path) -> tuple[dict, dict[str, str]]:
    catalog_raw = json.loads((data_dir / "whitelist_catalog.json").read_text(encoding="utf-8-sig"))
    overrides_path = data_dir / "school_tier_overrides.json"
    overrides_raw = _read_json_optional(overrides_path) or {}
    overrides: dict[str, str] = {}
    valid_ids = {item["id"] for item in catalog_raw["items"]}
    for key, tier in overrides_raw.items():
        if key not in valid_ids:
            raise ValueError(f"未知白名单覆写目录 ID：{key}")
        if tier not in models.NATIONAL_TIERS:
            raise ValueError(f"无效目录参考分级 {key} = {tier!r}")
        overrides[key] = tier
    return catalog_raw, overrides


def _load_previous_snapshot(
    prev_path: Path | None,
) -> tuple[dict[str, str], dict[str, list[dict]], dict[str, dict]]:
    prev_first_seen: dict[str, str] = {}
    prev_by_source: dict[str, list[dict]] = defaultdict(list)
    prev_source_meta: dict[str, dict] = {}

    prev_comp = _read_json_optional(prev_path)
    if prev_comp and isinstance(prev_comp.get("competitions"), list):
        for row in prev_comp["competitions"]:
            if not isinstance(row, dict) or not isinstance(row.get("id"), str):
                continue
            if _is_valid_timestamp(row.get("firstSeenAt")):
                prev_first_seen[row["id"]] = row["firstSeenAt"]
            source_id = row.get("sourceId")
            if isinstance(source_id, str):
                prev_by_source[source_id].append(row)

    if prev_path is not None:
        prev_meta = _read_json_optional(prev_path.parent / "meta.json")
        if prev_meta and isinstance(prev_meta.get("sources"), list):
            for source in prev_meta["sources"]:
                if isinstance(source, dict) and isinstance(source.get("id"), str):
                    prev_source_meta[source["id"]] = source

    return prev_first_seen, prev_by_source, prev_source_meta


def _load_provincial_snapshot(path: Path | None) -> tuple[list[dict], str, str] | None:
    raw = _read_json_optional(path)
    if not raw or raw.get("sourceId") != "liaoning_provincial":
        return None
    fetched_at = raw.get("fetchedAt")
    if not _is_valid_timestamp(fetched_at):
        return None
    rows = raw.get("competitions")
    if not isinstance(rows, list) or not rows:
        return None

    cleaned: list[dict] = []
    for item in rows:
        if not isinstance(item, dict):
            continue
        row_id = item.get("id")
        title = item.get("title")
        url = item.get("url")
        if (
            not isinstance(row_id, str)
            or not row_id.startswith("provincial:")
            or not isinstance(title, str)
            or not title.strip()
            or not isinstance(url, str)
            or not url.startswith("https://cxcy.upln.cn/")
        ):
            continue
        year = item.get("year")
        cleaned.append({
            "id": row_id,
            "title": title.strip(),
            "url": url,
            "sourceId": "liaoning_provincial",
            "sourceName": "辽宁省大创竞赛平台",
            "sourceCategory": "provincial",
            "organizer": item.get("organizer") if isinstance(item.get("organizer"), str) else None,
            "year": year if type(year) is int else None,
            "status": item.get("status") if isinstance(item.get("status"), str) else "unknown",
            "registrationDeadline": item.get("registrationDeadline")
            if isinstance(item.get("registrationDeadline"), str)
            else None,
            "registrationDeadlineRaw": item.get("registrationDeadlineRaw")
            if isinstance(item.get("registrationDeadlineRaw"), str)
            else None,
            "startDate": item.get("startDate") if isinstance(item.get("startDate"), str) else None,
            "endDate": item.get("endDate") if isinstance(item.get("endDate"), str) else None,
            "scheduleText": item.get("scheduleText") if isinstance(item.get("scheduleText"), str) else None,
        })

    if not cleaned:
        return None

    years = sorted({r["year"] for r in cleaned if isinstance(r.get("year"), int)})
    year_label = f"{'–'.join(map(str, years))} 年" if years else ""
    message = f"已同步移动端回传的 {year_label}公开省赛 {len(cleaned)} 项".strip()
    return cleaned, fetched_at, message


def _finalize_row(
    raw: dict,
    source_spec: dict,
    today: date,
    generated_at: str,
    prev_first_seen: dict[str, str],
    catalog_items: list[dict],
    overrides: dict[str, str],
) -> dict:
    start = raw.get("startDate")
    end = raw.get("endDate")
    status = raw.get("status", "unknown")
    if start and end and end < start:
        end = None
        status = date_parser.infer_status(today, start, end)

    normalized = {
        "id": raw["id"],
        "title": raw["title"],
        "url": raw["url"],
        "sourceId": source_spec["id"],
        "sourceName": source_spec["name"],
        "sourceCategory": source_spec["category"],
        "organizer": raw.get("organizer") or None,
        "year": raw.get("year"),
        "status": status,
        "registrationDeadline": raw.get("registrationDeadline"),
        "registrationDeadlineRaw": raw.get("registrationDeadlineRaw") or None,
        "startDate": start,
        "endDate": end,
        "scheduleText": raw.get("scheduleText") or None,
    }
    classification = classifier.classify(normalized, catalog_items, overrides)
    existing_seen = prev_first_seen.get(normalized["id"])
    if not existing_seen and _is_valid_timestamp(raw.get("firstSeenAt")):
        existing_seen = raw["firstSeenAt"]
    return {
        **normalized,
        **classification,
        "firstSeenAt": existing_seen or generated_at,
    }


def _rehydrate_cached_rows(
    cached_rows: list[dict],
    source_spec: dict,
    today: date,
    generated_at: str,
    prev_first_seen: dict[str, str],
    catalog_items: list[dict],
    overrides: dict[str, str],
) -> list[dict]:
    rehydrated = []
    for row in cached_rows:
        updated = dict(row)
        updated["status"] = date_parser.infer_status(
            today,
            row.get("startDate"),
            row.get("endDate"),
            row.get("status") or "",
        )
        rehydrated.append(
            _finalize_row(
                updated,
                source_spec,
                today,
                generated_at,
                prev_first_seen,
                catalog_items,
                overrides,
            )
        )
    return rehydrated


def _parse_source_selection(raw_sources: str, registry: dict[str, SourceEntry]) -> list[str]:
    if raw_sources.strip().lower() == "all":
        return list(registry)
    selected = [item.strip() for item in raw_sources.split(",") if item.strip()]
    if not selected:
        raise ValueError("--sources 不能为空")
    unknown = [name for name in selected if name not in registry]
    if unknown:
        raise ValueError(f"未知数据源：{', '.join(unknown)}；可选：{', '.join(registry)}")
    # Preserve deterministic order without duplicates
    return [name for name in registry if name in selected]


def _write_json(path: Path, payload: dict) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def build_snapshot(
    out_dir: Path,
    *,
    prev_path: Path | None = None,
    sources_arg: str = "all",
    data_dir: Path | None = None,
    now: datetime | None = None,
    registry: dict[str, SourceEntry] | None = None,
    provincial_snapshot_path: Path | None = None,
) -> dict:
    active_registry = registry if registry is not None else SOURCES
    selected_ids = _parse_source_selection(sources_arg, active_registry)
    resolved_data_dir = data_dir or (ROOT / "data")

    current_time = (now or datetime.now(SHANGHAI)).astimezone(SHANGHAI).replace(microsecond=0)
    generated_at = current_time.isoformat()
    today = current_time.date()

    catalog_raw, overrides = _load_catalog_and_overrides(resolved_data_dir)
    catalog_items = catalog_raw["items"]
    prev_first_seen, prev_by_source, prev_source_meta = _load_previous_snapshot(prev_path)
    provincial_snapshot = _load_provincial_snapshot(provincial_snapshot_path)

    collected_by_id: dict[str, dict] = {}
    source_metas: list[dict] = []

    for source_id, (source_spec, fetch_fn) in active_registry.items():
        prev_rows = prev_by_source.get(source_id, [])
        prev_meta = prev_source_meta.get(source_id, {})
        has_prev_ts = _is_valid_timestamp(prev_meta.get("fetchedAt"))
        prev_fetched_at = prev_meta.get("fetchedAt") if has_prev_ts else generated_at

        if source_id not in selected_ids:
            if source_id == "liaoning_provincial" and provincial_snapshot is not None:
                snap_rows, snap_fetched_at, snap_message = provincial_snapshot
                use_snapshot = (
                    not prev_rows
                    or not has_prev_ts
                    or datetime.fromisoformat(snap_fetched_at) >= datetime.fromisoformat(prev_fetched_at)
                )
                if use_snapshot:
                    kept = _rehydrate_cached_rows(
                        snap_rows,
                        source_spec,
                        today,
                        generated_at,
                        prev_first_seen,
                        catalog_items,
                        overrides,
                    )
                    for row in kept:
                        collected_by_id[row["id"]] = row
                    source_metas.append({
                        **source_spec,
                        "status": "ok",
                        "count": len(kept),
                        "fetchedAt": snap_fetched_at,
                        "degradedFromCache": False,
                        "message": snap_message,
                    })
                    continue

            if not prev_rows:
                continue
            kept = _rehydrate_cached_rows(
                prev_rows,
                source_spec,
                today,
                generated_at,
                prev_first_seen,
                catalog_items,
                overrides,
            )
            for row in kept:
                collected_by_id[row["id"]] = row
            source_metas.append({
                **source_spec,
                "status": "fallback_cached",
                "count": len(kept),
                "fetchedAt": prev_fetched_at,
                "degradedFromCache": True,
                "message": f"本次未刷新该源，保留上次缓存的 {len(kept)} 项数据",
            })
            continue

        try:
            raw_rows, status, message = fetch_fn(today)
            fetched_at = (now or datetime.now(SHANGHAI)).astimezone(SHANGHAI).replace(microsecond=0).isoformat()
            finalized = [
                _finalize_row(
                    raw,
                    source_spec,
                    today,
                    generated_at,
                    prev_first_seen,
                    catalog_items,
                    overrides,
                )
                for raw in raw_rows
            ]
            deduped = {row["id"]: row for row in finalized}
            for row_id, row in deduped.items():
                collected_by_id[row_id] = row
            source_metas.append({
                **source_spec,
                "status": status,
                "count": len(deduped),
                "fetchedAt": fetched_at,
                "degradedFromCache": False,
                "message": message,
            })
        except Exception as exc:  # noqa: BLE001 — isolate any single-source failure cleanly
            reason = str(exc).strip() or type(exc).__name__
            if prev_rows:
                kept = _rehydrate_cached_rows(
                    prev_rows,
                    source_spec,
                    today,
                    generated_at,
                    prev_first_seen,
                    catalog_items,
                    overrides,
                )
                deduped = {row["id"]: row for row in kept}
                for row_id, row in deduped.items():
                    collected_by_id[row_id] = row
                source_metas.append({
                    **source_spec,
                    "status": "fallback_cached",
                    "count": len(deduped),
                    "fetchedAt": prev_fetched_at,
                    "degradedFromCache": True,
                    "message": f"本次采集失败（{reason}），已保留上次缓存的 {len(deduped)} 项数据",
                })
            else:
                source_metas.append({
                    **source_spec,
                    "status": "error",
                    "count": 0,
                    "fetchedAt": generated_at,
                    "degradedFromCache": False,
                    "message": f"采集失败且无可用缓存：{reason}",
                })

    all_rows = [collected_by_id[key] for key in sorted(collected_by_id)]
    dual_matches = matcher.match(all_rows)
    notices = contract_validate.current_notices(all_rows, today.year)

    catalog_doc = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "catalogVersion": catalog_raw["catalogVersion"],
        "disclaimer": catalog_raw["disclaimer"],
        "items": [
            {
                **item,
                "referenceTier": overrides.get(item["id"], item["referenceTier"]),
                "matchedCompetitionIds": notices.get(item["id"], []),
            }
            for item in catalog_items
        ],
    }
    competitions_doc = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "competitions": all_rows,
        "dualMatches": dual_matches,
    }
    meta_doc = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "timezone": "Asia/Shanghai",
        "counts": contract_validate.counts(all_rows, dual_matches),
        "sources": source_metas,
    }
    ics_bytes = ics_builder.build_ics(all_rows, current_time)

    out_dir.mkdir(parents=True, exist_ok=True)
    lock_key = hashlib.sha256(str(out_dir.resolve()).encode("utf-8")).hexdigest()[:16]
    lock_path = Path(tempfile.gettempdir()) / f"comphub-{lock_key}.build.lock"
    with FileLock(str(lock_path)):
        with tempfile.TemporaryDirectory(dir=out_dir.parent, prefix=".comphub-stage-") as stage:
            stage_dir = Path(stage)
            _write_json(stage_dir / "meta.json", meta_doc)
            _write_json(stage_dir / "competitions.json", competitions_doc)
            _write_json(stage_dir / "catalog.json", catalog_doc)
            (stage_dir / "calendar.ics").write_bytes(ics_bytes)
            contract_validate.validate_directory(stage_dir)
            for filename in ("meta.json", "competitions.json", "catalog.json", "calendar.ics"):
                os.replace(stage_dir / filename, out_dir / filename)

    return meta_doc


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--out",
        type=Path,
        default=ROOT / "web/public/data",
        help="输出目录（写入 meta.json / competitions.json / catalog.json / calendar.ics）",
    )
    parser.add_argument(
        "--prev",
        type=Path,
        default=None,
        help="上一次生成的 competitions.json 路径（用于继承 firstSeenAt 与单源故障降级）",
    )
    parser.add_argument(
        "--sources",
        default="all",
        help="要刷新的数据源，all 或逗号分隔 ID（如 liaodong_school,liaoning_provincial）",
    )
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=ROOT / "data",
        help="静态白名单目录与覆写配置所在目录",
    )
    parser.add_argument(
        "--provincial-snapshot",
        type=Path,
        default=None,
        help="移动端回传的公开省赛快照路径（未直连省赛源时优先采用）",
    )
    args = parser.parse_args(argv)
    prev_path = args.prev if args.prev is not None else (args.out / "competitions.json")

    meta = build_snapshot(
        args.out,
        prev_path=prev_path,
        sources_arg=args.sources,
        data_dir=args.data_dir,
        provincial_snapshot_path=args.provincial_snapshot,
    )
    summary = ", ".join(f"{src['id']}={src['status']}({src['count']})" for src in meta["sources"])
    print(
        f"构建完成：{meta['counts']['total']} 项赛事，"
        f"{meta['counts']['dualMatches']} 组双报，"
        f"{meta['counts']['whitelistMatched']} 项命中白名单 [{summary}]"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
