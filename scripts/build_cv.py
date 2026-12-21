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
    python scripts/build_cv.py --serve        Serve the site to preview
                                              cv.html in your browser.

If the script cannot find Chrome or Edge, set CV_BROWSER to the browser path.
The script needs only the Python standard library.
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
    return subprocess.run(
        command, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180
    )


def load_private_contact() -> dict[str, str] | None:
    if not PRIVATE_CONTACT.exists():
        return None
    data = json.loads(PRIVATE_CONTACT.read_text(encoding="utf-8"))
    return {key: str(data.get(key, "")).strip() for key in ("email", "phone", "location")}


def check_dom(dom: str, label: str) -> None:
    match = re.search(r'<html[^>]*\sdata-cv-status="([a-z]+)"', dom)
    status = match.group(1) if match else "unknown"
    if status != "ready":
        error = re.search(r'data-cv-error="([^"]*)"', dom)
        detail = html.unescape(error.group(1)) if error else "No error message."
        sys.exit(f"{label}: the CV did not build (status: {status}). {detail}")


def check_public_dom(dom: str, contact: dict[str, str] | None) -> None:
    """Stop if the public CV contains private contact details."""
    if re.search(r'href="(mailto|tel):', dom):
        sys.exit("Public CV: it contains an email or phone link. Stop.")
    for value in (contact or {}).values():
        if value and (value in dom or html.escape(value) in dom):
            sys.exit("Public CV: it contains a value from private/cv-contact.json. Stop.")


def count_pages(pdf: Path) -> int:
    return len(re.findall(rb"/Type\s*/Page(?![a-zA-Z])", pdf.read_bytes()))


def build(browser: str, profile: str, url: str, out: Path, label: str,
          contact: dict[str, str] | None = None, public: bool = False) -> int:
    dom = run_browser(browser, profile, "--dump-dom", url).stdout
    check_dom(dom, label)
    if public:
        check_public_dom(dom, contact)

    out.parent.mkdir(parents=True, exist_ok=True)
    temporary = out.with_name(out.stem + ".tmp.pdf")
    temporary.unlink(missing_ok=True)
    run_browser(browser, profile, "--no-pdf-header-footer", f"--print-to-pdf={temporary}", url)
    if not temporary.exists() or temporary.stat().st_size == 0:
        sys.exit(f"{label}: the browser did not write a PDF.")
    temporary.replace(out)

    pages = count_pages(out)
    print(f"{label}: {out.relative_to(ROOT)} ({pages} pages)")
    return pages


def main() -> int:
    parser = argparse.ArgumentParser(description="Build the CV PDFs from the site content.")
    parser.add_argument("--serve", action="store_true", help="serve the site to preview cv.html")
    parser.add_argument("--public-only", action="store_true", help="build only the public CV")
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
            page_counts = [
                build(browser, profile, base + "cv.html", PUBLIC_PDF, "Public CV",
                      contact=contact, public=True)
            ]
            if contact and not args.public_only:
                page_counts.append(
                    build(browser, profile, base + "cv.html?private=1", PRIVATE_PDF, "Private CV")
                )
            elif not args.public_only:
                print("Private CV: skipped (no private/cv-contact.json).")
    finally:
        server.shutdown()

    if max(page_counts) > MAX_PAGES:
        print(f"The CV has more than {MAX_PAGES} pages. Shorten the site content or the CV layout.",
              file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
