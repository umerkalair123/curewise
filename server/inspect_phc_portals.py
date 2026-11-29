"""
Inspect PHC portals for search or verification functionality
"""
import requests
from bs4 import BeautifulSoup
import re

HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}

for u in ["https://applications.phc.org.pk/", "https://webportal.phc.org.pk/"]:
    print(f"\n{'='*50}\n{u}\n{'='*50}")
    r = requests.get(u, headers=HEADERS, timeout=12)
    soup = BeautifulSoup(r.text, "html.parser")
    # Links
    links = [(a.get_text(strip=True), a['href']) for a in soup.find_all("a", href=True)]
    print(f"Links ({len(links)}):")
    for text, href in links[:15]:
        print(f"  [{text}] -> {href}")
    # Text snippet
    print("\nBody snippet:")
    print(soup.get_text(separator=' ')[:300].strip())
