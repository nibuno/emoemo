import unittest

from pr_screenshots import EvidenceParser, can_affect_ui


class ScreenshotCheckTest(unittest.TestCase):
    def test_changed_paths(self):
        for path in ["privacy.html", "src/App.tsx", "src/index.css", "src/utils/textRenderer.ts",
                     "public/favicon.png", "src/assets/logo.svg", "tailwind.config.js"]:
            with self.subTest(path=path):
                self.assertTrue(can_affect_ui(path))
        for path in ["README.md", "docs/example.png", "package-lock.json", "src/types/index.ts",
                     "src/vite-env.d.ts", "public/sitemap.xml", ".github/pull_request_template.md"]:
            with self.subTest(path=path):
                self.assertFalse(can_affect_ui(path))

    def test_rendered_evidence(self):
        heading = "<h2>動作確認</h2>"
        image = '<img src="https://github.com/user-attachments/assets/test">'
        cases = [
            (heading + image, True),
            ("<h2>動作確認の画面</h2><details><h3>PC</h3>" + image + "</details>", True),
            (heading + "<p>画面変更なし：ダウンロード成功時の計測のみ。</p>", True),
            (heading + "<p>画面変更なし：</p>", False),
            (heading + "<!-- " + image + " -->", False),
            (heading + "<pre><code>&lt;img src='example.png'&gt;</code></pre>", False),
            (heading + '<p><a href="screen.png">画像</a></p>', False),
            (image + heading, False),
            (heading + "<h2>参考</h2>" + image, False),
        ]
        for html, expected in cases:
            with self.subTest(html=html):
                parser = EvidenceParser()
                parser.feed(html)
                parser.close()
                self.assertEqual(parser.has_image or parser.has_reason, expected)
