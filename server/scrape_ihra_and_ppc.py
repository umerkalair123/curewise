"""
Deep dive into IHRA registered HCEs and Punjab Pharmacy Council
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

print("=" * 60)
print("1. Scraping IHRA Registered Healthcare Establishments")
print("URL: https://ihra.gov.pk/registered-hces-list/")
print("=" * 60)

try:
    r = requests.get("https://ihra.gov.pk/registered-hces-list/", headers=HEADERS, timeout=20)
    soup = BeautifulSoup(r.text, "html.parser")
    tables = soup.find_all("table")
    print(f"Tables found: {len(tables)}")
    
    if tables:
        target_table = tables[0]
        rows = target_table.find_all("tr")
        print(f"Total rows: {len(rows)}")
        
        headers = [th.get_text(strip=True) for th in rows[0].find_all(["th", "td"])]
        print(f"Headers: {headers}")
        
        records = []
        types_count = {}
        pharmacies = []
        
        for tr in rows[1:]:
            cells = [td.get_text(strip=True) for td in tr.find_all("td")]
            if len(cells) >= len(headers):
                rec = dict(zip(headers, cells[:len(headers)]))
                records.append(rec)
                t = rec.get("Type", "Unknown").strip()
                types_count[t] = types_count.get(t, 0) + 1
                
                # Check if it's a pharmacy or medical store
                hce_type_or_name = (rec.get("Type", "") + " " + rec.get("HCE name", "")).lower()
                if any(k in hce_type_or_name for k in ["pharmacy", "chemist", "medical store", "drug"]):
                    pharmacies.append(rec)
        
        print(f"\nParsed {len(records)} total HCE records.")
        print("\nBreakdown by Type:")
        for t, count in sorted(types_count.items(), key=lambda x: -x[1])[:10]:
            print(f"  {t:<30}: {count}")
            
        print(f"\nPharmacies / Medical Stores found: {len(pharmacies)}")
        print("\nSample Pharmacy Licenses:")
        for p in pharmacies[:15]:
            print(f"  License/IHRA No: {p.get('IHRA NO.', 'N/A'):<15} | Status: {p.get('Reg status', 'N/A'):<12} | Name: {p.get('HCE name', '')[:40]}")
            
        with open("server/ihra_registered_pharmacies.json", "w", encoding="utf-8") as f:
            json.dump(pharmacies, f, indent=2, ensure_ascii=False)
        print(f"\nSaved {len(pharmacies)} pharmacy records -> server/ihra_registered_pharmacies.json")
        
        with open("server/ihra_all_hces.json", "w", encoding="utf-8") as f:
            json.dump(records, f, indent=2, ensure_ascii=False)
        print(f"Saved {len(records)} all HCE records -> server/ihra_all_hces.json")

except Exception as e:
    print(f"ERROR: {e}")

print("\n" + "=" * 60)
print("2. Checking Punjab Pharmacy Council (punjabpharmacycouncil.com)")
print("=" * 60)
try:
    r = requests.get("https://punjabpharmacycouncil.com/", headers=HEADERS, timeout=15)
    soup = BeautifulSoup(r.text, "html.parser")
    links = soup.find_all("a", href=True)
    reg_links = [
        (a.get_text(strip=True), a["href"]) for a in links
        if any(k in (a.get_text(strip=True) + a["href"]).lower() for k in ["register", "verification", "pharmacist", "license", "result", "search"])
    ]
    print(f"Relevant verification links found: {len(reg_links)}")
    for t, h in reg_links[:15]:
        print(f"  [{t[:35]}] -> {h[:60]}")
except Exception as e:
    print(f"ERROR: {e}")
