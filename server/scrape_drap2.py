"""
Phase 2: Scrape Punjab PHC & check public.dra.gov.pk/pu/alien API
"""
import json
import requests
from bs4 import BeautifulSoup

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    )
}

# ─── 1. Probe public.dra.gov.pk/pu/alien for API endpoint ──────────────────
print("=" * 60)
print("Probing public.dra.gov.pk/pu/alien for backend API")
print("=" * 60)

# It's a SPA — try common API patterns
API_CANDIDATES = [
    "https://public.dra.gov.pk/pu/alien/api/units",
    "https://public.dra.gov.pk/pu/alien/api/list",
    "https://public.dra.gov.pk/pu/alien/api/pharma",
    "https://public.dra.gov.pk/api/units",
    "https://public.dra.gov.pk/api/pharma-units",
    "https://public.dra.gov.pk/pu/api/units",
]

for url in API_CANDIDATES:
    try:
        r = requests.get(url, headers=HEADERS, timeout=8)
        print(f"  {url}")
        print(f"    -> HTTP {r.status_code}, Content-Type: {r.headers.get('Content-Type','?')[:50]}, Size: {len(r.text)} bytes")
        if r.status_code == 200 and "json" in r.headers.get("Content-Type", ""):
            data = r.json()
            print(f"    -> JSON! {len(data)} items. First: {str(data[0])[:120]}")
    except Exception as e:
        print(f"  {url} -> {e}")

# ─── 2. Punjab Primary & Secondary Healthcare Commission ──────────────────────
print()
print("=" * 60)
print("Scraping Punjab PHC (phc.org.pk) for pharmacy/registration data")
print("=" * 60)

try:
    r = requests.get("https://www.phc.org.pk/", headers=HEADERS, timeout=15)
    soup = BeautifulSoup(r.text, "html.parser")
    # Find links with pharmacy/license keywords
    links = soup.find_all("a", href=True)
    relevant = [
        (a.get_text(strip=True), a["href"])
        for a in links
        if any(kw in (a.get_text(strip=True) + a["href"]).lower()
               for kw in ["pharmacy", "license", "register", "drug", "medical store", "dsl", "verify"])
    ]
    print(f"Relevant links found: {len(relevant)}")
    for text, href in relevant[:20]:
        print(f"  [{text[:40]}] -> {href[:80]}")
except Exception as e:
    print(f"ERROR: {e}")

# ─── 3. Punjab Health (pshealthpunjab.gov.pk) ────────────────────────────────
print()
print("=" * 60)
print("Scraping pshealthpunjab.gov.pk for pharmacy data")
print("=" * 60)

try:
    r = requests.get("https://pshealthpunjab.gov.pk/", headers=HEADERS, timeout=15)
    soup = BeautifulSoup(r.text, "html.parser")
    links = soup.find_all("a", href=True)
    relevant = [
        (a.get_text(strip=True), a["href"])
        for a in links
        if any(kw in (a.get_text(strip=True) + a["href"]).lower()
               for kw in ["pharmacy", "license", "drug sale", "dsl", "medical store", "register", "verify"])
    ]
    print(f"Relevant links found: {len(relevant)}")
    for text, href in relevant[:20]:
        print(f"  [{text[:40]}] -> {href[:80]}")
except Exception as e:
    print(f"ERROR: {e}")

# ─── 4. Summary of scraped DRAP data ─────────────────────────────────────────
print()
print("=" * 60)
print("Summary of saved DML data")
print("=" * 60)
with open("server/drap_dml_licenses.json", encoding="utf-8") as f:
    data = json.load(f)
print(f"Total DML records: {len(data)}")
active = [d for d in data if d.get("Status", "").lower() == "active"]
print(f"Active licenses:   {len(active)}")
print(f"Sample license numbers: {[d['License No'] for d in data[:10]]}")
print("DONE.")
