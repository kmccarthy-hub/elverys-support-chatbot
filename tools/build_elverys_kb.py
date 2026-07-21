import csv
import html
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path


API_URL = (
    "https://support.elverys.ie/api/v2/help_center/en-gb/articles.json"
    "?per_page=100&include=sections,categories"
)


class ArticleHTMLParser(HTMLParser):
    BLOCK_TAGS = {
        "address",
        "article",
        "aside",
        "blockquote",
        "br",
        "div",
        "dl",
        "dt",
        "dd",
        "fieldset",
        "figcaption",
        "figure",
        "footer",
        "form",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "header",
        "hr",
        "li",
        "main",
        "nav",
        "ol",
        "p",
        "pre",
        "section",
        "table",
        "tr",
        "td",
        "th",
        "ul",
    }

    HEADING_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.links = []
        self.current_link = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in self.BLOCK_TAGS:
            self._newline()
        if tag == "a":
            self.current_link = attrs.get("href")

    def handle_endtag(self, tag):
        if tag == "a":
            self.current_link = None
        if tag in self.BLOCK_TAGS:
            self._newline()

    def handle_data(self, data):
        text = html.unescape(data)
        if not text.strip():
            return
        self.parts.append(text)
        if self.current_link:
            self.links.append((text.strip(), self.current_link))

    def _newline(self):
        if self.parts and self.parts[-1] != "\n":
            self.parts.append("\n")

    def text(self):
        text = "".join(self.parts)
        text = re.sub(r"[ \t\r\f\v]+", " ", text)
        text = re.sub(r" *\n *", "\n", text)
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip()


def fetch_json(url):
    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "Mozilla/5.0 knowledge-base-builder",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def clean_text(value):
    return re.sub(r"\s+", " ", value or "").strip()


def parse_article_body(body):
    parser = ArticleHTMLParser()
    parser.feed(body or "")
    text = parser.text()
    links = []
    seen = set()
    for label, url in parser.links:
        label = clean_text(label)
        if not label or not url:
            continue
        key = (label.lower(), url)
        if key not in seen:
            links.append(f"{label}: {url}")
            seen.add(key)
    return text, links


def split_answer_sections(text):
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    sections = []
    current_title = None
    current_lines = []

    def flush():
        nonlocal current_title, current_lines
        if current_title and current_lines:
            sections.append((current_title, " ".join(current_lines)))
        current_title = None
        current_lines = []

    for line in lines:
        looks_like_heading = (
            line.endswith("?")
            or (len(line) <= 80 and not line.endswith(".") and len(line.split()) <= 10)
        )
        if looks_like_heading and current_lines:
            flush()
            current_title = line
        elif looks_like_heading and current_title is None:
            current_title = line
        else:
            current_lines.append(line)
    flush()
    return [
        (title, answer)
        for title, answer in sections
        if len(answer) >= 40 and title.lower() not in {"related articles"}
    ]


def keywords_for(*values):
    stopwords = {
        "about",
        "after",
        "again",
        "also",
        "and",
        "are",
        "can",
        "card",
        "cards",
        "click",
        "collect",
        "does",
        "for",
        "from",
        "have",
        "how",
        "into",
        "ireland",
        "item",
        "order",
        "orders",
        "our",
        "the",
        "this",
        "to",
        "via",
        "what",
        "when",
        "where",
        "with",
        "your",
    }
    words = []
    for value in values:
        words.extend(re.findall(r"[A-Za-z0-9&]+", value or ""))
    kept = []
    seen = set()
    for word in words:
        lowered = word.lower()
        if len(lowered) < 3 or lowered in stopwords or lowered in seen:
            continue
        kept.append(lowered)
        seen.add(lowered)
        if len(kept) >= 14:
            break
    return ", ".join(kept)


def question_for(title):
    title = title.strip()
    if title.endswith("?"):
        return title
    if re.match(r"^(how|what|where|when|why|who|can|do|does|did|is|are|will)\b", title, re.IGNORECASE):
        return f"{title}?"
    return f"What should customers know about {title}?"


