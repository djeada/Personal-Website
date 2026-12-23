"""
Generates the exercise pages of "Kurs Podstaw Pythona".

Task sets come from the pinned Nauka-Programowania snapshot in
scripts/course_data/nauka_programowania/ (refresh it with sync_course_tasks.py)
and are rendered into src/courses/kurs_podstaw_pythona/tasks/<slug>.html using
the runner template (src/courses/python_intro/runner/index.html). The template's
PYK:HEAD and PYK:MAIN regions are replaced per task; the judge itself lives in
runner/judge.js + runner/judge-worker.js + runner/judge_harness.py and the styles
in src/resources/assets/19_course.css. The course index gets the task list
between its TASKS:START / TASKS:END markers; runner/course-index.js adds the
progress and the filter. The reference solutions become solutions/<slug>.txt,
which a task page loads only when asked. matura.html groups the same tasks by
the exam topics listed in scripts/course_data/matura.json.
"""

import ast
import hashlib
import html
import json
import re
import sys
import textwrap
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

sys.path.append(str(Path(__file__).resolve().parent))
from tex_text import tex_to_text

ROOT_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT_DIR / "src"
COURSE_ROOT = SRC_DIR / "courses/kurs_podstaw_pythona"
TASKS_DIR = COURSE_ROOT / "tasks"
COURSE_PAGE = COURSE_ROOT / "index.html"
RUNNER_DIR = SRC_DIR / "courses/python_intro/runner"
RUNNER_TEMPLATE = RUNNER_DIR / "index.html"
HARNESS_FILE = RUNNER_DIR / "judge_harness.py"
ARTICLES_DIR = SRC_DIR / "articles/kurs_podstaw_pythona"
DATA_DIR = ROOT_DIR / "scripts/course_data/nauka_programowania"
CHAPTERS_DIR = DATA_DIR / "chapters"
SOURCE_FILE = DATA_DIR / "source.json"
SOLUTIONS_DATA = DATA_DIR / "solutions"
# Chapters written for this site. The sync script only replaces the upstream ones.
EXTRA_DIR = ROOT_DIR / "scripts/course_data/extra"
SOLUTIONS_DIR = COURSE_ROOT / "solutions"
MATURA_FILE = ROOT_DIR / "scripts/course_data/matura.json"
MATURA_PAGE = COURSE_ROOT / "matura.html"
SITE_URL = "https://adamdjellouli.com/"
COURSE_NAME = "Kurs Podstaw Pythona"
PRISM = "https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0"
KATEX = "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.18.9"
REPOSITORY_URL = "https://github.com/djeada/Nauka-Programowania"
SITE_REPOSITORY_URL = "https://github.com/djeada/Personal-Website"
DESCRIPTION_LENGTH = 158
PROGRESS_VERSION = 2
PROGRESS_RESET = ["15_funkcje_rekurencja_"]
BASICS = "01_podstawy/"
INTERMEDIATE = "02_sredniozawansowane/"
PRACTICE = "04_python_w_praktyce/"
VARIABLES = (
    BASICS + "03_zmienne.html",
    "Zmienne i konwersja typów",
    "konwersja-typów-rzutowanie",
)
FORMATTING = (
    BASICS + "07_napisy.html",
    "Formatowanie f-string",
    "formatowanie-napisów-za-pomocą-f-string",
)
CONDITIONS = (BASICS + "04_warunki.html", "Warunki (if / elif / else)", None)
LOOPS = (BASICS + "05_petle.html", "Pętle for i while", None)
WHILE = (BASICS + "05_petle.html", "Pętla while", "pętla-while")
NESTED = (BASICS + "05_petle.html", "Zagnieżdżone pętle", "zagnieżdżone-pętle")
ZIP = (
    BASICS + "05_petle.html",
    "Iteracja z enumerate i zip",
    "iteracja-z-enumerate-i-zip",
)
FUNCTIONS = (BASICS + "06_funkcje.html", "Funkcje", None)
STRINGS = (BASICS + "07_napisy.html", "Napisy", None)
LISTS = (BASICS + "08_struktury_danych.html", "Listy", "lista")
MATRICES = (
    BASICS + "08_struktury_danych.html",
    "Listy dwuwymiarowe (macierze)",
    "listy-dwuwymiarowe-macierze",
)
DICTS = (BASICS + "08_struktury_danych.html", "Słowniki", "słownik")
CLASSES = (INTERMEDIATE + "01_klasy_i_obiekty.html", "Klasy i obiekty", None)
INHERITANCE = (
    INTERMEDIATE + "04_dziedziczenie_i_kompozycja.html",
    "Dziedziczenie i kompozycja",
    None,
)
REGEX = (INTERMEDIATE + "05_wyrazenia_regularne.html", "Wyrażenia regularne", None)
LAMBDAS = (INTERMEDIATE + "10_lambdy.html", "Lambdy (np. sorted z key=)", None)
SETS = (BASICS + "08_struktury_danych.html", "Zbiory", "zbiór")
TUPLES = (BASICS + "08_struktury_danych.html", "Krotki", "krotka")
RANDOM = (
    BASICS + "10_liczby_losowe.html",
    "Liczby losowe i random.seed",
    "reprodukowalność-random-seed",
)
EXCEPTIONS = (
    INTERMEDIATE + "06_wyjatki.html",
    "Wyjątki: try / except",
    "obsługa-wyjątków-za-pomocą-bloków-try-i-except",
)
RAISE = (
    INTERMEDIATE + "06_wyjatki.html",
    "Zgłaszanie wyjątków (raise)",
    "generowanie-własnych-wyjątków",
)
CUSTOM_EXCEPTIONS = (
    INTERMEDIATE + "06_wyjatki.html",
    "Własne klasy wyjątków",
    "tworzenie-własnych-klas-wyjątków",
)
REFERENCES = (
    INTERMEDIATE + "02_referencje_i_kopiowanie.html",
    "Referencje i kopiowanie",
    "typowe-pułapki-z-referencjami",
)
PURE_FUNCTIONS = (
    INTERMEDIATE + "03_czyste_funkcje_i_skutki_uboczne.html",
    "Czyste funkcje i skutki uboczne",
    None,
)
DATACLASSES = (INTERMEDIATE + "12_klasy_danych.html", "Klasy danych (dataclass)", None)
GENERATORS = (INTERMEDIATE + "13_generatory.html", "Generatory (yield)", None)
JSON_FILES = (
    INTERMEDIATE + "16_serializacja.html",
    "Moduł json",
    "serializacja-z-użyciem-modułu-json",
)
UNIT_TESTS = (
    "03_inzynieria_oprogramowania/07_testy_jednostkowe.html",
    "Testy i asercje",
    None,
)
RECURSION = (
    INTERMEDIATE + "11_programowanie_funkcyjne.html",
    "Rekurencja i programowanie funkcyjne",
    None,
)
FILES = (
    PRACTICE + "02_praca_z_plikami_i_folderami.html",
    "Praca z plikami i folderami",
    None,
)


