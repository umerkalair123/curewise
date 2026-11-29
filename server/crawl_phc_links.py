"""
Crawl all links on phc.org.pk
"""
import requests
from bs4 import BeautifulSoup

HEADERS = {"User-Agent": "Mozilla/5.0"}
r = requests.get("https://www.phc.org.pk", headers=HEADERS, timeout=10)
soup = BeautifulSoup(r.text, "html.parser")
links = set()
for a in soup.find_all("a", href=True):
    href = a["href"].strip()
    if href and not href.startswith("#") and not href.startswith("javascript:"):
        links.add((a.get_text(strip=True), href))

print(f"Total links on phc.org.pk: {len(links)}")
for text, href in sorted(links, key=lambda x: x[1]):
    if any(k in href.lower() or k in text.lower() for k in ["licens", "regist", "verif", "status", "online", "portal", "hce"]):
        print(f"  [{text[:30]}] -> {href}")
