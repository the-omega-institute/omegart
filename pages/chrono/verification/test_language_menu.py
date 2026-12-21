from html.parser import HTMLParser
from unittest import TestCase, main

from pages.chrono import project_pages


class LanguageDisclosure(HTMLParser):
    def __init__(self):
        super().__init__()
        self.menus = []
        self.menu = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "details" and attrs.get("class") == "project-languages":
            self.menu = {}
            self.menus.append(self.menu)
        elif self.menu is not None and tag == "a":
            self.menu[attrs["data-lang-set"]] = (
                attrs["href"], attrs["hreflang"], attrs.get("aria-current")
            )

    def handle_endtag(self, tag):
        if tag == "details":
            self.menu = None


class LanguageMenuTest(TestCase):
    def render(self, source, lang, routes):
        output = project_pages.render(
            project_pages.LAYER / source, routes[lang], lang, True, routes,
            {"home": f"{lang}/project/", "guide": f"{lang}/project/guide/",
             "catalogue": f"{lang}/", "theme": "site-theme.css",
             "layout": "styles/guide.css"},
        )
        parser = LanguageDisclosure()
        parser.feed(output)
        return parser.menus

    def test_guide_links_to_the_other_edition_and_marks_current(self):
        routes = {"en": "en/project/guide/", "zh": "zh/project/guide/"}
        for lang, source, links in (
            ("en", "public/guide/index.html",
             {"en": ("./", "en", "page"), "zh": ("../../../zh/project/guide/", "zh-CN", None)}),
            ("zh", "locales/zh/guide.html",
             {"en": ("../../../en/project/guide/", "en", None), "zh": ("./", "zh-CN", "page")}),
        ):
            with self.subTest(lang=lang):
                self.assertEqual(self.render(source, lang, routes), [links])

    def test_catalogue_rebases_books_assets_and_language_switches(self):
        paths = {"en": "en/library/", "zh": "zh/library/"}
        html = ('<html data-language-paths="{}"><link rel="canonical" href="https://test.org/site/en/">'
                '<a class="logo" href="../">Home</a><a href="sample/">Book</a>'
                '<a href="../zh/" data-lang-set="zh">中文</a><img src="../sample/cover.png">'
                '<a href="#main">Skip</a><a href="https://test.org/">Project</a></html>')
        result = project_pages.catalogue_html(html, "en", paths)
        self.assertIn('href="https://test.org/site/en/library/"', result)
        self.assertIn('class="logo" href="../"', result)
        self.assertIn('href="../sample/"', result)
        self.assertIn('href="../../zh/library/"', result)
        self.assertIn('src="../../sample/cover.png"', result)
        self.assertIn('href="#main"', result)
        self.assertIn('href="https://test.org/"', result)
        neutral = project_pages.catalogue_html(html, "", paths)
        self.assertIn('href="../zh/library/"', neutral)
        self.assertIn('href="sample/"', neutral)

    def test_single_language_has_no_menu(self):
        self.assertEqual(self.render("home.html", "en", {"en": "en/project/"}), [])
        self.assertEqual(self.render("locales/zh/home.html", "zh", {"zh": "zh/project/"}), [])


if __name__ == "__main__":
    main()