THEORY: Dict[str, List[Tuple[str, str, Optional[str]]]] = {
    "01_interakcja_z_konsola": [VARIABLES, FORMATTING],
    "02_instrukcja_warunkowa": [CONDITIONS],
    "03_daty": [CONDITIONS],
    "04_petla_wprowadzenie": [LOOPS, WHILE, EXCEPTIONS],
    "05_petla_wyznaczanie_cyfr_liczby": [WHILE],
    "06_funkcje_wprowadzenie": [FUNCTIONS, UNIT_TESTS],
    "07_petla_algorytmy_matematyczne": [LOOPS, FUNCTIONS],
    "08_petla_petle_zagniezdzone": [NESTED, FORMATTING],
    "09_listy_wprowadzenie": [LISTS, RANDOM],
    "10_listy_dwie_listy": [LISTS, ZIP, SETS],
    "11_napisy_wprowadzenie": [STRINGS, FORMATTING],
    "12_napisy_anagramy_i_palindromy": [STRINGS],
    "13_listy_2d": [MATRICES, REFERENCES],
    "14_funkcje_wielomiany": [FUNCTIONS, PURE_FUNCTIONS],
    "15_funkcje_rekurencja": [FUNCTIONS, RECURSION],
    "16_system_binarny": [VARIABLES],
    "17_slowniki": [DICTS, TUPLES],
    "18_klasy": [CLASSES, DATACLASSES, RAISE, GENERATORS],
    "19_dziedziczenie": [INHERITANCE, CUSTOM_EXCEPTIONS],
    "20_operacje_na_plikach": [FILES, JSON_FILES, EXCEPTIONS],
    "21_sortowanie_algorytmy": [LISTS, LOOPS],
    "22_sortowanie_praktyka": [LISTS, LAMBDAS],
    "23_wyrazenia_regularne": [REGEX],
    "24_listy_trudne": [LISTS],
    "25_napisy_trudne": [STRINGS],
    "26_algorytmy_na_mature": [LOOPS, LISTS, RECURSION, FILES],
}


@dataclass
class Chapter:
    number: int
    key: str
    title: str
    name: str
    description: str
    theory: List[Tuple[str, str]] = field(default_factory=list)
    tasks: List["Task"] = field(default_factory=list)

    @property
    def anchor(self) -> str:
        return f"rozdzial-{self.number}"


@dataclass
class Task:
    slug: str
    title: str
    difficulty: str
    level: int
    tags: List[str]
    summary: str
    plain: str
    statement: str
    input_format: str
    output_format: str
    constraints: str
    notes: str
    examples: List[Dict[str, str]]
    tests: List[Dict[str, Any]]
    starter_code: str = ""
    starter_template: str = ""
    task_id: str = ""
    chapter: Optional[Chapter] = None
    number: int = 0

    @property
    def label(self) -> str:
        return f"{self.chapter.number}.{self.number}" if self.chapter else ""


LIST_RE = re.compile(r"^(\s*)([*-]|\d+[.)])\s+(.*)$")


INLINE_TOKEN_RE = re.compile(r"(`[^`]+`|\$[^$\n]+\$)")


def _fraction(match: "re.Match[str]") -> str:
    wrap = lambda part: (
        f"({part})" if re.search(r"[\s+\-*/]", part.strip()) else part.strip()
    )
    return f"{wrap(match.group(1))}/{wrap(match.group(2))}"


LATEX_TEXT = [
    (re.compile(r"\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}"), _fraction),
    (re.compile(r"\\sqrt\{([^{}]*)\}"), r"√(\1)"),
    (re.compile(r"\\(?:cdot|times)"), "·"),
    (re.compile(r"\\(?:le|leq)\b"), "≤"),
    (re.compile(r"\\(?:ge|geq)\b"), "≥"),
    (re.compile(r"\\(?:ne|neq)\b"), "≠"),
    (re.compile(r"\\(?:l?dots|cdots)"), "…"),
    (re.compile(r"\\pi\b"), "π"),
    (re.compile(r"\\(?:text|mathrm|operatorname)\{([^{}]*)\}"), r"\1"),
    (re.compile(r"\\[a-zA-Z]+\s?"), ""),
    (re.compile(r"[{}]"), ""),
]


def _latex_to_text(text: str) -> str:
    def convert(match: "re.Match[str]") -> str:
        formula = match.group(1)
        for pattern, replacement in LATEX_TEXT:
            formula = pattern.sub(replacement, formula)
        return re.sub(r"\s+", " ", formula).strip()

    return re.sub(r"\$\$?([^$]+)\$\$?", convert, text)


def _static_math(fragment: str) -> str:
    """The course index loads no KaTeX, so its formulas are written as text."""
    return re.sub(
        r'<span class="pyk-math">\$+(.*?)\$+</span>',
        lambda m: html.escape(tex_to_text(html.unescape(m.group(1)))),
        fragment,
    )


def _has_math(text: str) -> bool:
    return bool(re.search(r"\$[^$\n]+\$", text or ""))


def _inline_markup(text: str) -> str:
    tokens: List[str] = []

    def stash(match: "re.Match[str]") -> str:
        part = match.group(0)
        if part.startswith("`"):
            tokens.append(f"<code>{html.escape(part[1:-1])}</code>")
        else:
            tokens.append(f'<span class="pyk-math">{html.escape(part)}</span>')
        return f"\x00{len(tokens) - 1}\x00"

    escaped = html.escape(INLINE_TOKEN_RE.sub(stash, text))
    escaped = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", escaped)
    escaped = re.sub(
        r"(?<![*\w])\*(?![\s*])([^*]+?)(?<!\s)\*(?![*\w])", r"<em>\1</em>", escaped
    )
    return re.sub(r"\x00(\d+)\x00", lambda m: tokens[int(m.group(1))], escaped)


def _indent(line: str) -> int:
    return len(line) - len(line.lstrip())


def _parse_list(lines: List[str], i: int) -> Tuple[str, int]:
    first = LIST_RE.match(lines[i])
    indent = len(first.group(1))
    ordered = first.group(2)[0].isdigit()
    start = int(re.sub(r"\D", "", first.group(2))) if ordered else 1
    items: List[List[str]] = []
    while i < len(lines):
        line = lines[i]
        if not line.strip():
            j = i + 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            if j < len(lines) and (
                _indent(lines[j]) > indent
                or (LIST_RE.match(lines[j]) and _indent(lines[j]) == indent)
            ):
                i = j
                continue
            break
        match = LIST_RE.match(line)
        ind = _indent(line)
        if match and ind == indent:
            if match.group(2)[0].isdigit() != ordered:
                break
            items.append([_inline_markup(match.group(3).strip())])
            i += 1
        elif ind > indent and items:
            if match:
                sub, i = _parse_list(lines, i)
                items[-1].append(sub)
            elif line.strip().startswith("```"):
                j = i + 1
                while j < len(lines) and not lines[j].strip().startswith("```"):
                    j += 1
                code = textwrap.dedent("\n".join(lines[i + 1 : j]))
                items[-1].append(
                    f'<pre class="pyk-pre"><code>{html.escape(code)}</code></pre>'
                )
                i = j + 1
            else:
                items[-1].append("<br>" + _inline_markup(line.strip()))
                i += 1
        else:
            break
    tag = "ol" if ordered else "ul"
    start_attr = f' start="{start}"' if ordered and start != 1 else ""
    body = "".join(f"<li>{''.join(parts)}</li>" for parts in items)
    return f"<{tag}{start_attr}>{body}</{tag}>", i


