"""Export owner-authored GitHub Issues labeled 'announcement' to announcements.json."""

from __future__ import annotations

import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import re
import tempfile
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import requests

SHANGHAI = ZoneInfo("Asia/Shanghai")
SCHEMA_VERSION = "1.0"
GITHUB_API_VERSION = "2022-11-28"

URL_PATTERN = re.compile(r"https?://[^\s<>()\[\]\"'`]+")
MARKDOWN_IMAGE = re.compile(r"!\[[^\]]*\]\([^)]+\)")
MARKDOWN_LINK = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")
HTML_TAG = re.compile(r"<[^>]+>")
HEADING_OR_QUOTE = re.compile(r"(?m)^\s*(?:#{1,6}\s*|>\s*|[-*+]\s+|\d+\.\s+)")
INLINE_DECOR = re.compile(r"[`*_~]+")
WHITESPACE = re.compile(r"\s+")


def sanitize_http_url(raw: str | None) -> str | None:
    if not raw or not isinstance(raw, str):
        return None
    cleaned = raw.strip().rstrip(".,;:!?。，；：！？）】》」』")
    if not cleaned or any(ch.isspace() or ord(ch) < 32 or ord(ch) == 127 for ch in cleaned):
        return None
    try:
        parsed = urlsplit(cleaned)
    except ValueError:
        return None
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return None
    if parsed.username is not None or parsed.password is not None:
        return None
    return cleaned


def extract_primary_link(body: str) -> tuple[str | None, str | None]:
    candidates: list[str] = []
    for _, href in MARKDOWN_LINK.findall(body):
        safe = sanitize_http_url(href)
        if safe:
            candidates.append(safe)
    for match in URL_PATTERN.findall(body):
        safe = sanitize_http_url(match)
        if safe and safe not in candidates:
            candidates.append(safe)

    for url in candidates:
        host = (urlsplit(url).hostname or "").lower()
        if host == "mp.weixin.qq.com" or host.endswith(".mp.weixin.qq.com"):
            return url, "阅读微信公众号原文"

    if candidates:
        return candidates[0], "查看相关链接"
    return None, None


def summarize_body(body: str, max_len: int = 140) -> str:
    text = MARKDOWN_IMAGE.sub(" ", body)
    text = MARKDOWN_LINK.sub(r"\1", text)
    text = URL_PATTERN.sub(" ", text)
    text = HTML_TAG.sub(" ", text)
    text = HEADING_OR_QUOTE.sub("", text)
    text = INLINE_DECOR.sub("", text)
    text = WHITESPACE.sub(" ", text).strip()
    if len(text) <= max_len:
        return text
    return text[: max_len - 1].rstrip() + "…"


def parse_issues(issues: object, repo: str, generated_at: str) -> dict:
    if "/" not in repo:
        raise ValueError(f"无效仓库名：{repo!r}")
    owner = repo.split("/", 1)[0].strip().lower()
    if not isinstance(issues, list):
        raise ValueError("GitHub Issues 接口返回格式异常")

    items: list[dict] = []
    for issue in issues:
        if not isinstance(issue, dict):
            continue
        if "pull_request" in issue:
            continue
        author = ((issue.get("user") or {}).get("login") or "").strip().lower()
        if author != owner:
            continue
        title = str(issue.get("title") or "").strip()
        if not title:
            continue
        raw_body = str(issue.get("body") or "").strip()
        labels = {
            str(lbl.get("name") or "").strip().lower()
            for lbl in (issue.get("labels") or [])
            if isinstance(lbl, dict)
        }
        pinned = "pinned" in labels
        if "important" in labels or "urgent" in labels:
            level = "important"
        elif "update" in labels or "release" in labels:
            level = "update"
        else:
            level = "info"

        link_url, link_label = extract_primary_link(raw_body)
        issue_url = sanitize_http_url(issue.get("html_url"))
        number = issue.get("number")
        issue_id = f"gh:{number}" if isinstance(number, int) else f"gh:{len(items) + 1}"

        items.append({
            "id": issue_id,
            "number": number if isinstance(number, int) else None,
            "title": title,
            "summary": summarize_body(raw_body) or title,
            "body": raw_body,
            "level": level,
            "pinned": pinned,
            "linkUrl": link_url,
            "linkLabel": link_label,
            "issueUrl": issue_url,
            "publishedAt": str(issue.get("created_at") or generated_at),
            "updatedAt": str(issue.get("updated_at") or issue.get("created_at") or generated_at),
        })

    items.sort(key=lambda item: (0 if item["pinned"] else 1, item["updatedAt"]), reverse=False)
    # Sort pinned first, then updatedAt descending cleanly
    items.sort(key=lambda item: item["updatedAt"], reverse=True)
    items.sort(key=lambda item: not item["pinned"])

    return {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "repo": repo,
        "items": items,
    }


def fetch_announcements(repo: str, token: str | None = None, now: datetime | None = None) -> dict:
    if "/" not in repo:
        raise ValueError(f"无效仓库名：{repo!r}")
    owner, name = repo.split("/", 1)
    url = f"https://api.github.com/repos/{owner}/{name}/issues"
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": GITHUB_API_VERSION,
        "User-Agent": "CompHub-Announcements-Sync/1.0",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    resp = requests.get(
        url,
        params={
            "state": "open",
            "labels": "announcement",
            "per_page": 30,
            "sort": "updated",
            "direction": "desc",
        },
        headers=headers,
        timeout=15,
    )
    resp.raise_for_status()
    current_time = (now or datetime.now(SHANGHAI)).astimezone(SHANGHAI).replace(microsecond=0)
    return parse_issues(resp.json(), repo, current_time.isoformat())


def _is_valid_existing(path: Path) -> bool:
    if not path.is_file():
        return False
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
        return isinstance(data, dict) and isinstance(data.get("items"), list)
    except (OSError, json.JSONDecodeError):
        return False


def _write_atomic(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        "w",
        encoding="utf-8",
        dir=path.parent,
        prefix=".announcements-",
        suffix=".tmp",
        delete=False,
    ) as tmp:
        tmp.write(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
        tmp_path = Path(tmp.name)
    os.replace(tmp_path, path)


def sync_to_file(
    repo: str,
    out_path: Path,
    token: str | None = None,
    now: datetime | None = None,
) -> dict:
    current_time = (now or datetime.now(SHANGHAI)).astimezone(SHANGHAI).replace(microsecond=0)
    try:
        doc = fetch_announcements(repo, token=token, now=current_time)
        _write_atomic(out_path, doc)
        return doc
    except Exception as exc:  # noqa: BLE001 — fallback cleanly without clearing published notices
        if _is_valid_existing(out_path):
            print(f"公告同步失败（{exc}），保留现有文件：{out_path}")
            return json.loads(out_path.read_text(encoding="utf-8-sig"))
        empty_doc = {
            "schemaVersion": SCHEMA_VERSION,
            "generatedAt": current_time.isoformat(),
            "repo": repo,
            "items": [],
        }
        _write_atomic(out_path, empty_doc)
        print(f"公告同步失败（{exc}），已初始化空公告文件：{out_path}")
        return empty_doc


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default="LYHqwq123/comphub", help="GitHub 仓库 owner/name")
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "web/public/data/announcements.json",
        help="输出的 announcements.json 路径",
    )
    parser.add_argument("--token", default=os.environ.get("GITHUB_TOKEN"), help="可选 GitHub Token")
    args = parser.parse_args(argv)
    doc = sync_to_file(args.repo, args.out, token=args.token)
    print(f"公告同步完成：共 {len(doc['items'])} 条有效公告")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
