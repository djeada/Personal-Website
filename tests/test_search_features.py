"""Search metadata on the published pages. Run: python3 -m unittest tests.test_search_features"""

import json
import re
import unittest
from collections import defaultdict
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"


def published():
    for path in SRC.rglob("*.html"):
        text = path.read_text(encoding="utf-8")
        name = path.relative_to(SRC).as_posix()
        if "building_blocks" in name or "<nav" not in text or 'http-equiv="refresh"' in text:
            continue
        yield name, text


class SearchFeatures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pages = dict(published())
        cls.tools = json.loads((ROOT / "scripts/seo/tools.json").read_text(encoding="utf-8"))

    def test_every_tool_has_search_text(self):
        names = {p.parent.name for p in SRC.glob("tools/*/index.html")}
        self.assertEqual(names, set(self.tools))
        for name, tool in self.tools.items():
            self.assertLessEqual(len(tool["title"]), 60, name)
            self.assertTrue(80 <= len(tool["description"]) <= 160, name)
            self.assertIn(tool["title"], unescape(self.pages[f"tools/{name}/index.html"]))

    def test_titles_are_unique(self):
        titles = defaultdict(list)
        for name, text in self.pages.items():
            titles[unescape(re.search(r"<title>(.*?)</title>", text, re.S)[1]).strip()].append(name)
        self.assertEqual([v for v in titles.values() if len(v) > 1], [])

    def test_every_page_has_a_preview_image_that_exists(self):
        for name, text in self.pages.items():
            tags = re.findall(r'<meta\b[^>]*"og:image"[^>]*>', text)
            self.assertEqual(len(tags), 1, name)
            local = re.search(r"https://adamdjellouli\.com(/resources/social/[^\"]+)", tags[0])
            if local:
                self.assertTrue((SRC / local[1][1:]).exists(), name)

    def test_search_block_links_exist_and_appear_once(self):
        for name, text in self.pages.items():
            blocks = re.findall(r"<(section|aside)\b[^>]*data-search-block.*?</\1>", text, re.S)
            self.assertLessEqual(len(blocks), 1, name)
            for match in re.finditer(r"<(section|aside)\b[^>]*data-search-block.*?</\1>", text, re.S):
                for href in re.findall(r'href="(/[^"]*)"', match[0]):
                    href = href.split("#")[0]
                    target = SRC / href[1:]
                    self.assertTrue((target / "index.html" if href.endswith("/") else target).exists(), href)

    def test_lessons_have_video_markup(self):
        lessons = [t for n, t in self.pages.items() if "/lessons/" in n]
        self.assertTrue(lessons)
        for text in lessons:
            graph = json.loads(re.search(r'id="course-structured-data"[^>]*>(.*?)</script>', text, re.S)[1])["@graph"]
            self.assertTrue(graph[1]["video"]["uploadDate"])

    def test_nothing_moves_the_text_after_loading(self):
        for name, text in self.pages.items():
            if name.startswith("articles/"):
                self.assertNotIn('id="MathJax-script"', text, name)
                self.assertNotIn("katex-error", text, name)
            if "resources/style.css" in text:
                self.assertIn("/resources/fonts/ibm-plex-sans-latin.woff2", text, name)
            for image in re.findall(r"<img\b[^>]*>", text):
                if name.startswith(("articles/", "courses/")):
                    self.assertRegex(image, r"\bwidth=", name)

    def test_sitemap_lists_section_pages_and_no_templates(self):
        sitemap = (SRC / "sitemap.xml").read_text(encoding="utf-8")
        self.assertIn("/articles/linux_notes<", sitemap)
        self.assertNotIn("building_blocks", sitemap)


if __name__ == "__main__":
    unittest.main()
