"""
Analyze PHC main.js bundle for routes, endpoints and data
"""
import requests
import re

r = requests.get("https://www.phc.org.pk/main.30b6f355616ca5a6.js", timeout=25).text

print("--- All Routes ---")
routes = set(re.findall(r'path:"([^"]+)"', r))
for route in sorted(routes):
    print(" ", route)

print("\n--- Any URLs in bundle ---")
urls = set(re.findall(r'https?://[a-zA-Z0-9.-]+/[a-zA-Z0-9/_.-]*', r))
for u in sorted(urls):
    if not any(ign in u for ign in ["w3.org", "google", "youtube", "schema.org"]):
        print(" ", u)
