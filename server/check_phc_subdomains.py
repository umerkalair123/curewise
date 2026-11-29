"""
Test PHC subdomains for verification/license search
"""
import requests
from bs4 import BeautifulSoup

HEADERS = {"User-Agent": "Mozilla/5.0"}
subdomains = [
    "https://applications.phc.org.pk/",
    "https://webportal.phc.org.pk/",
    "https://ecertification.phc.org.pk/",
]

for s in subdomains:
    try:
        r = requests.get(s, headers=HEADERS, timeout=10)
        print(f"{s} -> HTTP {r.status_code} ({len(r.text)} bytes)")
        soup = BeautifulSoup(r.text, "html.parser")
        print(f"  Title: {soup.title.get_text(strip=True) if soup.title else 'No title'}")
        inputs = [inp.get("name", inp.get("id", "")) for inp in soup.find_all("input")]
        print(f"  Inputs: {inputs[:10]}")
    except Exception as e:
        print(f"{s} -> {e}")
