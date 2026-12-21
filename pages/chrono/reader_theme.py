"""Publish the localized project pages and apply the project theme to books."""

import json
import os
from html import escape
from pathlib import Path
import re
import subprocess
import tomllib
from urllib.parse import quote

from project_pages import publish


# mdBook 0.5 emits this head section for chapters, print, 404 and the no-JS TOC.
MDBOOK_STYLES = b"<!-- Custom theme stylesheets -->"
READER_LINK = re.compile(rb'<link id="chrono-reader-theme" [^>]*>\n')


def apply_theme(out: Path, stylesheet: str, manifest: dict) -> None:
    for book in manifest["books"]:
        for edition in book["editions"]:
            if not edition["html"]:
                continue
            for page in (out / edition["html"]).rglob("*.html"):
                original = page.read_bytes()
                head, end, body = original.partition(b"</head>")
                if not end or MDBOOK_STYLES not in head:
                    continue
                # A media-only rebuild can revisit pages with the previous setting.
                head = READER_LINK.sub(b"", head)
                if stylesheet:
                    href = quote(os.path.relpath(out / stylesheet, page.parent))
                    head += f'<link id="chrono-reader-theme" rel="stylesheet" media="screen" href="{href}">\n'.encode()
                updated = head + end + body
                if updated != original:
                    page.write_bytes(updated)


# Only replace the generated downloads section. Keep the original edition rows,
# file sizes and URLs inside the disclosure, including release-only downloads.
DOWNLOADS = re.compile(
    r'<div id="downloads" class="downloads"><h2 class="sr-only">(?P<label>.*?)</h2>(?P<rows>.*?)</div>',
    re.DOTALL,
)
READ_LINK = re.compile(r'<a class="btn solid" href="[^"]*" hreflang="([^"]+)">.*?</a>', re.DOTALL)


def book_actions(page: Path, book: dict, languages: list[str]) -> None:
    source = page.read_text(encoding="utf-8")
    section = DOWNLOADS.search(source)
    if section is None:
        return
    links = {m[1]: m[0] for m in READ_LINK.finditer(section["rows"])}
    if not links:
        return
    editions = {ed["lang"]: links[ed["bcp47"]] for ed in book["editions"] if ed["bcp47"] in links}
    first = next(iter(editions.values()))
    buttons = [editions.get(lang, first).replace("<a ", f'<a data-l="{escape(lang)}" ', 1)
               for lang in languages]
    actions = ('<div id="downloads" class="downloads book-actions">' + "".join(buttons)
               + '<details><summary>' + section["label"] + '</summary>'
               + section["rows"] + '</details></div>')
    page.write_text(source[:section.start()] + actions + source[section.end():], encoding="utf-8")


def restyle_landing_pages(out: Path, manifest: dict) -> None:
    languages = manifest["site"]["languages"]
    for book in manifest["books"]:
        for prefix in ("", *languages):
            landing = out / prefix / book["landing"] / "index.html"
            if landing.is_file():
                book_actions(landing, book, languages)


if __name__ == "__main__":
    with Path("site.toml").open("rb") as config:
        options = tomllib.load(config)["site"]
    stylesheet = options.get("stylesheet", "")
    out = Path(os.environ["TBOOK_SITE_OUT"])
    manifest = json.loads((out / "manifest.json").read_bytes())
    publish(out, options, manifest["site"]["languages"])
    apply_theme(out, stylesheet, manifest)
    if stylesheet and manifest["books"]:
        restyle_landing_pages(out, manifest)
        subprocess.run(["node", Path(__file__).with_name("render_covers.mjs"), out, stylesheet], check=True)
