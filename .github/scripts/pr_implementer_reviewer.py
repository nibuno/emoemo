"""Check the implementer and reviewer in the GitHub-rendered PR body."""

import re
import sys
from html.parser import HTMLParser


class ReviewParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_section = False
        self.block = None
        self.parts = []
        self.names = {}

    def handle_starttag(self, tag, attrs):
        if tag in ("h1", "h2"):
            self.in_section = False
        elif tag == "br" and self.block is not None:
            self.parts.append("\n")
            return
        elif not (self.in_section and tag in ("li", "p")):
            return
        self.block = tag
        self.parts = []

    def handle_data(self, data):
        if self.block is not None:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag != self.block:
            return
        text = "".join(self.parts).strip()
        if tag == "h2":
            self.in_section = text == "実装とレビュー"
        elif tag in ("li", "p"):
            for line in text.splitlines():
                match = re.match(r"\s*(実装|レビュー)\s*[:：]\s*([^\s(（)）]+)", line)
                if match:
                    self.names.setdefault(match[1], match[2].casefold())
        self.block = None


def review_error(html):
    parser = ReviewParser()
    parser.feed(html)
    parser.close()
    implementer = parser.names.get("実装")
    reviewer = parser.names.get("レビュー")
    if not implementer:
        return "PR 本文の「## 実装とレビュー」に「- 実装: Codex」や「- 実装: @nibuno」のように実装者を書いてください。"
    if not implementer.startswith("@") and (not reviewer or reviewer == implementer):
        return "PR 本文の「## 実装とレビュー」に「- レビュー: Claude」のように、実装者と別のエージェント名か人の @ユーザー名を書いてください。"
    return None


if __name__ == "__main__":
    error = review_error(sys.stdin.read())
    if error:
        sys.exit(f"::error::{error}")
    print("実装とレビューの記載を確認しました。")
