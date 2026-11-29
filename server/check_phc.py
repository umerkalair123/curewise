"""
Check PHC online verification pages
"""
import requests
from bs4 import BeautifulSoup

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36"
}

URLS = [
    "https://www.phc.org.pk/online-verification.aspx",
    "https://www.phc.org.pk/Verification.aspx",
    "https://www.phc.org.pk/verify.aspx",
    "https://www.phc.org.pk/licensed-hces.aspx",
    "https://www.phc.org.pk/registered-hces.aspx",
    "https://www.phc.org.pk/online-status.aspx",
    "https://portal.phc.org.pk/",
]

for url in URLS:
    try:
        r = requests.get(url, headers=HEADERS, timeout=8)
        print(f"{url} -> HTTP {r.status_code} ({len(r.text)} bytes)")
        if r.status_code == 200:
            soup = BeautifulSoup(r.text, "html.parser")
            title = soup.title.get_text(strip=True) if soup.title else "No title"
            print(f"  Title: {title}")
            forms = soup.find_all("form")
            inputs = [inp.get("name", inp.get("id", "")) for inp in soup.find_all("input")]
            print(f"  Inputs: {inputs[:10]}")
    except Exception as e:
        print(f"{url} -> {e}")