def normalize_section_question(title):
    title = clean_text(title).strip(" :;-")
    title = re.sub(r"^Q[\).]\s*", "", title, flags=re.IGNORECASE)
    title = re.sub(r"^\d+[\).]\s*", "", title).strip()
    title = clean_text(title)
    lowered = title.lower()
    compact = re.sub(r"[^a-z0-9]+", " ", lowered).strip()
    generic = {
        "ask an expert",
        "contact us",
        "for more information, please see the link below",
        "for more information, please see the link below:",
        "frequently asked questions",
        "how it works",
        "how it works;",
        "see",
        "some faq's",
        "some faqs",
    }
    if (
        not title
        or lowered in generic
        or compact in generic
        or lowered.startswith("http")
        or lowered.startswith("step ")
        or lowered.startswith("we’re happy to")
        or lowered.startswith("we're happy to")
        or "http" in lowered
        or "click here" in lowered
        or re.fullmatch(r"[€$£]?\d+(?:\.\d+)?", title)
        or len(title.split()) < 2
        or len(title) > 120
        or not re.search(r"[A-Za-z]", title)
    ):
        return None
    if title.endswith("?"):
        return title
    if re.match(r"^(how|what|where|when|why|who|can|do|does|did|is|are|will)\b", title, re.IGNORECASE):
        return f"{title}?"
    return f"What should customers know about {title}?"


def article_id_from_url(url):
    match = re.search(r"/articles/(\d+)", url or "")
    return match.group(1) if match else ""


def main():
    output_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("elverys_knowledge_base.csv")
    data = fetch_json(API_URL)
    sections = {section["id"]: section for section in data.get("sections", [])}
    categories = {category["id"]: category for category in data.get("categories", [])}
    checked_at = datetime.now(timezone.utc).replace(microsecond=0).isoformat()

    rows = []
    for article in data.get("articles", []):
        section = sections.get(article.get("section_id"), {})
        parent = sections.get(section.get("parent_section_id"), {})
        category = categories.get(section.get("category_id"), {})
        text, links = parse_article_body(article.get("body"))
        title = clean_text(article.get("title"))
        source_url = article.get("html_url") or article.get("url")
        section_name = clean_text(section.get("name"))
        parent_section = clean_text(parent.get("name"))
        category_name = clean_text(category.get("name"))
        topic_path = " > ".join(
            part for part in [category_name, parent_section, section_name] if part
        )
        source_id = article_id_from_url(source_url)
        answer = text or clean_text(article.get("draft_body"))
        rows.append(
            {
                "kb_id": f"elverys-{source_id}",
                "retailer": "Elverys",
                "category": category_name,
                "section": section_name,
                "parent_section": parent_section,
                "topic_path": topic_path,
                "intent": re.sub(r"[^a-z0-9]+", "_", title.lower()).strip("_"),
                "customer_question": question_for(title),
                "canonical_answer": answer,
                "keywords": keywords_for(title, section_name, parent_section, answer),
                "source_title": title,
                "source_url": source_url,
                "source_updated_at": article.get("updated_at"),
                "checked_at": checked_at,
                "confidence": "source",
                "related_links": " | ".join(links),
                "status": "active",
            }
        )

        faq_index = 1
        for subquestion, subanswer in split_answer_sections(text):
            customer_question = normalize_section_question(subquestion)
            if not customer_question or customer_question.lower() == question_for(title).lower():
                continue
            if clean_text(subquestion).lower() == title.lower():
                continue
            rows.append(
                {
                    "kb_id": f"elverys-{source_id}-faq-{faq_index}",
                    "retailer": "Elverys",
                    "category": category_name,
                    "section": section_name,
                    "parent_section": parent_section,
                    "topic_path": topic_path,
                    "intent": re.sub(r"[^a-z0-9]+", "_", customer_question.lower()).strip("_"),
                    "customer_question": customer_question,
                    "canonical_answer": subanswer,
                    "keywords": keywords_for(customer_question, title, section_name, subanswer),
                    "source_title": title,
                    "source_url": source_url,
                    "source_updated_at": article.get("updated_at"),
                    "checked_at": checked_at,
                    "confidence": "source-section",
                    "related_links": " | ".join(links),
                    "status": "active",
                }
            )
            faq_index += 1

    rows.sort(key=lambda row: (row["topic_path"], row["source_title"], row["kb_id"]))
    with output_path.open("w", newline="", encoding="utf-8-sig") as csvfile:
        writer = csv.DictWriter(csvfile, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    print(f"Wrote {len(rows)} rows to {output_path}")


if __name__ == "__main__":
    main()
