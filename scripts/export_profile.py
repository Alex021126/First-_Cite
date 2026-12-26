"""Export the profile's print layout with Chrome or Chromium, then check both pages."""
import os
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from lxml import html
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
PROFILE = ROOT / "personal.html"
FILENAME = "Zuo-Rongxin-CV.pdf"


def browser():
    for name in (os.environ.get("CHROME_BIN"), "google-chrome", "chromium", "chromium-browser",
                 "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"):
        if name and (executable := shutil.which(name)):
            return executable
    raise RuntimeError("Set CHROME_BIN to your Chrome or Chromium executable.")


def validate(file):
    pages = PdfReader(file).pages
    if len(pages) != 2:
        raise ValueError(f"Expected two pages, got {len(pages)}. Check the print stylesheet.")
    profile = html.parse(str(PROFILE), parser=html.HTMLParser(encoding="utf-8")).getroot()
    text = ["".join(page.extract_text().split()) for page in pages]
    for node in profile.xpath("//main//h1 | //main//section[not(@id='contact')]"
                              "//*[self::h2 or self::h3 or self::p or self::li or @class='timeline-meta']"
                              " | //main//*[@class='award-item']/span | //main//*[@id='contact']//a"):
        value = "".join(node.text_content().split())
        if not any(value in page for page in text):
            raise ValueError(f"Missing or split entry in PDF: {node.text_content()}")
    for index, group in enumerate(("education", "projects")):
        title = profile.get_element_by_id(group).find("h2").text_content()
        if title not in text[index]:
            raise ValueError(f"Check page {index + 1} for {title}.")


def main():
    with TemporaryDirectory() as tmp:
        pdf = Path(tmp) / FILENAME
        subprocess.run([
            browser(), "--headless", "--disable-background-networking", "--no-first-run",
            f"--user-data-dir={tmp}/profile", "--no-pdf-header-footer",
            f"--print-to-pdf={pdf}", PROFILE.as_uri(),
        ], check=True, timeout=45)
        validate(pdf)
        for directory in ("assets/docs", "output/pdf"):
            target = ROOT / directory / FILENAME
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(pdf, target)


if __name__ == "__main__":
    main()