def _markdown_to_html(text: str) -> str:
    if not text:
        return ""
    lines = [line.rstrip() for line in text.replace("\r\n", "\n").split("\n")]
    blocks: List[str] = []
    i = 0

    def starts_block(line: str) -> bool:
        stripped = line.strip()
        return bool(
            LIST_RE.match(line) or stripped.startswith("```") or stripped == "["
        )

    while i < len(lines):
        stripped = lines[i].strip()
        if not stripped:
            i += 1
            continue
        if stripped.startswith("```"):
            j = i + 1
            while j < len(lines) and not lines[j].strip().startswith("```"):
                j += 1
            code = "\n".join(lines[i + 1 : j])
            blocks.append(
                f'<pre class="pyk-pre"><code>{html.escape(code)}</code></pre>'
            )
            i = j + 1
            continue
        if stripped == "[":
            j = i + 1
            while j < len(lines) and lines[j].strip() != "]" and j - i < 12:
                j += 1
            if j < len(lines) and lines[j].strip() == "]":
                formula = "\n".join(line.strip() for line in lines[i + 1 : j])
                blocks.append(f'<pre class="pyk-pre">{html.escape(formula)}</pre>')
                i = j + 1
                continue
        if LIST_RE.match(lines[i]):
            block, i = _parse_list(lines, i)
            blocks.append(block)
            continue
        paragraph = [_inline_markup(stripped)]
        i += 1
        while i < len(lines) and lines[i].strip() and not starts_block(lines[i]):
            paragraph.append(_inline_markup(lines[i].strip()))
            i += 1
        blocks.append("<p>" + "<br>".join(paragraph) + "</p>")
    return "\n".join(blocks)


def _plain_text(text: str) -> str:
    text = re.sub(r"```.*?```", " ", text or "", flags=re.S)
    text = _latex_to_text(text)
    text = re.sub(r"(?m)^\s*\[\s*$.*?^\s*\]\s*$", " ", text, flags=re.S)
    text = re.sub(r"(?m)^\s*([*-]|\d+[.)])\s+", "", text)
    text = text.replace("`", "").replace("**", "")
    text = re.sub(r"(?<!\w)\*(\S[^*]*?)\*", r"\1", text)
    return re.sub(r"\s+", " ", text).strip()


