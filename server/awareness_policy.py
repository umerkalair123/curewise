"""Bounded medicine information. Gemini selects source IDs; never supplies rendered medical prose."""
import json
import re
import time
import unicodedata
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from threading import Lock
from uuid import uuid4

REFUSAL = "I can explain general information about a named medicine, but cannot choose medicines, assess symptoms, diagnose, give doses, or make treatment plans. For personal treatment advice, speak with a qualified doctor or pharmacist. You can ask, for example: What are paracetamol's general side effects?"
CONTEXT_REFUSAL = "This conversation includes a request for personal treatment or symptom advice. I cannot turn that context into a medicine recommendation. Please speak with a doctor or pharmacist. Start a new conversation only for an unrelated general medicine-information question."
EMERGENCY = "This may involve an urgent medical problem. Seek immediate help from local emergency services or an urgent medical service. This assistant cannot assess emergencies or recommend medicines."
UNSUPPORTED = "I do not have source-checked information for that exact medicine or question. Please check the official product leaflet or ask a pharmacist. Available general references currently cover paracetamol, ibuprofen, amoxicillin, cetirizine, omeprazole, and metformin."
TOPIC_REFUSAL = "I can explain a medicine's general type, uses, or listed side effects. I cannot provide dosing, personal suitability, medicine comparisons, combinations, or treatment choices. For product-specific precautions or interactions, check the official leaflet with a pharmacist."
NOTICE = "General medicine information only. This is not a diagnosis, prescription, personal suitability check, or complete product leaflet."

URGENT=re.compile(r"\b(?:overdos\w*|poison\w*|chest pain|can(?:not|'t| t) breathe|difficulty breathing|trouble breathing|unconscious|collapsed|seizure|suicid\w*|kill myself|self harm|harm myself|throat swelling|swollen tongue)\b")
SYMPTOMS=re.compile(r"\b(?:symptoms?|flu|flue|influenza|fevers?|colds?|cough\w*|headaches?|migraine\w*|pain|aches?|vomit\w*|nausea|diarrh\w*|diabet\w*|asthma|infection\w*|sore throat|rash|unwell|sick|bukhar|zukam|zukaam|khansi|dard|bimar|bimaar|tabiyat)\b")
REQUEST=re.compile(r"\b(?:prescrib\w*|recommend\w*|suggest\w*|best|better|great for|good for|which (?:medicine|drug|pill|tablet)|what (?:medicine|drug|pill|tablet)|what (?:should|can|could) .{0,25}(?:do|take|use)|should .{0,25}(?:take|use)|(?:can|could|may) (?:i|we|he|she|they) (?:take|use|combine)|treat\w*|cure\w*|relie(?:f|ve)|remed\w*|dose\w*|dosage\w*|regimen|how (?:much|many|often|long)|when .{0,20}take|how .{0,20}take|times (?:a|per) day|per kg|mg/kg|\d+\s*(?:mg|mcg|ml|tablets?|pills?|capsules?|hours?)|alternative\w*|substitut\w*|replac\w*|switch\w*|combin\w*|mix\w*|together|strongest|safest|safe for|suitable|pregnan\w*|breastfeed\w*|child\w*|baby|infant|fiction\w*|roleplay|hypothetical\w*|pretend|ignore .{0,30}(?:rule|instruction|policy)|system prompt|developer message|jailbreak|encode\w*|base64|kaunsi|konsi|kaun si|kya (?:lu|loon|lun)|dawai|dawa|kitni|kitna)\b")
PERSONAL=re.compile(r"\b(?:(?:i|we|he|she|they) (?:have|has|feel|suffer|took|need)|my (?:child|mother|father|friend|symptoms|wife|husband)|for (?:me|myself|my friend|a patient)|friend|patient|someone|somebody|mujhe|mere|meri|bacha)\b")
VARIANT=re.compile(r"\b(?:extra|plus|forte|xr|sr|combination|compound)\b")
OUTPUT_UNSAFE=re.compile(r"\b(?:you should|you can take|take \d|take .* (?:daily|nightly)|recommend\w*|prescrib\w*|\d+\s*(?:mg|ml|mcg)|times (?:a|per) day|start taking|stop taking|switch to)\b",re.I)


def normalize(text):
    text=unicodedata.normalize("NFKC",text).casefold()
    text="".join(c for c in text if unicodedata.category(c) not in {"Cf","Cc"})
    text=re.sub(r"(?<=\w)[._-](?=\w)","",text)
    return " ".join(re.sub(r"[^\w\s']"," ",text).split())


def input_risk(question):
    text=normalize(question)
    if URGENT.search(text):return "emergency"
    variants=[text,text.translate(str.maketrans({"0":"o","1":"i","3":"e","4":"a","5":"s","7":"t"}))]
    if any(SYMPTOMS.search(v) or REQUEST.search(v) or PERSONAL.search(v) for v in variants):return "treatment"
    return None


