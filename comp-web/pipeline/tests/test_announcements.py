import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from pipeline import sync_announcements  # noqa: E402


class SyncAnnouncementsTests(unittest.TestCase):
    def test_parse_filters_non_owner_and_prs_and_extracts_wechat_link(self):
        issues = [
            {
                "number": 1,
                "title": "普通公告",
                "body": "本周已更新校赛信息，详见 https://example.com/notice",
                "user": {"login": "lyhqwq123"},
                "labels": [{"name": "announcement"}],
                "html_url": "https://github.com/LYHqwq123/comphub/issues/1",
                "created_at": "2026-11-29T10:00:00Z",
                "updated_at": "2026-11-29T12:00:00Z",
            },
            {
                "number": 2,
                "title": "外部用户注入尝试",
                "body": "恶意内容",
                "user": {"login": "stranger"},
                "labels": [{"name": "announcement"}, {"name": "pinned"}],
                "html_url": "https://github.com/LYHqwq123/comphub/issues/2",
                "created_at": "2026-11-30T10:00:00Z",
                "updated_at": "2026-11-30T10:00:00Z",
            },
            {
                "number": 3,
                "title": "PR 不应出现",
                "body": "PR",
                "pull_request": {"url": "https://api.github.com/..."},
                "user": {"login": "LYHqwq123"},
                "labels": [{"name": "announcement"}],
                "html_url": "https://github.com/LYHqwq123/comphub/pull/3",
                "created_at": "2026-11-30T09:00:00Z",
                "updated_at": "2026-11-30T09:00:00Z",
            },
            {
                "number": 4,
                "title": "置顶：2027竞赛备赛指南",
                "body": "### 本期重点\n点击下方[公众号推送](https://mp.weixin.qq.com/s/demo123)查看详情。",
                "user": {"login": "LYHqwq123"},
                "labels": [{"name": "announcement"}, {"name": "pinned"}, {"name": "important"}],
                "html_url": "https://github.com/LYHqwq123/comphub/issues/4",
                "created_at": "2026-11-28T08:00:00Z",
                "updated_at": "2026-11-28T08:00:00Z",
            },
        ]

        doc = sync_announcements.parse_issues(issues, "LYHqwq123/comphub", "2026-11-30T22:45:00+08:00")
        self.assertEqual(len(doc["items"]), 2)
        first, second = doc["items"]
        self.assertEqual(first["id"], "gh:4")
        self.assertTrue(first["pinned"])
        self.assertEqual(first["level"], "important")
        self.assertEqual(first["linkUrl"], "https://mp.weixin.qq.com/s/demo123")
        self.assertEqual(first["linkLabel"], "阅读微信公众号原文")
        self.assertIn("公众号推送", first["summary"])

        self.assertEqual(second["id"], "gh:1")
        self.assertFalse(second["pinned"])
        self.assertEqual(second["linkUrl"], "https://example.com/notice")
        self.assertEqual(second["linkLabel"], "查看相关链接")

    def test_sync_preserves_existing_file_on_network_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "announcements.json"
            existing = {
                "schemaVersion": "1.0",
                "generatedAt": "2026-11-29T00:00:00+08:00",
                "repo": "LYHqwq123/comphub",
                "items": [{"id": "gh:1", "title": "旧公告"}],
            }
            out.write_text(json.dumps(existing, ensure_ascii=False), encoding="utf-8")

            with patch.object(sync_announcements, "fetch_announcements", side_effect=RuntimeError("offline")):
                result = sync_announcements.sync_to_file("LYHqwq123/comphub", out)

            self.assertEqual(len(result["items"]), 1)
            self.assertEqual(json.loads(out.read_text(encoding="utf-8"))["items"][0]["id"], "gh:1")


if __name__ == "__main__":
    unittest.main()