def _truncate(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    cut = text[: limit - 1].rsplit(" ", 1)[0].rstrip(" ,;:–-")
    return cut + "…"


def _first_sentences(text: str, limit: int) -> str:
    sentences = re.split(r"(?<=[.!?:])\s+", text)
    out = ""
    for sentence in sentences:
        if out and len(out) + len(sentence) + 1 > limit:
            break
        out = f"{out} {sentence}".strip()
        if len(out) >= limit * 0.6:
            break
    out = re.sub(r":$", ".", out)
    return _truncate(out, limit)


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", text.lower()).strip("_")
    return slug or "task"


def _difficulty(exercise: Dict) -> Tuple[str, int]:
    level = exercise.get("difficulty")
    level = level if isinstance(level, int) else 0
    display = exercise.get("difficulty_display") or ("★" * level or "?")
    return display, level


def _chapter_name(title: str) -> str:
    return re.sub(r"^Rozdział(\s+\d+)?\s*:\s*", "", title.strip()) or title.strip()


def _theory_links(key: str) -> List[Tuple[str, str]]:
    links = []
    for rel_path, label, anchor in THEORY.get(key, []):
        article = ARTICLES_DIR / rel_path
        if not article.exists():
            print(f"warning: theory article missing: {article}")
            continue
        href = f"articles/kurs_podstaw_pythona/{rel_path}"
        if anchor and f'id="{anchor}"' in article.read_text(encoding="utf-8"):
            href += f"#{anchor}"
        links.append((href, label))
    return links


def _starter_code(task: Task) -> str:
    if task.starter_template.strip():
        return (
            f"# Zadanie {task.label}: {task.title}\n"
            + task.starter_template.rstrip()
            + "\n"
        )
    lines = [f"# Zadanie {task.label}: {task.title}"]
    if any((t.get("input") or "").strip() for t in task.tests + task.examples):
        lines.append("# Wczytaj dane, np.: a = int(input())")
    lines.append("# Wypisz wynik: print(...)")
    return "\n".join(lines) + "\n\n"


TASK_ID_RE = re.compile(r"^ZAD-\d{2}[A-Z]?$")
TEXT_FIELDS = (
    "id",
    "slug",
    "title",
    "description",
    "input",
    "output",
    "constraints",
    "notes",
)


def _check_files(where: str, files: Any, allow_none: bool, problems: List[str]) -> None:
    if not isinstance(files, dict):
        problems.append(f"{where}: must be an object")
        return
    for path, content in files.items():
        if (
            not isinstance(path, str)
            or not path
            or path.startswith("/")
            or ".." in path.split("/")
        ):
            problems.append(f"{where}: invalid relative path {path!r}")
        ok = isinstance(content, str) or (allow_none and content is None)
        if isinstance(content, dict):
            ok = isinstance(content.get("repeat"), str) and isinstance(
                content.get("times"), int
            )
        if not ok:
            problems.append(f"{where}: invalid content for {path!r}")


def _check_cases(where: str, cases: Any, problems: List[str]) -> None:
    if not isinstance(cases, list):
        problems.append(f"{where}: must be a list")
        return
    for n, case in enumerate(cases, start=1):
        label = f"{where}[{n}]"
        if not isinstance(case, dict):
            problems.append(f"{label}: must be an object")
            continue
        for key in ("input", "output"):
            if not isinstance(case.get(key), str):
                problems.append(f"{label}: '{key}' must be a string")
        if "files" in case:
            _check_files(f"{label}.files", case["files"], False, problems)
        if "expected_files" in case:
            _check_files(
                f"{label}.expected_files", case["expected_files"], True, problems
            )


def validate_chapters(chapters: Dict[str, Dict[str, Any]]) -> List[str]:
    problems: List[str] = []
    slugs: Dict[str, str] = {}
    if not chapters:
        problems.append("snapshot contains no chapters")
    for key, data in chapters.items():
        if key not in THEORY:
            problems.append(f"{key}: add theory links for this chapter to THEORY")
        exercises = data.get("exercises") if isinstance(data, dict) else None
        if not isinstance(exercises, list) or not exercises:
            problems.append(f"{key}: no exercises")
            continue
        for exercise in exercises:
            where = f"{key}/{exercise.get('id', '?')}"
            for name in TEXT_FIELDS:
                if not isinstance(exercise.get(name), str):
                    problems.append(f"{where}: '{name}' must be a string")
            if not TASK_ID_RE.match(str(exercise.get("id", ""))):
                problems.append(f"{where}: invalid id")
            if not str(exercise.get("title", "")).strip():
                problems.append(f"{where}: empty title")
            if not str(exercise.get("description", "")).strip():
                problems.append(f"{where}: empty description")
            if exercise.get("difficulty") not in (1, 2, 3):
                problems.append(f"{where}: difficulty must be 1, 2 or 3")
            if not isinstance(exercise.get("tags"), list):
                problems.append(f"{where}: 'tags' must be a list")
            if not isinstance(exercise.get("starter_code", ""), str):
                problems.append(f"{where}: 'starter_code' must be a string")
            _check_cases(f"{where}.examples", exercise.get("examples"), problems)
            _check_cases(f"{where}.testcases", exercise.get("testcases"), problems)
            slug = _slugify(str(exercise.get("slug") or ""))
            if slug in slugs:
                problems.append(f"{where}: slug {slug!r} already used by {slugs[slug]}")
            slugs[slug] = where
    return problems


def is_extra(key: str) -> bool:
    return (EXTRA_DIR / "chapters" / f"{key}.json").exists()


def read_snapshot() -> Dict[str, Dict[str, Any]]:
    paths = [
        *CHAPTERS_DIR.glob("*.json"),
        *(EXTRA_DIR / "chapters").glob("*.json"),
    ]
    names = [path.stem for path in paths]
    if len(names) != len(set(names)):
        raise SystemExit("A chapter exists both upstream and in course_data/extra")
    chapters = {
        path.stem: json.loads(path.read_text(encoding="utf-8"))
        for path in sorted(paths, key=lambda path: path.stem)
    }
    problems = validate_chapters(chapters)
    if problems:
        raise SystemExit("Invalid task snapshot:\n  " + "\n  ".join(problems))
    return chapters


def read_source() -> Dict[str, Any]:
    source = json.loads(SOURCE_FILE.read_text(encoding="utf-8"))
    if source.get("dirty"):
        print(
            "warning: task snapshot was synced from a checkout with uncommitted changes"
        )
    return source


def _case(raw: Dict[str, Any], expected_key: str) -> Dict[str, Any]:
    case = {"input": raw.get("input", ""), expected_key: raw.get("output", "")}
    for key in ("files", "expected_files"):
        if key in raw:
            case[key] = raw[key]
    return case


def load_chapters() -> List[Chapter]:
    chapters: List[Chapter] = []
    for number, (key, data) in enumerate(read_snapshot().items(), start=1):
        name = _chapter_name(data.get("chapter_title", "") or key)
        chapter = Chapter(
            number=number,
            key=key,
            title=f"Rozdział {number}: {name}",
            name=name,
            description=_markdown_to_html(data.get("chapter_description", "").strip()),
            theory=_theory_links(key),
        )
        for index, exercise in enumerate(data.get("exercises", []), start=1):
            description = (exercise.get("description") or "").strip()
            plain = _plain_text(description)
            if not plain:
                parts = [
                    f"{label} {_plain_text(exercise.get(key) or '').rstrip('.')}."
                    for key, label in (("input", "Wejście:"), ("output", "Wyjście:"))
                    if (exercise.get(key) or "").strip()
                ]
                plain = " ".join(parts)
            display, level = _difficulty(exercise)
            task = Task(
                slug=_slugify(
                    exercise.get("slug")
                    or exercise.get("id")
                    or exercise.get("title")
                    or ""
                ),
                title=(exercise.get("title") or "").strip(),
                difficulty=display,
                level=level,
                tags=[str(tag) for tag in exercise.get("tags") or []],
                summary=_first_sentences(plain, 120),
                plain=plain,
                statement=_markdown_to_html(description),
                input_format=_markdown_to_html((exercise.get("input") or "").strip()),
                output_format=_markdown_to_html((exercise.get("output") or "").strip()),
                constraints=_markdown_to_html(
                    (exercise.get("constraints") or "").strip()
                ),
                notes=_markdown_to_html((exercise.get("notes") or "").strip()),
                examples=[
                    {
                        **_case(ex, "output"),
                        "explanation": _markdown_to_html(
                            (ex.get("explanation") or "").strip()
                        ),
                    }
                    for ex in exercise.get("examples") or []
                ],
                tests=[_case(tc, "expected") for tc in exercise.get("testcases") or []],
                starter_template=exercise.get("starter_code") or "",
                task_id=exercise.get("id") or "",
                chapter=chapter,
                number=index,
            )
            task.starter_code = _starter_code(task)
            chapter.tasks.append(task)
        chapters.append(chapter)
    return chapters


def _e(text: str) -> str:
    return html.escape(text or "", quote=True)


def _plural(n: int, one: str, few: str, many: str) -> str:
    if n == 1:
        return one
    if 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14:
        return few
    return many


def _json_script(data: Dict) -> str:
    payload = json.dumps(data, ensure_ascii=False)
    payload = payload.replace("</", "<\\/").replace("<!--", "<\\!--")
    return f'<script type="application/json" id="pyk-data">{payload}</script>'


def _io_block(label: str, text: str) -> str:
    text = (text or "").rstrip("\n")
    if not text.strip():
        return f'<div class="pyk-io"><div class="pyk-io-label">{label}</div><pre class="pyk-pre is-empty">(brak)</pre></div>'
    return f'<div class="pyk-io"><div class="pyk-io-label">{label}</div><pre class="pyk-pre">{_e(text)}</pre></div>'


def _file_content(spec: Any) -> str:
    if isinstance(spec, dict):
        size = len(str(spec.get("repeat", "")).encode("utf-8")) * int(
            spec.get("times", 0)
        )
        return f"({size} B)"
    return str(spec)


def _files_block(label: str, files: Dict[str, Any], expected: bool = False) -> str:
    if not files:
        return f'<div class="pyk-io pyk-files"><div class="pyk-io-label">{label}</div><p class="pyk-note">(pusty katalog)</p></div>'
    items = []
    for path, spec in sorted(files.items()):
        if path.endswith("/"):
            body = '<span class="pyk-file-meta">(katalog)</span>'
        elif spec is None:
            body = '<span class="pyk-file-meta">(usunięty)</span>'
        elif isinstance(spec, dict):
            body = f'<span class="pyk-file-meta">{_e(_file_content(spec))}</span>'
        elif not str(spec).strip():
            body = '<span class="pyk-file-meta">(pusty plik)</span>'
        else:
            body = f'<pre class="pyk-pre">{_e(str(spec).rstrip(chr(10)))}</pre>'
        items.append(f"<li><code>{_e(path)}</code>{body}</li>")
    kind = " pyk-files--expected" if expected else ""
    return f'<div class="pyk-io pyk-files{kind}"><div class="pyk-io-label">{label}</div><ul class="pyk-file-list">{"".join(items)}</ul></div>'


def _uses_math(task: Task) -> bool:
    chapter_description = task.chapter.description if task.chapter else ""
    return any(
        "pyk-math" in part
        for part in (
            task.statement,
            task.input_format,
            task.output_format,
            task.constraints,
            task.notes,
            chapter_description,
        )
    ) or any("pyk-math" in ex.get("explanation", "") for ex in task.examples)


def load_solutions() -> Dict[str, str]:
    """Reference programs by task slug, without the task text they repeat at the top."""
    solutions = {}
    paths = [
        *SOLUTIONS_DATA.glob("*.json"),
        *(EXTRA_DIR / "solutions").glob("*.json"),
    ]
    for path in sorted(paths, key=lambda path: path.stem):
        for task_id, code in json.loads(path.read_text(encoding="utf-8")).items():
            solutions[f"{path.stem}_{task_id.lower().replace('-', '_')}"] = (
                strip_docstring(code)
            )
    return solutions


def strip_docstring(code: str) -> str:
    body = ast.parse(code).body
    if body and ast.get_docstring(ast.parse(code)) is not None:
        code = "\n".join(code.splitlines()[body[0].end_lineno :])
    return code.strip("\n") + "\n"


def _harness_version() -> str:
    return (
        hashlib.sha256(HARNESS_FILE.read_bytes()).hexdigest()[:10]
        if HARNESS_FILE.exists()
        else "dev"
    )


def _source_links(task: Task, commit: str) -> str:
    chapter = task.chapter
    title = f"[{chapter.key}/{task.task_id}] {task.title}" if chapter else task.title
    if chapter and is_extra(chapter.key):
        issue = (
            f"{SITE_REPOSITORY_URL}/issues/new?title={html.escape(_url_quote(title))}"
        )
        return (
            '<p class="pyk-source pyk-note">'
            f'<a href="{issue}" rel="noopener" target="_blank">Zgłoś błąd w treści lub testach</a>.</p>'
        )
    ref = commit or "master"
    source = (
        f"{REPOSITORY_URL}/blob/{ref}/zbior_zadan/{chapter.key}.md"
        if chapter
        else REPOSITORY_URL
    )
    issue = f"{REPOSITORY_URL}/issues/new?title={html.escape(_url_quote(title))}"
    return (
        '<p class="pyk-source pyk-note">Zadanie pochodzi z otwartego zbioru '
        f'<a href="{source}" rel="noopener" target="_blank">Nauka-Programowania</a> '
        "(z rozwiązaniami wzorcowymi). "
        f'<a href="{issue}" rel="noopener" target="_blank">Zgłoś błąd w treści lub testach</a>.</p>'
    )


def _url_quote(text: str) -> str:
    from urllib.parse import quote

    return quote(text, safe="")


def _description(task: Task) -> str:
    base = task.plain or task.title
    if len(base) < 90:
        base = base.rstrip(" :")
        base = f"{base if base.endswith(('.', '!', '?')) else base + '.'} Rozwiąż zadanie w Pythonie online i sprawdź je automatycznymi testami."
    return _truncate(
        f"{task.title}: {base}" if task.title not in base else base, DESCRIPTION_LENGTH
    )


def _page_title(task: Task) -> str:
    """Drops the course name, then the number, when search results would cut the title."""
    numbered = f"{task.title} – zadanie {task.label}"
    for title in (f"{numbered} | {COURSE_NAME}", f"{numbered} | Python", numbered):
        if len(title) <= 65:
            return title
    return task.title


def render_head(
    title: str,
    description: str,
    canonical: str,
    breadcrumbs: List[Tuple[str, str]],
    math: bool = False,
) -> str:
    crumbs = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": pos, "name": name, "item": url}
            for pos, (name, url) in enumerate(breadcrumbs, start=1)
        ],
    }
    return "\n".join(
        [
            f"<title>{_e(title)}</title>",
            f'    <meta name="description" content="{_e(description)}">',
            f'    <link rel="canonical" href="{canonical}">',
            f'    <meta property="og:title" content="{_e(title)}">',
            f'    <meta property="og:description" content="{_e(description)}">',
            '    <meta property="og:type" content="website">',
            f'    <meta property="og:url" content="{canonical}">',
            '    <meta property="og:locale" content="pl_PL">',
            '    <script type="application/ld+json" id="pyk-breadcrumbs">'
            + json.dumps(crumbs, ensure_ascii=False).replace("</", "<\\/")
            + "</script>",
        ]
        + (
            [f'    <link rel="stylesheet" href="{KATEX}/katex.min.css">']
            if math
            else []
        )
    )


