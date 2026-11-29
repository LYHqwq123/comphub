"""Classify published notices using the reference catalog and explicit source data."""

import re
import unicodedata
from functools import lru_cache


CATEGORY_TERMS = {
    "math_modeling": ("数学建模", "数模", "统计建模", "数学竞赛", "美赛", "泰迪杯", "mcm", "icm"),
    "electronics": ("电子设计", "电赛", "嵌入式", "芯片", "集成电路", "智能汽车", "光电",
                    "单片机", "大唐杯", "信息通信", "物联网"),
    "software_algo": ("软件", "算法", "计算机", "程序设计", "编程", "信息安全", "人工智能",
                      "智算", "大数据", "蓝桥杯", "icpc", "ccpc"),
    "robotics_mech": ("机器人", "机械", "工程实践", "先进成图", "机甲大师", "智能制造",
                      "robomaster", "robocon", "robocup", "raicom"),
    "innovation_startup": ("创新创业", "大学生创新大赛", "互联网+", "创业", "国创赛",
                           "挑战杯", "三创赛", "学创杯", "职业规划"),
    "design_art": ("广告艺术", "工业设计", "三维数字化", "艺术设计", "设计艺术", "华灿奖",
                   "米兰设计周", "未来设计师", "微电影", "书法", "建筑", "数字媒体"),
    "business_lang": ("经管", "外语", "英语", "外研社", "市场调查", "商业", "物流", "金融",
                      "财会", "会计", "管理决策", "法学", "人力资源", "跨文化"),
}

# A subject or generic acronym identifies a catalog item only as a standalone
# event name. E.g. 华为杯研究生数学建模邀请赛 has its own identity.
GENERIC_ALIASES = {"数学建模", "电赛", "大学生电子设计", "互联网+", "大挑", "小挑"}
NOTICE_WORDS = re.compile(
    r"20\d{2}年?|第[零一二三四五六七八九十百千〇两\d]+届|关于组织参加|关于举办|关于开展|"
    r"辽东学院|辽宁省|全国大学生|校内选拔赛|校内选拔|报名通知|校赛|省赛|通知|竞赛|大赛"
)
PROVINCIAL_ORGANIZER = re.compile(
    r"(?:省|自治区)教育厅|省(?:级|赛区)?(?:竞赛|大赛)?组委会|省赛组委会"
)
NATIONAL_TIERS = {"national_a_ref", "national_b_ref"}


@lru_cache(maxsize=4096)
def _normalize(text):
    text = unicodedata.normalize("NFKC", text).casefold()
    # Preserve boundaries between Latin words/acronyms, including ACM-ICPC.
    text = re.sub(r"(?:[^\w+]|_)+", " ", text)
    return re.sub(r"(?<![a-z0-9]) | (?![a-z0-9])", "", text)


def _occurs(term, title):
    if term.isascii() and term.isalnum():
        return re.search(r"(?<![a-z])" + re.escape(term) + r"(?![a-z])", title) is not None
    return term in title


def _catalog_match(title, items):
    short_title = NOTICE_WORDS.sub("", title)
    best_length = 0
    matches = {}
    for item in items:
        for name in (item["canonicalName"], *item["aliases"]):
            name = _normalize(name)
            if len(name) < best_length or not name or not _occurs(name, title):
                continue
            if name in GENERIC_ALIASES and name != short_title:
                continue
            if len(name) > best_length:
                best_length = len(name)
                matches.clear()
            matches[item["id"]] = item
    if len(matches) == 1:
        return next(iter(matches.values()))
    return None


def classify(row, items, overrides):
    """Return the four classification fields for one competition."""
    title = _normalize(row["title"])
    item = _catalog_match(title, items)
    categories = list(item["categories"]) if item else []
    for category, terms in CATEGORY_TERMS.items():
        if category not in categories and any(_occurs(term, title) for term in terms):
            categories.append(category)
    categories = [category for category in categories if category != "other"] or ["other"]

    if item:
        tier = overrides.get(item["id"], item["referenceTier"])
        if tier not in NATIONAL_TIERS:
            raise ValueError(f"无效目录参考分级 {item['id']} = {tier!r}")
    elif (row["sourceCategory"] == "provincial" or
          PROVINCIAL_ORGANIZER.search(row.get("organizer") or "")):
        tier = "provincial"
    elif row["sourceCategory"] == "school":
        tier = "school"
    else:
        tier = "unclassified"
    return {
        "categories": categories,
        "tier": tier,
        "inNationalWhitelist": item is not None,
        "catalogId": item["id"] if item else None,
    }