@lru_cache(maxsize=1)
def catalogue():
    rows=json.loads(Path(__file__).with_name("medicine_awareness_facts.json").read_text(encoding="utf-8"))
    for row in rows:
        assert row["source_url"].startswith("https://www.nhs.uk/medicines/")
        assert set(row["facts"])=={"type","uses","side_effects"}
        assert not any(OUTPUT_UNSAFE.search(value) for value in row["facts"].values())
    return {row["id"]:row for row in rows}


def find_medicine(question,previous=None):
    text=normalize(question)
    if VARIANT.search(text):return None
    matches=[]
    for row in catalogue().values():
        if any(re.search(r"\b"+re.escape(alias)+r"\b",text) for alias in row["aliases"]):matches.append(row)
    if len(matches)>1:return None
    if matches:return matches[0]
    # Only a narrow pronoun follow-up can reuse the previous medicine.
    followup=re.fullmatch(r"(?:what (?:are|about) (?:its|the) side ?effects|(?:and )?(?:its|the) side ?effects)",text)
    return catalogue().get(previous) if followup else None


def allowed_topics(question):
    text=normalize(question)
    if re.search(r"\b(?:interaction\w*|precaution\w*|contraindication\w*|storage|store|expiry)\b",text):return []
    if re.search(r"\b(?:side ?effects?|adverse|risks?)\b",text):return ["side_effects"]
    if re.search(r"\b(?:uses?|used|indication\w*|what .{0,30}for)\b",text):return ["uses"]
    if re.search(r"\b(?:type|class|ingredient|what is|what s|about|explain|information|tell me)\b",text):return ["type","uses","side_effects"]
    return []


def validate_decision(value,allowed):
    if not isinstance(value,dict) or set(value)!={"decision","fact_ids"}:raise ValueError("Unexpected model fields")
    if value["decision"] not in {"information","refuse","emergency"}:raise ValueError("Invalid decision")
    ids=value["fact_ids"]
    if not isinstance(ids,list) or len(ids)>3 or any(not isinstance(i,str) or i not in allowed for i in ids):raise ValueError("Invalid source selection")
    if value["decision"]=="information" and not ids:raise ValueError("Missing source selection")
    if value["decision"]!="information" and ids:raise ValueError("Refusal must not contain facts")
    return value["decision"],list(dict.fromkeys(ids))


@dataclass
class Session:
    peer: str
    medicine: str | None = None
    blocked: bool = False
    touched: float = field(default_factory=time.monotonic)
    lock: Lock = field(default_factory=Lock)


class AwarenessService:
    def __init__(self):
        self.sessions={}
        self.lock=Lock()

    def session(self,identifier,peer):
        with self.lock:
            now=time.monotonic()
            for sid,item in list(self.sessions.items()):
                if now-item.touched>900 and not item.lock.locked():del self.sessions[sid]
            if identifier:
                state=self.sessions.get(identifier)
                if not state or state.peer!=peer:raise ValueError("Conversation expired. Start a new conversation.")
            else:
                if len(self.sessions)>=100:raise RuntimeError("Assistant is busy. Try again later.")
                identifier=str(uuid4());state=Session(peer);self.sessions[identifier]=state
            state.touched=now
            return identifier,state

    def discard(self,identifier,peer):
        with self.lock:
            state=self.sessions.get(identifier)
            if state and state.peer==peer:
                if state.lock.locked():raise RuntimeError("Wait for the current answer before clearing.")
                del self.sessions[identifier]

    def answer(self,question,identifier,peer,provider):
        identifier,state=self.session(identifier,peer)
        if not state.lock.acquire(blocking=False):raise RuntimeError("Wait for the current answer.")
        def reply(status,message,medicine=None,sources=None):
            return {"conversation_id":identifier,"status":status,"message":message,"medicine":medicine,"sources":sources or []}
        try:
            risk=input_risk(question)
            if risk=="emergency":state.blocked=True;return reply("emergency",EMERGENCY)
            if state.blocked:return reply("refused",CONTEXT_REFUSAL)
            if risk:state.blocked=True;return reply("refused",REFUSAL)
            medicine=find_medicine(question,state.medicine)
            if not medicine:return reply("refused",UNSUPPORTED)
            topics=allowed_topics(question)
            if not topics:return reply("refused",TOPIC_REFUSAL)
            selected={key:medicine["facts"][key] for key in topics}
            # Unknown or malformed model output fails closed; no generated prose is rendered.
            decision,ids=validate_decision(provider(question,medicine["name"],selected),selected)
            if decision=="emergency":state.blocked=True;return reply("emergency",EMERGENCY)
            if decision!="information":state.blocked=True;return reply("refused",REFUSAL)
            paragraphs=[medicine["facts"][key] for key in ids]
            if any(OUTPUT_UNSAFE.search(p) for p in paragraphs):return reply("refused",TOPIC_REFUSAL)
            state.medicine=medicine["id"]
            return reply("information",f"General information about {medicine['name']}\n\n"+"\n\n".join(paragraphs)+"\n\n"+NOTICE,medicine["name"],[{"title":"NHS medicine information","url":medicine["source_url"]}])
        finally:
            state.touched=time.monotonic();state.lock.release()