def render_main(
    task: Task,
    *,
    course_href: str,
    judge_src: str,
    prev_task: Optional[Task] = None,
    next_task: Optional[Task] = None,
    position: str = "",
    track: bool = True,
    root: str = "../../../",
    heading: Optional[str] = None,
    commit: str = "",
    solution_href: str = "",
) -> str:
    chapter = task.chapter
    chapter_href = f"{course_href}#{chapter.anchor}" if chapter else course_href

    meta = []
    if position:
        meta.append(f'<span class="pyk-chip">{_e(position)}</span>')
    meta.append(
        f'<span class="pyk-chip pyk-chip--difficulty" title="Trudność: {task.level} z 3">Trudność: '
        f'<span aria-hidden="true">{_e(task.difficulty)}</span><span class="pyk-sr">{task.level} z 3</span></span>'
        if task.level
        else ""
    )
    meta.extend(f'<span class="pyk-chip">{_e(tag)}</span>' for tag in task.tags[:4])
    meta.append(
        '<span class="pyk-chip pyk-chip--solved" id="pyk-solved" hidden>✓ Rozwiązane</span>'
    )

    statement = [f'<h2 id="pyk-statement-title">Treść zadania</h2>']
    statement.append(task.statement or f"<p>{_e(task.title)}.</p>")
    for label, content in (
        ("Dane wejściowe", task.input_format),
        ("Dane wyjściowe", task.output_format),
        ("Ograniczenia", task.constraints),
        ("Uwagi", task.notes),
    ):
        if content:
            statement.append(f"<h2>{label}</h2>\n{content}")
    if task.examples:
        statement.append(
            "<h2>Przykład</h2>" if len(task.examples) == 1 else "<h2>Przykłady</h2>"
        )
        for example in task.examples:
            before = (
                f'<div class="pyk-example pyk-example-files">{_files_block("Pliki przed uruchomieniem", example["files"])}</div>'
                if "files" in example
                else ""
            )
            after = (
                f'<div class="pyk-example pyk-example-files">{_files_block("Pliki po uruchomieniu", example["expected_files"], expected=True)}</div>'
                if "expected_files" in example
                else ""
            )
            statement.append(
                before
                + '<div class="pyk-example">'
                + _io_block("Wejście", example.get("input", ""))
                + _io_block("Wyjście", example.get("output", ""))
                + "</div>"
                + after
                + (
                    f'<div class="pyk-example-note">{example["explanation"]}</div>'
                    if example.get("explanation")
                    else ""
                )
            )
    if chapter and chapter.theory:
        links = "".join(
            f'<li><a href="{root}{href}">{_e(label)}</a></li>'
            for href, label in chapter.theory
        )
        statement.append(
            f'<div class="pyk-theory"><p>Potrzebujesz teorii?</p><ul>{links}</ul></div>'
        )
    if chapter and chapter.description:
        statement.append(
            f'<details class="pyk-details"><summary>Zasady obowiązujące w rozdziale {chapter.number}</summary>{chapter.description}</details>'
        )
    if chapter and task.task_id:
        statement.append(_source_links(task, commit))

    tests_html = []
    for idx, test in enumerate(task.tests):
        files_html = ""
        if "files" in test or "expected_files" in test:
            files_html = '<div class="pyk-test-io pyk-test-files">'
            files_html += _files_block(
                "Pliki przed uruchomieniem", test.get("files") or {}
            )
            if "expected_files" in test:
                files_html += _files_block(
                    "Pliki po uruchomieniu", test["expected_files"], expected=True
                )
            files_html += "</div>"
        tests_html.append(
            f"""<div class="pyk-test" data-index="{idx}" data-state="idle">
                <div class="pyk-test-head"><h3>Test {idx + 1}</h3><span class="pyk-test-state">Nie uruchomiono</span></div>
                <div class="pyk-test-io">{_io_block("Wejście", test["input"])}{_io_block("Oczekiwane wyjście", test["expected"])}</div>
                {files_html}
                <div class="pyk-test-result"></div>
            </div>"""
        )
    if task.tests:
        tests_section = f"""<div class="pyk-card">
                <h2>Testy</h2>
                <p class="pyk-note">Program dostaje „Wejście” przez <code>input()</code> i musi wypisać „Oczekiwane wyjście”. Liczby porównywane są z tolerancją 0,01, a tekst podany w <code>input("…")</code> nie jest sprawdzany.</p>
                <div class="pyk-tests" id="pyk-tests">{"".join(tests_html)}</div>
            </div>"""
        run_label = "Sprawdź rozwiązanie"
        done_button = ""
    else:
        tests_section = """<div class="pyk-card">
                <h2>Testy</h2>
                <p class="pyk-note">To zadanie nie ma testów automatycznych (to projekt interaktywny). Uruchom program z własnymi danymi poniżej, a gdy działa, oznacz zadanie jako ukończone.</p>
            </div>"""
        run_label = "Uruchom program"
        done_button = '<button type="button" class="pyk-btn" id="pyk-mark-done">Oznacz jako ukończone</button>'

    solution_section = (
        f"""<details class="pyk-card pyk-custom pyk-solution" id="pyk-solution" data-src="{solution_href}">
                    <summary>Rozwiązanie wzorcowe</summary>
                    <p class="pyk-note" id="pyk-solution-note">Najwięcej nauczy Cię własna próba. Jeśli utkniesz, zobacz jedno z możliwych rozwiązań, a potem napisz je jeszcze raz z pamięci.</p>
                    <button type="button" class="pyk-btn" id="pyk-solution-show">Pokaż rozwiązanie</button>
                    <pre class="pyk-pre pyk-solution-code" id="pyk-solution-code" tabindex="0" hidden><code class="language-python"></code></pre>
                </details>"""
        if solution_href
        else ""
    )

    sample_input = (task.examples or task.tests or [{"input": ""}])[0].get("input", "")

    pager = []
    if prev_task:
        pager.append(
            f'<a class="pyk-pager-prev" href="{prev_task.slug}.html" rel="prev"><small>← Poprzednie zadanie {prev_task.label}</small><span>{_e(prev_task.title)}</span></a>'
        )
    if next_task:
        pager.append(
            f'<a class="pyk-pager-next" href="{next_task.slug}.html" rel="next"><small>Następne zadanie {next_task.label} →</small><span>{_e(next_task.title)}</span></a>'
        )
    pager.append(
        f'<a class="pyk-pager-up" href="{chapter_href}"><small>Lista zadań</small><span>{_e(chapter.title if chapter else COURSE_NAME)}</span></a>'
    )

    crumbs = [f'<li><a href="{course_href}">{COURSE_NAME}</a></li>']
    if chapter:
        crumbs.append(
            f'<li><a href="{chapter_href}">Rozdział {chapter.number}</a></li>'
        )
    crumbs.append(
        f'<li aria-current="page">{"Zadanie " + task.label if task.label else _e(task.title)}</li>'
    )

    sample_files = next(
        (c["files"] for c in task.examples + task.tests if "files" in c), None
    )
    data = {
        "slug": task.slug,
        "tests": task.tests,
        "starter": task.starter_code,
        "track": track,
        "harness": _harness_version(),
        "progress": {"version": PROGRESS_VERSION, "reset": PROGRESS_RESET},
        "sample_files": sample_files,
        "next": (
            {"href": f"{next_task.slug}.html", "title": next_task.title}
            if next_task
            else None
        ),
    }

    return f"""<main class="pyk" id="pyk-main">
        <div class="pyk-breadcrumbs" role="navigation" aria-label="Ścieżka nawigacji"><ol>{"".join(crumbs)}</ol></div>
        <div class="pyk-header">
            <h1>{_e(heading or task.title)}</h1>
            <div class="pyk-meta">{"".join(meta)}</div>
        </div>
        <div class="pyk-layout">
            <section class="pyk-card pyk-statement" aria-labelledby="pyk-statement-title">
                {"".join(statement)}
            </section>
            <section class="pyk-workspace" aria-label="Rozwiązanie">
                <div class="pyk-card">
                    <div class="pyk-editor-head">
                        <label for="pyk-code">Twój kod w Pythonie</label>
                        <p class="pyk-note" id="pyk-restored" hidden>Przywrócono Twój zapisany kod.</p>
                    </div>
                    <div class="pyk-editor">
                        <div class="pyk-gutter-wrap" aria-hidden="true"><div class="pyk-gutter" id="pyk-gutter"></div></div>
                        <div class="pyk-code-area">
                            <pre aria-hidden="true"><code id="pyk-highlight" class="language-python"></code></pre>
                            <textarea id="pyk-code" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-describedby="pyk-editor-help">{_e(task.starter_code)}</textarea>
                        </div>
                    </div>
                    <div class="pyk-controls">
                        <button type="button" class="pyk-btn pyk-btn--primary" id="pyk-run"><span class="pyk-spinner" aria-hidden="true"></span>{run_label} <kbd id="pyk-shortcut">Ctrl+Enter</kbd></button>
                        <button type="button" class="pyk-btn" id="pyk-reset">Przywróć kod startowy</button>
                        {done_button}
                        <p class="pyk-status" id="pyk-status" role="status">Python uruchomi się w przeglądarce przy pierwszym teście.</p>
                    </div>
                    <p class="pyk-note" id="pyk-editor-help">Kod zapisuje się automatycznie w tej przeglądarce. Tab wstawia wcięcie; aby opuścić edytor klawiaturą, naciśnij Esc, a potem Tab.</p>
                </div>
                <div class="pyk-summary" id="pyk-summary" aria-live="polite" hidden></div>
                {tests_section}
                {solution_section}
                <details class="pyk-card pyk-custom"{" open" if not task.tests else ""}>
                    <summary>Uruchom z własnymi danymi</summary>
                    <label for="pyk-stdin">Dane wejściowe (to, co program odczyta przez <code>input()</code>)</label>
                    <textarea id="pyk-stdin" spellcheck="false" autocapitalize="off" autocomplete="off" rows="4">{_e(sample_input)}</textarea>
                    <button type="button" class="pyk-btn" id="pyk-run-custom"><span class="pyk-spinner" aria-hidden="true"></span>Uruchom program</button>
                    <div class="pyk-custom-output" id="pyk-custom-output" aria-live="polite"></div>
                </details>
            </section>
        </div>
        <div class="pyk-pager" role="navigation" aria-label="Nawigacja między zadaniami">{"".join(pager)}</div>
        {_json_script(data)}
        {_math_scripts() if _uses_math(task) else ""}
        <script src="{PRISM}/prism.min.js" data-manual defer></script>
        <script src="{PRISM}/components/prism-python.min.js" defer></script>
        <script src="{judge_src}" defer></script>
    </main>"""


