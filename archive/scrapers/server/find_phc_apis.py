"""
Find API endpoints and routes in PHC main bundle
"""
import requests
import re

url = "https://www.phc.org.pk/main.30b6f355616ca5a6.js"
print(f"Fetching {url}...")
r = requests.get(url, timeout=20)
print(f"Downloaded {len(r.text)} bytes")

# Look for API urls
apis = set(re.findall(r'https?://[a-zA-Z0-9.-]+(?::\d+)?/[a-zA-Z0-9/_.-]*api[a-zA-Z0-9/_.-]*', r.text, re.I))
print("\nAPI URLs found:")
for a in sorted(apis):
    print(" ", a)

# Look for routes
routes = set(re.findall(r'path:"([^"]+)"', r.text))
print("\nAngular Routes found:")
for route in sorted(routes):
    if any(k in route.lower() for k in ["licens", "regist", "verif", "hce", "pharm", "search"]):
        print(" ", route)
