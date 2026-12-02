"""
Inspect dhoisb.gov.pk
"""
import requests
from bs4 import BeautifulSoup

r = requests.get("https://www.dhoisb.gov.pk", timeout=10)
soup = BeautifulSoup(r.text, "html.parser")
print("Title:", soup.title.get_text(strip=True) if soup.title else "")
print("\nLinks:")
for a in soup.find_all("a", href=True):
    print(" ", a.get_text(strip=True), "->", a['href'])

print("\nForms:")
for f in soup.find_all("form"):
    print("  Action:", f.get("action"), "Method:", f.get("method"))
    inputs = [inp.get("name") for inp in f.find_all("input")]
    print("  Inputs:", inputs)
