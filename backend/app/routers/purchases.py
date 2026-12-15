from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import PurchaseRequest, User
from ..purchases import PurchaseError, cancel_request, create_request
from ..schemas import PurchaseIn, PurchaseOut
from .account import current_user, purchase_out

router = APIRouter(prefix="/purchases", tags=["purchases"])


@router.post("", response_model=PurchaseOut, status_code=201)
def create(payload: PurchaseIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        req = create_request(db, user, payload.plan_id, payload.contact, payload.note)
    except PurchaseError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    return purchase_out(req)


@router.get("", response_model=list[PurchaseOut])
def mine(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(PurchaseRequest)
        .where(PurchaseRequest.user_id == user.id)
        .order_by(PurchaseRequest.id.desc())
        .limit(20)
    ).all()
    return [purchase_out(r) for r in rows]


@router.delete("/{request_id}", response_model=PurchaseOut)
def cancel(request_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        req = cancel_request(db, user, request_id)
    except PurchaseError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    return purchase_out(req)
