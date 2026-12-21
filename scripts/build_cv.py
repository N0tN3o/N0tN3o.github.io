"""Build the CV PDFs from the site content.

cv.html builds the CV from index.html in the browser (see src/js/cv.js).
This script serves the repository on localhost, opens cv.html in headless
Chrome or Edge, checks that the CV built without errors, and prints it to PDF.

Outputs:
    docs/VinceNemeth_CV.pdf             The public CV. The site links to it.
    private/VinceNemeth_CV_private.pdf  The private CV. It adds the contact
                                        details from private/cv-contact.json.

Git ignores the private/ folder. To make the private CV, copy
scripts/cv-contact.example.json to private/cv-contact.json and fill it in.
Leave a value empty to omit it.

Usage:
    python scripts/build_cv.py                Build the public CV, and the
                                              private CV if its contact file
                                              exists.
    python scripts/build_cv.py --public-only  Build only the public CV.
    python scripts/build_cv.py --check        Check that the public CV has the
                                              same text as the site. Build
                                              nothing. CI runs this check.
    python scripts/build_cv.py --serve        Serve the site to preview
                                              cv.html in your browser.

If the script cannot find Chrome or Edge, set CV_BROWSER to the browser path.
The script needs only the Python standard library, and pypdfium2 for --check.
"""

from __future__ import annotations

import argparse
import functools
import html
import http.server
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_PDF = ROOT / "docs" / "VinceNemeth_CV.pdf"
PRIVATE_DIR = ROOT / "private"
PRIVATE_CONTACT = PRIVATE_DIR / "cv-contact.json"
EXAMPLE_CONTACT = ROOT / "scripts" / "cv-contact.example.json"
PRIVATE_PDF = PRIVATE_DIR / "VinceNemeth_CV_private.pdf"
MAX_PAGES = 2

# Time the headless browser may spend on fetches and rendering before it
# dumps or prints the page (milliseconds of virtual time).
VIRTUAL_TIME_BUDGET_MS = 15000

BROWSER_NAMES = [
    "chrome", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
    "msedge", "microsoft-edge", "microsoft-edge-stable",
]
BROWSER_PATHS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002 - signature from the base class
        pass


def start_server() -> http.server.ThreadingHTTPServer:
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def find_browser() -> str:
    configured = os.environ.get("CV_BROWSER")
    if configured:
        return configured
    for name in BROWSER_NAMES:
        found = shutil.which(name)
        if found:
            return found
    for path in BROWSER_PATHS:
        if Path(path).exists():
            return path
    sys.exit("Cannot find Chrome or Edge. Set CV_BROWSER to the browser path.")


def run_browser(browser: str, profile: str, *args: str) -> subprocess.CompletedProcess:
    command = [
        browser,
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        f"--user-data-dir={profile}",
        f"--virtual-time-budget={VIRTUAL_TIME_BUDGET_MS}",
        *args,
    ]
    try:
        return subprocess.run(
            command, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180
        )
    except subprocess.TimeoutExpired:
        sys.exit("The browser did not finish in 180 seconds. Close other Chrome or Edge windows and try again.")


def load_private_contact() -> dict[str, str] | None:
    if not PRIVATE_CONTACT.exists():
        return None
    data = json.loads(PRIVATE_CONTACT.read_text(encoding="utf-8"))
    return {key: str(data.get(key, "")).strip() for key in ("email", "phone", "location")}


def require_own_contact(contact: dict[str, str]) -> None:
    """Stop before the private CV gets a placeholder from the example file."""
    example = json.loads(EXAMPLE_CONTACT.read_text(encoding="utf-8"))
    unchanged = [key for key, value in contact.items() if value and value.casefold() == str(example.get(key, "")).casefold()]
    if unchanged:
        sys.exit(f"Private CV: {PRIVATE_CONTACT.relative_to(ROOT)} still has the example "
                 f"{', '.join(unchanged)}. Replace it with your own, or leave it empty to omit it.")


def check_dom(dom: str, label: str) -> None:
    match = re.search(r'<html[^>]*\sdata-cv-status="([a-z]+)"', dom)
    status = match.group(1) if match else "unknown"
    if status != "ready":
        error = re.search(r'data-cv-error="([^"]*)"', dom)
        detail = html.unescape(error.group(1)) if error else "No error message."
        sys.exit(f"{label}: the CV did not build (status: {status}). {detail}")


def check_public_dom(dom: str, contact: dict[str, str] | None) -> None:
    """Stop if the public CV contains the private email address or phone number.

    The check ignores the location: a city or a country can also occur in the
    site content (for example "Hungary" in a company name), and it is not a
    way to contact the owner.
    """
    if re.search(r'href="(mailto|tel):', dom):
        sys.exit("Public CV: it contains an email or phone link. Stop.")
    contact = contact or {}
    email = contact.get("email", "").lower()
    if email and email in dom.lower():
        sys.exit("Public CV: it contains the email address from private/cv-contact.json. Stop.")
    digits = re.sub(r"\D", "", contact.get("phone", ""))
    if len(digits) >= 6 and re.search(r"[\s\-./()]*".join(digits), dom):
        sys.exit("Public CV: it contains the phone number from private/cv-contact.json. Stop.")


