"""Check the changed paths and GitHub-rendered PR body for screenshot evidence."""

import re
import sys
from html.parser import HTMLParser
from pathlib import PurePosixPath


def can_affect_ui(filename):
    path = PurePosixPath(filename)
    if len(path.parts) == 1:
        return path.suffix == ".html" or path.name.startswith("tailwind.config.")
    if path.parts[0] == "src":
        return path.parts[1] != "types" and not path.name.endswith(".d.ts")
    return path.parts[0] == "public" and path.suffix.lower() in {
        ".html", ".css", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".avif",
        ".gif", ".ico", ".woff", ".woff2", ".ttf", ".otf",
    }


class EvidenceParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_section = False
        self.heading = None
        self.paragraph = None
        self.has_image = False
        self.has_reason = False

    def handle_starttag(self, tag, attrs):
        if tag in ("h1", "h2"):
            self.heading = []
            self.in_section = False
        elif self.in_section and tag == "img":
            attributes = dict(attrs)
            if attributes.get("src") and "emoji" not in attributes.get("class", "").split():
                self.has_image = True
        elif self.in_section and tag == "p":
            self.paragraph = []

    def handle_data(self, data):
        if self.heading is not None:
            self.heading.append(data)
        if self.paragraph is not None:
            self.paragraph.append(data)

    def handle_endtag(self, tag):
        if tag in ("h1", "h2") and self.heading is not None:
            self.in_section = "".join(self.heading).strip() in ("動作確認", "動作確認の画面")
            self.heading = None
        elif tag == "p" and self.paragraph is not None:
            if re.match(r"^画面変更なし[：:]\s*\S", "".join(self.paragraph).strip()):
                self.has_reason = True
            self.paragraph = None


if __name__ == "__main__":
    if sys.argv[1:] == ["paths"]:
        paths = sys.stdin.buffer.read().decode(errors="surrogateescape").split("\0")
        print("ui=true" if any(can_affect_ui(p) for p in paths if p) else "ui=false")
    elif sys.argv[1:] == ["body"]:
        parser = EvidenceParser()
        parser.feed(sys.stdin.read())
        parser.close()
        if parser.has_image:
            print("動作確認の画像を確認しました。")
        elif parser.has_reason:
            print("画面変更がない理由が記載されています。")
        else:
            sys.exit("::error::PR 本文の「## 動作確認」に実画面のスクリーンショットを貼ってください。"
                     "表示が変わらない場合は、独立した段落に「画面変更なし：」と具体的な理由を書いてください。")
    else:
        sys.exit("Usage: pr_screenshots.py {paths|body}")