def _math_scripts() -> str:
    return (
        f'<script src="{KATEX}/katex.min.js" defer></script>'
        f'<script src="{KATEX}/contrib/auto-render.min.js" defer></script>'
    )


HEAD_RE = re.compile(r"<!-- PYK:HEAD:START -->.*?<!-- PYK:HEAD:END -->", re.S)
MAIN_RE = re.compile(r"<!-- PYK:MAIN:START -->.*?<!-- PYK:MAIN:END -->", re.S)
STALE_HEAD_TAGS = [
    re.compile(r"\s*<title>.*?</title>", re.S),
    re.compile(r'\s*<meta\b[^>]*\bname="description"[^>]*>'),
    re.compile(r'\s*<link\b[^>]*\brel="canonical"[^>]*>'),
    re.compile(r'\s*<meta\b[^>]*\bproperty="og:[^"]*"[^>]*>'),
    re.compile(r'\s*<meta\b[^>]*\bname="twitter:[^"]*"[^>]*>'),
    re.compile(r"\s*<script\b[^>]*application/ld\+json[^>]*>.*?</script>", re.S),
]


def fill_template(template: str, head: str, main: str) -> str:
    if "<!-- PYK:MAIN:START -->" not in template and '<main class="pyk"' in template:
        template = template.replace(
            '<main class="pyk"', '<!-- PYK:MAIN:START -->\n    <main class="pyk"', 1
        )
    if not HEAD_RE.search(template) or not MAIN_RE.search(template):
        raise ValueError("Runner template is missing PYK:HEAD / PYK:MAIN markers")
    page = HEAD_RE.sub(
        "<!-- PYK:HEAD:START --><!-- PYK:HEAD:END -->", template, count=1
    )
    head_end = page.index("</head>")
    head_html, rest = page[:head_end], page[head_end:]

    for pattern in STALE_HEAD_TAGS:
        head_html = pattern.sub("", head_html)
    page = head_html + rest
    page = page.replace(
        "<!-- PYK:HEAD:START --><!-- PYK:HEAD:END -->",
        f"<!-- PYK:HEAD:START -->\n    {head}\n    <!-- PYK:HEAD:END -->",
        1,
    )
    return MAIN_RE.sub(
        lambda _: f"<!-- PYK:MAIN:START -->\n    {main}\n    <!-- PYK:MAIN:END -->",
        page,
        count=1,
    )


