"""Link tools and articles to each other, explain the tools and set preview images.

Also keeps pages still while they load: early fonts and a size on every picture.

Runs after every other generator. The text lives in scripts/seo/*.json. Blocks
carry data-search-block, so a second run replaces them instead of adding more.
"""

import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "src"
DATA = Path(__file__).resolve().parent / "seo"
SITE = "https://adamdjellouli.com"
COURSE = "/courses/algorithms_and_data_structures/"
SKIP = re.compile(r'http-equiv="refresh"|building_blocks')
BLOCK = re.compile(
    r"[ \t]*<(section|aside)\b[^>]*\bdata-search-block\b.*?</\1>[ \t]*\n?", re.S
)


def heading(path):
    match = re.search(r"<h1\b[^>]*>(.*?)</h1>", path.read_text(encoding="utf-8"), re.S)
    return html.unescape(re.sub(r"<[^>]+>|\s+", " ", match[1])).strip()


def first_sentence(text):
    sentence = text.split(". ")[0].rstrip(".")
    return sentence[0].lower() + sentence[1:]


def links_html(links):
    return "".join(
        f'<li><a href="{href}">{html.escape(text)}</a></li>' for href, text in links
    )


def tool_block(tool):
    """What the tool shows, what to try, and where to read more."""
    parts = [
        f"<div>\n<h2>{html.escape(title)}</h2>\n<p>{html.escape(text)}</p>\n</div>\n"
        for title, text in tool.get("about", [])
    ]
    links = [
        (f"/articles/{name}.html", heading(ROOT / f"articles/{name}.html"))
        for name in tool.get("articles", [])
    ]
    links += [tuple(link) for link in tool.get("links", [])]
    if any(name.startswith("algorithms_") for name in tool.get("articles", [])):
        links.append((COURSE, "Free video course: 76 LeetCode problems in Python"))
    if links:
        parts.append(f"<div>\n<h2>Read more</h2>\n<ul>{links_html(links)}</ul>\n</div>\n")
    if not parts:
        return ""
    return (
        '<section class="tool-notes" data-search-block="">\n'
        + "".join(parts)
        + "</section>\n"
    )


def add_to_tool(text, tool):
    text = BLOCK.sub("", text)
    block = tool_block(tool)
    end = text.rfind("</main>")
    if not block or end < 0:
        return text
    line = text.rfind("\n", 0, end) + 1
    return text[:line] + block + text[line:]


def add_to_article(text, tools, article):
    """A short pointer to the matching tools, before the first section."""
    text = BLOCK.sub("", text)
    body = text.find('id="article-body"')
    start = text.find("<h2", body)
    if body < 0 or start < 0:
        return text
    items = "".join(
        f'<li><a href="/tools/{name}/{html.escape(tool.get("views", {}).get(article, ""))}">{html.escape(label)}</a>: '
        f"{html.escape(first_sentence(tool['description']))}.</li>"
        for name, label, tool in tools
    )
    line = text.rfind("\n", 0, start) + 1
    return (
        text[:line]
        + '<aside class="try-tool" data-search-block="" aria-label="Interactive tools">'
        + f"<p>Try it yourself</p><ul>{items}</ul></aside>\n"
        + text[line:]
    )


def preview_image(relative):
    parts = relative.split("/")
    if parts[0] == "tools" and len(parts) >= 3:
        name = f"tools/{parts[1]}.jpg"
    elif parts[0] in ("articles", "courses"):
        name = f"{Path(parts[1]).stem}.jpg"
    else:
        name = "default.jpg"
    if not (ROOT / "resources/social" / name).exists():
        name = "default.jpg"
    return f"{SITE}/resources/social/{name}"


def add_preview(text, relative):
    """Pages with a picture of their own keep it."""
    current = re.search(r"<meta\b[^>]*og:image\"[^>]*>", text)
    if current and "/resources/social/" not in current[0]:
        return text
    if current:
        text = text.replace(current[0], "", 1)
    image = f'<meta content="{preview_image(relative)}" property="og:image"/>'
    text = re.sub(
        r'<meta\b[^>]*name="twitter:card"[^>]*>',
        '<meta content="summary_large_image" name="twitter:card"/>',
        text,
    )
    return text.replace("</head>", image + "</head>", 1)


def add_fonts(text):
    """Ask for the main font early. Pages with fonts of their own keep the Google links."""
    text = re.sub(r"[ \t]*<link\b[^>]*data-font[^>]*>\n?", "", text)
    text = re.sub(
        r'[ \t]*<link\b(?=[^>]*rel="preload")[^>]*resources/fonts/[^>]*>\n?', "", text
    )

    text = re.sub(r"[ \t]*<link\b[^>]*family=Inter:[^>]*>\n?", "", text)
    if "fonts.googleapis.com/css" not in text:
        text = re.sub(
            r"[ \t]*<link\b[^>]*https://fonts\.(?:googleapis|gstatic)\.com\"[^>]*>\n?",
            "",
            text,
        )
    names = ["ibm-plex-sans-latin"]
    if re.search(r'<html\b[^>]*lang="pl"', text):
        names.append("ibm-plex-sans-latin-ext")
    links = "".join(
        f'    <link as="font" crossorigin="" data-font="" href="/resources/fonts/{name}.woff2" '
        'rel="preload" type="font/woff2"/>\n'
        for name in names
    )

    first = re.search(r'[ \t]*<link\b[^>]*rel="stylesheet"', text)
    return text[: first.start()] + links + text[first.start() :] if first else text


def svg_size(path):
    tag = re.search(r"<svg\b[^>]*>", path.read_text(encoding="utf-8", errors="ignore"))
    if not tag:
        return None
    size = [
        re.search(rf'\s{name}="([\d.]+)(?:px)?"', tag[0])
        for name in ("width", "height")
    ]
    if all(size):
        return [round(float(match[1])) for match in size]
    box = re.search(r'viewBox="[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)"', tag[0])
    return [round(float(value)) for value in box.groups()] if box else None


def add_drawing_sizes(text, path):
    def sized(match):
        tag = match[0]
        source = re.search(r'src="([^":]+\.svg)"', tag)
        if not source or "width=" in tag:
            return tag
        name = source[1]
        file = ROOT / name[1:] if name.startswith("/") else path.parent / name
        size = svg_size(file) if file.exists() else None
        if not size:
            return tag
        return tag.replace("<img", f'<img width="{size[0]}" height="{size[1]}"', 1)

    return re.sub(r"<img\b[^>]*>", sized, text)


def main():
    tools = json.loads((DATA / "tools.json").read_text(encoding="utf-8"))
    for_article = {}
    for name, tool in tools.items():
        label = heading(ROOT / f"tools/{name}/index.html")
        for article in tool.get("articles", []):
            for_article.setdefault(f"articles/{article}.html", []).append(
                (name, label, tool)
            )
    changed = 0
    for path in sorted(ROOT.rglob("*.html")):
        relative = path.relative_to(ROOT).as_posix()
        original = path.read_text(encoding="utf-8")
        if SKIP.search(relative) or SKIP.search(original) or "<nav" not in original:
            continue
        text = original
        if relative.startswith("tools/") and relative.count("/") == 2:
            text = add_to_tool(text, tools.get(relative.split("/")[1], {}))
        elif relative in for_article:
            text = add_to_article(
                text, for_article[relative], relative[len("articles/") : -len(".html")]
            )
        text = add_preview(text, relative)
        text = add_fonts(text)
        text = add_drawing_sizes(text, path)
        if text != original:
            path.write_text(text, encoding="utf-8")
            changed += 1
    print(f"Search features updated on {changed} pages")


if __name__ == "__main__":
    main()
