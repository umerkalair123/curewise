"""
Probe DHO Islamabad portals for pharmacy lists or verification
"""
import requests
from bs4 import BeautifulSoup

HEADERS = {"User-Agent": "Mozilla/5.0"}
urls = [
    "https://dhoict.gov.pk",
    "https://www.dhoisb.gov.pk",
    "https://dhoisb.gov.pk/tracking",
    "https://dhoisb.gov.pk/verify",
    "https://dhoisb.gov.pk/search",
]

for u in urls:
    try:
        r = requests.get(u, headers=HEADERS, timeout=10)
        print(f"{u} -> HTTP {r.status_code} ({len(r.text)} bytes)")
        if r.status_code == 200:
            soup = BeautifulSoup(r.text, "html.parser")
            print(f"  Title: {soup.title.get_text(strip=True) if soup.title else 'No title'}")
            links = [(a.get_text(strip=True), a['href']) for a in soup.find_all("a", href=True) if any(k in a.get_text(strip=True).lower() for k in ["pharmacy", "license", "track", "search", "verify"])]
            print(f"  Matching links ({len(links)}): {links[:5]}")
    except Exception as e:
        print(f"{u} -> {e}")
