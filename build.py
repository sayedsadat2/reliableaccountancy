#!/usr/bin/env python3
"""
Reliable Accountancy - SEO fix builder for a static site on GitHub Pages.

Run it from the root folder of your website repository:
    python3 build.py            (writes into the current folder)
    python3 build.py ../my-site (writes into another folder)

It creates, only when missing or when they are files this script made earlier:
  1. Redirect pages for the old GoDaddy addresses that now return 404.
  2. sitemap.xml listing every real page it finds (redirect pages and 404.html are skipped).
  3. robots.txt pointing to the sitemap.
  4. 404.html that sends visitors from old addresses to the right place.

A real page you have built at an old address (for example personal-tax-t1.html) is never overwritten.
Run it again every time you add or remove a page, then upload the changed files.
"""
import datetime
import json
import os
import re
import subprocess
import sys

# Choose ONE host and use it everywhere (canonical tags, schema, sitemap, social links).
# The old site and the current live address both use the version WITHOUT www.
HOST = "https://reliableaccountancy.ca"

SITE_DIR = sys.argv[1] if len(sys.argv) > 1 else "."

STUB_MARK = "<!-- redirect-stub -->"
PAGE404_MARK = "<!-- ra-404 -->"

# Old address (no slash, no .html)  ->  where the visitor should land now.
# When you build a real page for one of these, just create its .html file. The script skips it.
OLD_TO_NEW = {
    "about": "/",
    "our-services": "/services",
    "personal-tax-t1": "/personal-tax-t1",
    "corporate-income-tax-t2": "/corporate-income-tax-t2",
    "accounting-and-bookeeping": "/accounting-and-bookkeeping",
    "incorporate-your-business": "/incorporate-your-business",
    "payroll": "/payroll",
    "contact-us": "/#contact",
}
# Old address that cannot be a file name (it contains an encoded slash). The 404 page handles it.
EXTRA_404_MAP = {"hst/gst-filing": "/hst-gst-filing"}

STUB = """<!DOCTYPE html>
""" + STUB_MARK + """
<html lang="en-CA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page moved | Reliable Accountancy</title>
<link rel="canonical" href="{canon}">
<meta http-equiv="refresh" content="0; url={target}">
<script>location.replace("{target}");</script>
</head>
<body>
<p>This page has moved. <a href="{target}">Continue to Reliable Accountancy</a>.</p>
</body>
</html>
"""

PAGE404 = """<!DOCTYPE html>
""" + PAGE404_MARK + """
<html lang="en-CA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Page not found | Reliable Accountancy</title>
<script>
(function () {{
  var map = {map};
  var p = decodeURIComponent(location.pathname).replace(/^\\/+|\\/+$/g, "").replace(/\\.html$/, "").toLowerCase();
  if (map[p]) {{ location.replace(map[p]); }}
}})();
</script>
</head>
<body style="font-family:system-ui,sans-serif;max-width:40rem;margin:4rem auto;padding:0 1rem">
<h1>We could not find that page</h1>
<p>It may have moved. Start from the <a href="/">Reliable Accountancy home page</a>, or call 437-928-2278.</p>
</body>
</html>
"""


def read(path):
    with open(path, encoding="utf-8", errors="ignore") as f:
        return f.read()


def write(path, text):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def is_ours(path, mark):
    return os.path.exists(path) and mark in read(path)


def make_stubs():
    for name, target in OLD_TO_NEW.items():
        path = os.path.join(SITE_DIR, name + ".html")
        if os.path.exists(path) and not is_ours(path, STUB_MARK):
            print("kept real page:   /" + name)
            continue
        canon = HOST + target.split("#")[0]
        write(path, STUB.format(target=target, canon=canon))
        print("redirect page:    /" + name + "  ->  " + target)


def make_404():
    path = os.path.join(SITE_DIR, "404.html")
    if os.path.exists(path) and not is_ours(path, PAGE404_MARK):
        print("kept your own 404.html (add the redirect map by hand if you want it)")
        return
    full_map = dict(OLD_TO_NEW)
    full_map.update(EXTRA_404_MAP)
    write(path, PAGE404.format(map=json.dumps(full_map)))
    print("404.html written")


def page_urls():
    """Return {url: file path} for every real page. The URL comes from the page's canonical tag when it has one."""
    urls = {"/": os.path.join(SITE_DIR, "index.html")}
    for root, dirs, files in os.walk(SITE_DIR):
        dirs[:] = [d for d in dirs if not d.startswith(".") and d not in ("node_modules",)]
        for fn in files:
            if not fn.endswith(".html") or fn == "404.html":
                continue
            path = os.path.join(root, fn)
            text = read(path)
            if STUB_MARK in text or "noindex" in text.lower():
                continue
            rel = os.path.relpath(path, SITE_DIR).replace(os.sep, "/")
            if rel == "index.html":
                continue
            m = re.search(r'<link rel="canonical" href="' + re.escape(HOST) + r'([^"]*)"', text)
            if m:
                urls[m.group(1) or "/"] = path
            elif rel.endswith("/index.html"):
                urls["/" + rel[: -len("index.html")]] = path
            else:
                urls["/" + rel[: -len(".html")]] = path
    return dict(sorted(urls.items(), key=lambda kv: (kv[0] != "/", kv[0])))


def last_modified(path):
    """Date of the last git commit that touched the file, or the file's own date if git is not available."""
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%ad", "--date=short", "--", os.path.relpath(path, SITE_DIR)],
                             cwd=SITE_DIR, capture_output=True, text=True, timeout=10).stdout.strip()
        if out:
            return out
    except Exception:
        pass
    return datetime.date.fromtimestamp(os.path.getmtime(path)).isoformat()


def make_sitemap():
    urls = page_urls()
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u, path in urls.items():
        lines.append("  <url><loc>" + HOST + u + "</loc><lastmod>" + last_modified(path) + "</lastmod></url>")
    lines.append("</urlset>")
    write(os.path.join(SITE_DIR, "sitemap.xml"), "\n".join(lines) + "\n")
    print("sitemap.xml with %d page(s):" % len(urls))
    for u in urls:
        print("   " + HOST + u)


def make_robots():
    write(os.path.join(SITE_DIR, "robots.txt"),
          "User-agent: *\nAllow: /\n\nSitemap: " + HOST + "/sitemap.xml\n")
    print("robots.txt written")


if __name__ == "__main__":
    make_stubs()
    make_404()
    make_sitemap()
    make_robots()
    print("\nDone. Upload the new and changed files to your repository.")
