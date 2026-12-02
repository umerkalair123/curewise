"""
DRAP License Scraper for CureWise
Scrapes:
  1. DML (Drug Manufacturing Licenses) from eapp.dra.gov.pk/pharma_units.php  — 694 entries
  2. Punjab PHC pharmacy list (provincial retail licenses) if accessible
"""
import csv
import json
import sys
import requests
from bs4 import BeautifulSoup

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    )
}

# ─── 1. DRAP DML Registry ───────────────────────────────────────────────────
print("=" * 60)
print("Scraping DRAP Pharmaceutical Manufacturing Units (DML)")
print("URL: https://eapp.dra.gov.pk/pharma_units.php")
print("=" * 60)

try:
    resp = requests.get(
        "https://eapp.dra.gov.pk/pharma_units.php",
        headers=HEADERS, timeout=30
    )
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")

    table = soup.find("table")
    if not table:
        print("ERROR: No table found on page")
        sys.exit(1)

    # Extract headers
    headers = [th.get_text(strip=True) for th in table.find_all("th")]
    print(f"Columns: {headers}")

    # Extract rows
    rows = []
    for tr in table.find("tbody").find_all("tr"):
        cells = [td.get_text(strip=True) for td in tr.find_all("td")]
        if cells:
            rows.append(cells)

    print(f"Total records scraped: {len(rows)}")
    print()

    # Print sample
    print("Sample (first 15 entries):")
    print("-" * 60)
    for r in rows[:15]:
        row_dict = dict(zip(headers, r))
        lic = row_dict.get("License No.", row_dict.get("Sr.No", r[0]))
        name = row_dict.get("Company Name", row_dict.get("Name", r[1] if len(r) > 1 else ""))
        province = row_dict.get("Province", r[-2] if len(r) > 2 else "")
        status = row_dict.get("Status", r[-1] if len(r) > 1 else "")
        print(f"  License: {lic:<10} | Province: {province:<8} | Status: {status:<8} | {name[:50]}")

    # Save to JSON
    out = []
    for r in rows:
        out.append(dict(zip(headers, r)))

    with open("server/drap_dml_licenses.json", "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2, ensure_ascii=False)
    print(f"\nSaved {len(out)} DML records -> server/drap_dml_licenses.json")

    # Save to CSV
    with open("server/drap_dml_licenses.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=headers)
        writer.writeheader()
        writer.writerows(out)
    print(f"Saved CSV -> server/drap_dml_licenses.csv")

    # Province breakdown
    provinces = {}
    for r in out:
        prov = r.get("Province", "Unknown")
        provinces[prov] = provinces.get(prov, 0) + 1
    print(f"\nBreakdown by Province:")
    for prov, count in sorted(provinces.items(), key=lambda x: -x[1]):
        print(f"  {prov:<20}: {count}")

except Exception as e:
    print(f"ERROR scraping DML: {e}")

# ─── 2. Punjab PHC Portal ────────────────────────────────────────────────────
print()
print("=" * 60)
print("Trying Punjab Primary & Secondary Healthcare Dept portal")
print("=" * 60)

PHC_URLS = [
    "https://www.phc.org.pk/",
    "https://pshealthpunjab.gov.pk/",
    "http://dghealth.punjab.gov.pk/",
]

for url in PHC_URLS:
    try:
        r = requests.get(url, headers=HEADERS, timeout=10)
        print(f"  {url} -> HTTP {r.status_code} ({len(r.text)} bytes)")
    except Exception as e:
        print(f"  {url} -> ERROR: {e}")

# ─── 3. Check public.dra.gov.pk/pu/alien ─────────────────────────────────────
print()
print("=" * 60)
print("Checking public.dra.gov.pk/pu/alien (alternative DML view)")
print("=" * 60)
try:
    r = requests.get(
        "https://public.dra.gov.pk/pu/alien/",
        headers=HEADERS, timeout=15
    )
    print(f"HTTP {r.status_code}, {len(r.text)} bytes")
    # Check if it's an API returning JSON
    try:
        data = r.json()
        print(f"JSON response with {len(data)} items")
        print(json.dumps(data[:3], indent=2))
    except Exception:
        soup2 = BeautifulSoup(r.text, "html.parser")
        print(f"HTML page. Title: {soup2.title.string if soup2.title else 'N/A'}")
        # Look for API calls in script tags
        for script in soup2.find_all("script", src=False):
            if "fetch" in script.text or "axios" in script.text or "api" in script.text.lower():
                snippet = script.text[:300]
                print(f"API hint in script: {snippet}")
                break
except Exception as e:
    print(f"ERROR: {e}")

print()
print("DONE.")
