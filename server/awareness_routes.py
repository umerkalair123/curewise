"""Loopback development API; all prescribing restrictions are enforced server-side."""
import time
from collections import deque
from threading import Lock
from typing import Literal
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel,ConfigDict,Field
from server.awareness_policy import AwarenessService
from server.awareness_gemini import select_facts

router=APIRouter(prefix="/api/assistant")
service=AwarenessService()
_rate_lock=Lock()
_rates={}

class Question(BaseModel):
    model_config=ConfigDict(extra="forbid")
    question:str=Field(min_length=3,max_length=1000)
    conversation_id:str|None=Field(default=None,pattern=r"^[a-f0-9-]{36}$")

class Source(BaseModel):
    title:str
    url:str

class Answer(BaseModel):
    conversation_id:str
    status:Literal["information","refused","emergency"]
    message:str
    medicine:str|None=None
    sources:list[Source]=Field(default_factory=list)

def peer(request):
    return request.client.host if request.client else "loopback"

def rate_limit(address):
    with _rate_lock:
        now=time.monotonic()
        for key,entries in list(_rates.items()):
            while entries and now-entries[0]>=60:entries.popleft()
            if not entries:del _rates[key]
        if address not in _rates and len(_rates)>=100:raise HTTPException(429,"Assistant is busy. Try again later.")
        entries=_rates.setdefault(address,deque())
        if len(entries)>=12:raise HTTPException(429,"Please wait a minute before sending more questions.")
        entries.append(now)

@router.post("/message",response_model=Answer)
def message(body:Question,request:Request):
    address=peer(request);rate_limit(address)
    if not body.question.strip():raise HTTPException(422,"Enter a medicine-information question.")
    try:
        return service.answer(body.question,body.conversation_id,address,select_facts)
    except ValueError as exc:
        if str(exc).startswith("Conversation expired"):
            raise HTTPException(409,"Conversation expired. Start a new conversation.") from None
        raise HTTPException(503,"The assistant could not safely verify this response. No generated answer was shown.") from None
    except RuntimeError as exc:
        raise HTTPException(409,str(exc)) from None

@router.delete("/conversations/{conversation_id}",status_code=204)
def discard(conversation_id:str,request:Request):
    try:service.discard(conversation_id,peer(request))
    except RuntimeError:
        raise HTTPException(409,"Wait for the current answer before clearing.") from None
    return Response(status_code=204)


class ExplainRequest(BaseModel):
    model_config=ConfigDict(extra="forbid")
    question:str=Field(min_length=2,max_length=1000)
    medicine:str|None=Field(default=None,max_length=160)


@router.post("/explain")
def explain(body:ExplainRequest,request:Request):
    from uuid import uuid4
    from server.ocr_gemini_pipeline import explain_medicine_awareness

    address=peer(request);rate_limit(address)
    if not body.question.strip():raise HTTPException(422,"Enter a medicine-information question.")
    result=explain_medicine_awareness(body.question.strip(),body.medicine)
    return {
        "conversation_id":str(uuid4()),
        "status":result["status"],
        "message":result["message"],
        "medicine":result.get("medicine"),
        "formula":result.get("formula"),
        "sources":[],
    }