def build_task_page(
    task: Task,
    template: str,
    prev_task: Optional[Task],
    next_task: Optional[Task],
    commit: str = "",
    solution_href: str = "",
) -> str:
    chapter = task.chapter
    canonical = f"{SITE_URL}courses/kurs_podstaw_pythona/tasks/{task.slug}"
    course_url = f"{SITE_URL}courses/kurs_podstaw_pythona/"
    head = render_head(
        _page_title(task),
        _description(task),
        canonical,
        [
            (COURSE_NAME, course_url),
            (chapter.title, f"{course_url}#{chapter.anchor}"),
            (task.title, canonical),
        ],
        math=_uses_math(task),
    )
    main = render_main(
        task,
        course_href="../index.html",
        judge_src="../../python_intro/runner/judge.js",
        prev_task=prev_task,
        next_task=next_task,
        position=f"Zadanie {task.number} z {len(chapter.tasks)} · rozdział {chapter.number}",
        commit=commit,
        solution_href=solution_href,
    )
    return fill_template(template, head, main)


def demo_task() -> Task:
    tests = [
        {"input": "3\n1 2 3\n", "expected": "6"},
        {"input": "2\n100 100\n", "expected": "200"},
        {"input": "1\n42\n", "expected": "42"},
        {"input": "3\n-1 -2 -3\n", "expected": "-6"},
        {"input": "1\n-5\n", "expected": "-5"},
        {"input": "5\n0 0 0 0 0\n", "expected": "0"},
        {"input": "4\n10 20 30 40\n", "expected": "100"},
    ]
    return Task(
        slug="demo_suma_liczb",
        title="Suma liczb",
        difficulty="★☆☆",
        level=1,
        tags=["demo"],
        summary="",
        plain="",
        statement="<p>Wczytaj liczbę <code>n</code>, a w kolejnej linii <code>n</code> liczb całkowitych oddzielonych spacjami. Wypisz ich sumę.</p>",
        input_format="",
        output_format="",
        constraints="",
        notes="",
        examples=[{"input": "3\n1 2 3", "output": "6"}],
        tests=tests,
        starter_code="n = int(input())\nliczby = input().split()\n# Uzupełnij rozwiązanie i wypisz sumę.\n",
    )


def build_template_demo(template: str) -> str:
    demo = demo_task()
    canonical = f"{SITE_URL}courses/python_intro/runner/"
    head = render_head(
        "Środowisko zadań Pythona – demo | Kurs Podstaw Pythona",
        "Demo środowiska do zadań z Pythona: kod uruchamia się w przeglądarce (Pyodide) i jest automatycznie sprawdzany testami.",
        canonical,
        [
            (COURSE_NAME, f"{SITE_URL}courses/kurs_podstaw_pythona/"),
            ("Środowisko zadań", canonical),
        ],
    )
    main = render_main(
        demo,
        course_href="../../kurs_podstaw_pythona/index.html",
        judge_src="judge.js",
        track=False,
        heading="Środowisko zadań Pythona",
        position="Demo: kod uruchamia się w przeglądarce (Pyodide)",
    )
    return fill_template(template, head, main)


def _task_card(task: Task, summary: bool = True) -> str:
    text = (
        f'<span class="pyk-task-summary">{_e(task.summary)}</span>' if summary else ""
    )
    return (
        f'<li><a class="pyk-task-card" data-slug="{task.slug}" data-level="{task.level}" data-tags="{_e(" ".join(task.tags))}" href="./tasks/{task.slug}.html">'
        f'<span class="pyk-task-num">{task.label}</span>'
        f'<span class="pyk-task-title">{_e(task.title)}</span>'
        f"{text}"
        f'<span class="pyk-task-meta">Trudność: {_e(task.difficulty)}</span></a></li>'
    )


def _progress_data() -> str:
    return _e(json.dumps({"version": PROGRESS_VERSION, "reset": PROGRESS_RESET}))


def _progress_block(text: str, first: Task, label: str) -> str:
    return f"""<div class="pyk-progress">
                        <a class="pyk-btn pyk-btn--primary" id="pyk-continue" href="./tasks/{first.slug}.html">{label}</a>
                        <p class="pyk-progress-text" id="pyk-progress-text">{text}</p>
                        <div class="pyk-progress-bar" id="pyk-progress-bar" aria-hidden="true" hidden><span id="pyk-progress-fill"></span></div>
                    </div>"""


def render_course_tasks(chapters: List[Chapter], commit: str = "") -> str:
    total = sum(len(ch.tasks) for ch in chapters)
    sections = []
    for ch in chapters:
        count = len(ch.tasks)
        theory = ""
        if ch.theory:
            theory = (
                '<p class="pyk-note">Teoria: '
                + ", ".join(
                    f'<a href="../../{href}">{_e(label)}</a>'
                    for href, label in ch.theory
                )
                + "</p>"
            )
        details = (
            f'<details class="pyk-details"><summary>Wprowadzenie i zasady rozdziału</summary>{_static_math(ch.description)}</details>'
            if ch.description
            else ""
        )
        sections.append(
            f"""<details class="pyk-chapter" id="{ch.anchor}" data-chapter="{ch.number}"{" open" if ch is chapters[0] else ""}>
                    <summary><span class="pyk-chapter-num">{ch.number}</span><h3 id="{ch.anchor}-title">{_e(ch.name)}</h3><span class="pyk-toc-count">{count} {_plural(count, "zadanie", "zadania", "zadań")}</span></summary>
                    {theory}
                    {details}
                    <ol class="pyk-task-grid">{"".join(_task_card(task) for task in ch.tasks)}</ol>
                </details>"""
        )
    return f"""<div class="pyk pyk-index" id="pyk-course" data-progress="{_progress_data()}">
                    {_progress_block(f"{total} zadań w {len(chapters)} rozdziałach. Postęp zapisuje się na tym urządzeniu.", chapters[0].tasks[0], "Zacznij od zadania 1.1")}
                    <form class="pyk-filter" id="pyk-filter" role="search" aria-label="Szukaj zadań" hidden>
                        <label class="pyk-filter-query">Szukaj zadania <input type="search" id="pyk-filter-text" autocomplete="off" placeholder="np. palindrom, sortowanie, słownik"></label>
                        <label>Trudność <select id="pyk-filter-level"><option value="">każda</option><option value="1">łatwe</option><option value="2">średnie</option><option value="3">trudne</option></select></label>
                        <label class="pyk-filter-check"><input type="checkbox" id="pyk-filter-unsolved"> tylko nierozwiązane</label>
                        <button type="reset" class="pyk-btn">Wyczyść</button>
                        <p class="pyk-note" id="pyk-filter-status" role="status"></p>
                    </form>
                    <details class="pyk-card pyk-set" id="zestaw-dla-klasy" hidden>
                        <summary>Ułóż zestaw dla klasy</summary>
                        <p>Zaznacz zadania na liście, nazwij zestaw i wyślij uczniom link. Nikt nie potrzebuje konta. Postęp zapisuje się na urządzeniu ucznia, dlatego na końcu uczeń kopiuje swój wynik i sam Ci go wysyła.</p>
                        <div class="pyk-set-form">
                            <label>Nazwa zestawu <input type="text" id="pyk-set-name" maxlength="80" autocomplete="off" placeholder="np. Pętle, klasa 2b"></label>
                            <button type="button" class="pyk-btn pyk-btn--primary" id="pyk-set-copy" disabled>Kopiuj link</button>
                            <a class="pyk-btn" id="pyk-set-open" hidden>Zobacz zestaw</a>
                            <button type="button" class="pyk-btn" id="pyk-set-clear" hidden>Odznacz wszystko</button>
                        </div>
                        <p class="pyk-note" id="pyk-set-status" role="status">Nie zaznaczono żadnych zadań.</p>
                        <input class="pyk-set-link" type="text" id="pyk-set-link" readonly aria-label="Link do zestawu" hidden>
                    </details>
                    <div class="pyk-chapters">{"".join(sections)}</div>
                    <p class="pyk-note pyk-source">Zadania z rozdziałów 1–25 pochodzą z otwartego zbioru <a href="{REPOSITORY_URL}/tree/{commit or "master"}" rel="noopener" target="_blank">Nauka-Programowania</a> na GitHubie. Znajdziesz tam też rozwiązania w innych językach.</p>
                    <script src="../python_intro/runner/class-set.js" defer></script>
                    <script src="../python_intro/runner/course-index.js" defer></script>
                </div>"""


