import json

with open("server/ihra_all_hces.json", encoding="utf-8") as f:
    data = json.load(f)

keywords = ["pharmacy", "chemist", "medical store", "medicos", "pharma", "drug", "dispensary", "dawa"]
pharms = [
    d for d in data
    if any(k in (d.get("HCE name", "") + " " + d.get("Type", "")).lower() for k in keywords)
]

print(f"Total HCE records: {len(data)}")
print(f"Matches for pharmacy/chemist/medical store keywords: {len(pharms)}")
print("\nSample records:")
for p in pharms[:25]:
    no = p.get("IHRA NO.", "N/A")
    st = p.get("Reg status", "N/A")
    tp = p.get("Type", "N/A")
    nm = p.get("HCE name", "N/A")
    addr = p.get("Address", "N/A")
    print(f"  {no:<12} | {st:<12} | {tp:<20} | {nm:<45} | {addr[:40]}")
