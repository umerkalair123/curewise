"""
Pakistan Provincial Health Department Scraper
Checks all provincial portals for retail pharmacy / Drug Sale License (DSL) data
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

PHARMACY_KEYWORDS = [
    "pharmacy", "pharmacies", "drug sale", "dsl", "medical store",
    "license", "licence", "registration", "registered", "chemist",
    "verify", "verification", "dispenser", "retail"
]

PORTALS = {
    # Punjab
    "PHC (Punjab Healthcare Commission)": "https://www.phc.org.pk",
    "Punjab Health (pshealthpunjab)": "https://pshealthpunjab.gov.pk",
    "Punjab PQCB": "https://pqcb.gop.pk",
    "Punjab PSDA": "https://psda.punjab.gov.pk",
    "Punjab Health Dept (health.punjab)": "https://health.punjab.gov.pk",
    # Sindh
    "Sindh Health Dept": "https://health.sindh.gov.pk",
    "Sindh Health (sindhhealth)": "https://www.sindhhealth.gov.pk",
    "DGHS Sindh": "https://dghs.sindh.gov.pk",
    # KPK
    "KPK Health Dept": "https://health.kp.gov.pk",
    "KPK PHSA": "https://phsa.gov.pk",
    # Balochistan
    "Balochistan Health": "https://health.balochistan.gov.pk",
    # Federal / Islamabad
    "NHSRC": "https://www.nhsrc.gov.pk",
    "Ministry of Health (nhsrc.pk)": "https://www.nhsrc.pk",
    "Islamabad Health Reg Authority": "https://ihra.gov.pk",
    # DRAP related
    "DRAP eApp public": "https://public.dra.gov.pk",
    "DRAP Online Data Verification": "https://www.dra.gov.pk/e-services/online-data-verification/",
}

results = {}

for name, base_url in PORTALS.items():
    print(f"\n{'='*60}")
    print(f"Checking: {name}")
    print(f"URL: {base_url}")
    print('='*60)
    result = {"url": base_url, "accessible": False, "pharmacy_links": [], "has_table": False, "notes": ""}

    try:
        r = requests.get(base_url, headers=HEADERS, timeout=12, allow_redirects=True)
        result["status_code"] = r.status_code
        result["final_url"] = r.url
        result["size"] = len(r.text)

        if r.status_code == 200:
            result["accessible"] = True
            soup = BeautifulSoup(r.text, "html.parser")

            # Find relevant links
            links = soup.find_all("a", href=True)
            pharma_links = []
            for a in links:
                text = a.get_text(strip=True).lower()
                href = a["href"].lower()
                combined = text + " " + href
                if any(kw in combined for kw in PHARMACY_KEYWORDS):
                    pharma_links.append({
                        "text": a.get_text(strip=True)[:60],
                        "href": a["href"][:100]
                    })

            result["pharmacy_links"] = pharma_links[:15]

            # Check for tables (possible license tables)
            tables = soup.find_all("table")
            result["has_table"] = len(tables) > 0
            result["table_count"] = len(tables)

            # Check for search forms
            forms = soup.find_all("form")
            result["form_count"] = len(forms)

            # Print summary
            print(f"  Status: {r.status_code} | Size: {len(r.text)} bytes | Final URL: {r.url[:70]}")
            print(f"  Tables: {len(tables)} | Forms: {len(forms)} | Pharmacy links: {len(pharma_links)}")

            if pharma_links:
                print(f"  Pharmacy-related links:")
                for lnk in pharma_links[:8]:
                    print(f"    [{lnk['text'][:45]}] -> {lnk['href'][:70]}")
        else:
            print(f"  Status: {r.status_code} - Not accessible")
            result["notes"] = f"HTTP {r.status_code}"

    except requests.exceptions.ConnectionError as e:
        print(f"  ERROR: Connection failed - {str(e)[:80]}")
        result["notes"] = f"Connection error: {str(e)[:80]}"
    except requests.exceptions.Timeout:
        print(f"  ERROR: Timeout after 12s")
        result["notes"] = "Timeout"
    except Exception as e:
        print(f"  ERROR: {str(e)[:80]}")
        result["notes"] = str(e)[:80]

    results[name] = result

# ─── Follow up on promising pharmacy links ───────────────────────────────────
print(f"\n\n{'#'*60}")
print("FOLLOWING UP ON PHARMACY LINKS")
print('#'*60)

FOLLOW_UP_URLS = []
for name, res in results.items():
    if res.get("accessible") and res.get("pharmacy_links"):
        base = res["url"].rstrip("/")
        for lnk in res["pharmacy_links"][:3]:
            href = lnk["href"]
            if href.startswith("http"):
                full = href
            elif href.startswith("/"):
                # build full URL from base domain
                from urllib.parse import urlparse
                parsed = urlparse(base)
                full = f"{parsed.scheme}://{parsed.netloc}{href}"
            else:
                full = base + "/" + href
            FOLLOW_UP_URLS.append((name, lnk["text"], full))

followup_results = []
seen = set()
for src, text, url in FOLLOW_UP_URLS:
    if url in seen:
        continue
    seen.add(url)
    try:
        r = requests.get(url, headers=HEADERS, timeout=10, allow_redirects=True)
        soup = BeautifulSoup(r.text, "html.parser")
        tables = soup.find_all("table")
        rows_count = sum(len(t.find_all("tr")) for t in tables)
        # Look for license-number-like patterns
        import re
        text_content = soup.get_text()
        lic_patterns = re.findall(r'\b[A-Z]{2,4}[-/]\d{3,8}\b|\b\d{5,10}\b', text_content)[:10]

        status_line = f"HTTP {r.status_code} | Tables: {len(tables)} | Rows: {rows_count}"
        print(f"\n  [{src}] {text[:40]}")
        print(f"  URL: {url[:80]}")
        print(f"  {status_line}")
        if lic_patterns:
            print(f"  Possible license numbers: {lic_patterns[:8]}")
        if tables and rows_count > 5:
            print(f"  ** HAS DATA TABLE with {rows_count} rows **")
            # Try to extract first table
            first_table = tables[0]
            headers_row = first_table.find("tr")
            if headers_row:
                headers_txt = [td.get_text(strip=True) for td in headers_row.find_all(["th","td"])]
                print(f"  Table columns: {headers_txt[:8]}")
            followup_results.append({
                "source": src, "text": text, "url": url,
                "tables": len(tables), "rows": rows_count,
                "sample_license_patterns": lic_patterns
            })
    except Exception as e:
        print(f"\n  [{src}] {text[:40]} -> ERROR: {str(e)[:60]}")

# ─── Save results ─────────────────────────────────────────────────────────────
with open("server/provincial_health_scan.json", "w", encoding="utf-8") as f:
    json.dump({
        "portal_scan": results,
        "followup_pages_with_data": followup_results
    }, f, indent=2, ensure_ascii=False)

print(f"\n\n{'='*60}")
print("FINAL SUMMARY")
print('='*60)
accessible = [(n, r) for n, r in results.items() if r.get("accessible")]
with_links = [(n, r) for n, r in results.items() if r.get("pharmacy_links")]
print(f"Total portals checked: {len(PORTALS)}")
print(f"Accessible:            {len(accessible)}")
print(f"With pharmacy links:   {len(with_links)}")
print(f"Results saved -> server/provincial_health_scan.json")
print("DONE.")