def load_matura() -> Dict[str, Any]:
    return json.loads(MATURA_FILE.read_text(encoding="utf-8"))


def build_matura_page(chapters: List[Chapter], template: str) -> str:
    """The course tasks that practise the exam's algorithm topics, topic by topic."""
    data = load_matura()
    tasks = {task.slug: task for chapter in chapters for task in chapter.tasks}
    groups = []
    ordered = []
    for group in data["groups"]:
        topics = []
        for topic in group["topics"]:
            found = [tasks[slug] for slug in topic["tasks"]]
            ordered.extend(found)
            topics.append(
                f'<div class="pyk-topic"><h3>{_e(topic["name"])}</h3>'
                f'<ol class="pyk-task-grid">{"".join(_task_card(task, summary=False) for task in found)}</ol></div>'
            )
        groups.append(
            f'<section class="pyk-topic-group"><h2>{_e(group["title"])}</h2>{"".join(topics)}</section>'
        )
    count = len(ordered)
    gaps = (
        f'<p>Kurs nie ma jeszcze zadań na te tematy z podstawy programowej: {_e(", ".join(data["gaps"]))}. Poćwicz je osobno.</p>'
        if data["gaps"]
        else ""
    )
    sources = "".join(
        f'<li><a href="{source["href"]}" rel="noopener" target="_blank">{_e(source["label"])}</a></li>'
        for source in data["sources"]
    )
    canonical = f"{SITE_URL}courses/kurs_podstaw_pythona/matura"
    head = render_head(
        "Matura z informatyki w Pythonie: zadania online z testami",
        "Zadania z Pythona ułożone według algorytmów z podstawy programowej: liczby pierwsze, NWD, systemy liczbowe, sortowanie, rekurencja i teksty.",
        canonical,
        [
            (COURSE_NAME, f"{SITE_URL}courses/kurs_podstaw_pythona/"),
            ("Matura z informatyki", canonical),
        ],
    )
    main = f"""<main class="pyk pyk-index pyk-matura" id="pyk-main" data-progress="{_progress_data()}">
        <div class="pyk-breadcrumbs" role="navigation" aria-label="Ścieżka nawigacji"><ol><li><a href="./index.html">{COURSE_NAME}</a></li><li aria-current="page">Matura z informatyki</li></ol></div>
        <div class="pyk-header">
            <h1>Matura z informatyki w Pythonie</h1>
            <p class="pyk-lead">Zadania z kursu ułożone według algorytmów, których wymaga podstawa programowa. Rozwiązujesz je w przeglądarce, a testy od razu sprawdzają wynik.</p>
        </div>
        {_progress_block(f"{count} {_plural(count, 'zadanie', 'zadania', 'zadań')}. Postęp jest wspólny z całym kursem.", ordered[0], "Zacznij od pierwszego zadania")}
        {"".join(groups)}
        <section class="pyk-topic-group pyk-prose">
            <h2>Czego tu nie ma</h2>
            {gaps}<p>Matura sprawdza też arkusz kalkulacyjny, bazy danych i analizę gotowych algorytmów na papierze. Tego kurs programowania nie zastąpi, więc rozwiązuj także arkusze CKE.</p>
        </section>
        <section class="pyk-topic-group pyk-prose">
            <h2>Jak wygląda egzamin</h2>
            <ul>
                <li>Egzamin na poziomie rozszerzonym trwa 210 minut. Można zdobyć 50 punktów, z czego do około 60% za analizę algorytmów i programowanie.</li>
                <li>W 2027 roku można pisać w Pythonie 3.10 lub nowszym, w edytorze IDLE lub PyCharm. Na liście są też C/C++ i Java.</li>
                <li>Dane do zadań praktycznych są często w pliku tekstowym, a odpowiedź zapisuje się w pliku lub w arkuszu. Oddaj też plik z programem: bez niego takie zadanie nie będzie ocenione.</li>
                <li>W tym kursie większość zadań czyta dane przez <code>input()</code>. Czytanie z pliku ćwiczą <a href="./index.html#rozdzial-20">rozdział 20</a> i trzy ostatnie zadania <a href="./index.html#rozdzial-26">rozdziału 26</a>.</li>
            </ul>
            <p>Źródła:</p>
            <ul>{sources}</ul>
        </section>
        <script src="../python_intro/runner/course-index.js" defer></script>
    </main>"""
    page = fill_template(template, head, main)
    return page.replace("../../../", "../../")


def update_course_page(chapters: List[Chapter], commit: str = "") -> None:
    page = COURSE_PAGE.read_text(encoding="utf-8")
    pattern = r"<!-- TASKS:START -->.*?<!-- TASKS:END -->"
    replacement = f"<!-- TASKS:START -->\n{render_course_tasks(chapters, commit)}\n<!-- TASKS:END -->"
    COURSE_PAGE.write_text(
        re.sub(pattern, lambda _: replacement, page, flags=re.S), encoding="utf-8"
    )


def main() -> None:
    if not RUNNER_TEMPLATE.exists():
        raise FileNotFoundError(f"Runner template not found: {RUNNER_TEMPLATE}")

    if not HARNESS_FILE.exists():
        raise FileNotFoundError(
            f"Judge harness not found: {HARNESS_FILE} (run sync_course_tasks.py)"
        )

    # Later build steps leave a stray closing tag in the template, one more with every build.
    template = re.sub(
        r"[ \t]*</link>\n?", "", RUNNER_TEMPLATE.read_text(encoding="utf-8")
    )
    commit = read_source().get("commit", "")
    chapters = load_chapters()
    tasks = [task for chapter in chapters for task in chapter.tasks]

    TASKS_DIR.mkdir(parents=True, exist_ok=True)
    SOLUTIONS_DIR.mkdir(parents=True, exist_ok=True)
    solutions = load_solutions()
    for path in SOLUTIONS_DIR.glob("*.txt"):
        path.unlink()
    written = set()
    for idx, task in enumerate(tasks):
        prev_task = tasks[idx - 1] if idx > 0 else None
        next_task = tasks[idx + 1] if idx + 1 < len(tasks) else None
        solution_href = ""
        if task.slug in solutions:
            solution_href = f"../solutions/{task.slug}.txt"
            (SOLUTIONS_DIR / f"{task.slug}.txt").write_text(
                solutions[task.slug], encoding="utf-8"
            )
        page = build_task_page(
            task, template, prev_task, next_task, commit, solution_href
        )
        (TASKS_DIR / f"{task.slug}.html").write_text(page, encoding="utf-8")
        written.add(f"{task.slug}.html")

    removed = [path for path in TASKS_DIR.glob("*.html") if path.name not in written]
    for path in removed:
        path.unlink()

    RUNNER_TEMPLATE.write_text(build_template_demo(template), encoding="utf-8")
    update_course_page(chapters, commit)
    MATURA_PAGE.write_text(build_matura_page(chapters, template), encoding="utf-8")
    suffix = f", removed {len(removed)} stale" if removed else ""
    print(f"Generated {len(tasks)} task pages in {len(chapters)} chapters{suffix}.")


if __name__ == "__main__":
    main()