def count_pages(pdf: Path) -> int:
    return len(re.findall(rb"/Type\s*/Page(?![a-zA-Z])", pdf.read_bytes()))


def build(browser: str, profile: str, url: str, out: Path, label: str,
          contact: dict[str, str] | None = None, public: bool = False) -> None:
    """Render the CV once, check it, and replace `out` only if all checks pass.

    One browser run dumps the DOM and prints the PDF from the same render, so
    the checks always apply to the page that the PDF shows.
    """
    out.parent.mkdir(parents=True, exist_ok=True)
    temporary = out.with_name(out.stem + ".tmp.pdf")
    temporary.unlink(missing_ok=True)

    result = run_browser(browser, profile, "--no-pdf-header-footer", "--dump-dom",
                         f"--print-to-pdf={temporary}", url)
    try:
        check_dom(result.stdout, label)
        if public:
            check_public_dom(result.stdout, contact)
        if not temporary.exists() or temporary.stat().st_size == 0:
            sys.exit(f"{label}: the browser did not write a PDF.")
        pages = count_pages(temporary)
        if pages == 0:
            sys.exit(f"{label}: cannot count the pages of the PDF.")
    except SystemExit:
        temporary.unlink(missing_ok=True)
        raise

    if pages > MAX_PAGES:
        sys.exit(f"{label}: the CV has {pages} pages; the limit is {MAX_PAGES}. "
                 f"{out.relative_to(ROOT)} did not change. Look at {temporary.relative_to(ROOT)}, "
                 "then shorten the site content or the CV layout.")
    temporary.replace(out)
    print(f"{label}: {out.relative_to(ROOT)} ({pages} pages)")


def letters(text: str) -> str:
    """Keep only letters and digits, because the PDF breaks lines and draws list dots."""
    return re.sub(r"[\W_]+", "", text).casefold()


def check(browser: str, profile: str, url: str) -> None:
    """Stop if docs/VinceNemeth_CV.pdf does not have the text of the current site.

    The check compares text, not layout, so it gives the same result on a
    computer without the Segoe UI font.
    """
    import pypdfium2

    dom = run_browser(browser, profile, "--dump-dom", url).stdout
    check_dom(dom, "Public CV")
    main_part = re.search(r"<main[^>]*>(.*)</main>", dom, re.S).group(1)
    site_text = html.unescape(re.sub(r"<footer.*?</footer>|<[^>]+>", " ", main_part, flags=re.S))

    pdf = pypdfium2.PdfDocument(PUBLIC_PDF)
    pdf_text = " ".join(pdf[i].get_textpage().get_text_range() for i in range(len(pdf)))
    pdf.close()
    # The page footer holds the build date, so it differs from day to day.
    pdf_text = re.sub(r"Built from \S+ \W Updated \w+ \d{4}\s+\d+ / \d+", " ", pdf_text)

    site, printed = letters(site_text), letters(pdf_text)
    if site != printed:
        at = next((i for i, (a, b) in enumerate(zip(site, printed)) if a != b), min(len(site), len(printed)))
        sys.exit("Public CV: the PDF does not match the site. Run: python scripts/build_cv.py\n"
                 f"  Site: ...{site[max(0, at - 20):at + 40]}\n  PDF:  ...{printed[max(0, at - 20):at + 40]}")
    print("Public CV: the PDF matches the site.")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build the CV PDFs from the site content.")
    parser.add_argument("--serve", action="store_true", help="serve the site to preview cv.html")
    parser.add_argument("--public-only", action="store_true", help="build only the public CV")
    parser.add_argument("--check", action="store_true", help="check that the public CV matches the site")
    args = parser.parse_args()

    server = start_server()
    base = f"http://127.0.0.1:{server.server_address[1]}/"
    try:
        if args.serve:
            print(f"Preview the CV at {base}cv.html")
            print(f"Private copy: {base}cv.html?private=1")
            print("Press Ctrl+C to stop.")
            try:
                threading.Event().wait()
            except KeyboardInterrupt:
                pass
            return 0

        browser = find_browser()
        contact = load_private_contact()
        with tempfile.TemporaryDirectory(prefix="cv-browser-", ignore_cleanup_errors=True) as profile:
            if args.check:
                check(browser, profile, base + "cv.html")
                return 0
            build(browser, profile, base + "cv.html", PUBLIC_PDF, "Public CV",
                  contact=contact, public=True)
            if contact and not args.public_only:
                require_own_contact(contact)
                build(browser, profile, base + "cv.html?private=1", PRIVATE_PDF, "Private CV")
            elif not args.public_only:
                print("Private CV: skipped (no private/cv-contact.json).")
    finally:
        server.shutdown()
    return 0


if __name__ == "__main__":
    sys.exit(main())
