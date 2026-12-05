import unittest

from pr_implementer_reviewer import review_error


class ReviewCheckTest(unittest.TestCase):
    heading = "<h2>実装とレビュー</h2>"
    roles = "<ul><li>実装: Codex（gpt-6.2-astra）</li><li>レビュー: Claude（claude-opus-5-5）</li></ul>"

    def test_accepted(self):
        for fields in [
            self.roles,
            "<p>実装：Claude<br>レビュー：Codex</p>",
            '<p>実装: Codex\nレビュー: <a href="/nibuno">@nibuno</a></p>',
            '<ul><li>実装: <a href="/nibuno">@nibuno</a></li></ul>',
        ]:
            with self.subTest(fields=fields):
                self.assertIsNone(review_error(self.heading + fields))

    def test_missing_implementer(self):
        for body in [
            self.roles,
            self.heading + "<p>実装: </p><p>レビュー: Claude</p>",
            self.heading + "<!-- " + self.roles + " -->",
            self.heading + "<pre><code>実装: @nibuno</code></pre>",
            self.heading + "<h2>動作確認</h2>" + self.roles,
            self.heading + "<h1>参考</h1>" + self.roles,
        ]:
            with self.subTest(body=body):
                self.assertIn("- 実装:", review_error(body))

    def test_agent_needs_another_reviewer(self):
        for reviewer in [
            "",
            "<p>レビュー:</p>",
            "<!-- <p>レビュー: Claude</p> -->",
            "<p>レビュー: Codex</p>",
            "<p>レビュー: cOdEx (別モデル)</p>",
            "<h2>動作確認</h2><p>レビュー: Claude</p>",
        ]:
            with self.subTest(reviewer=reviewer):
                body = self.heading + "<p>実装: Codex（gpt-6.2-astra）</p>" + reviewer
                self.assertIn("- レビュー:", review_error(body))
