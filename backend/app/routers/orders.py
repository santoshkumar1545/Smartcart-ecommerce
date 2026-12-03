from pathlib import Path
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.commerce import Order
from app.models.user import User
from app.schemas.order import (
    CheckoutSummaryRequest,
    CreateRazorpayOrderRequest,
    CreateRazorpayOrderResponse,
    OrderOut,
    PlaceOrderRequest,
)
from app.services import order_service
from app.services.email_service import email_service
from app.services.invoice_service import generate_invoice_pdf
from app.services.payment_service import payment_service


router = APIRouter(prefix="/orders", tags=["Orders, Checkout & Invoices"])


class SimulatePaymentAuthorizeRequest(BaseModel):
    razorpay_order_id: str


@router.post("/checkout-summary")
def get_checkout_summary(
    payload: CheckoutSummaryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    line_items, cart = order_service.resolve_checkout_items(db, current_user.id, payload.buy_now_item)
    coupon_code = payload.coupon_code if payload.coupon_code is not None else (cart.coupon_code if cart else None)
    pricing = order_service.compute_pricing(db, line_items, coupon_code, strict_coupon=bool(payload.coupon_code))

    from app.services.recommendation_service import serialize_product_summary

    items_out = []
    for prod, qty in line_items:
        summary = serialize_product_summary(prod)
        items_out.append(
            {
                "product_id": prod.id,
                "name": prod.name,
                "sku": prod.sku,
                "brand": prod.brand,
                "unit_price": summary["effective_price"],
                "quantity": qty,
                "line_total": round(summary["effective_price"] * qty, 2),
                "primary_image": summary["primary_image"],
            }
        )

    return {
        "items": items_out,
        "coupon_code": pricing["applied_coupon"].code if pricing["applied_coupon"] else None,
        "subtotal": pricing["subtotal"],
        "discount_amount": pricing["discount_amount"],
        "tax_amount": pricing["tax_amount"],
        "delivery_charge": pricing["delivery_charge"],
        "total_amount": pricing["total_amount"],
    }


@router.post("/razorpay/create-order", response_model=CreateRazorpayOrderResponse)
def create_razorpay_order(
    payload: CreateRazorpayOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    line_items, cart = order_service.resolve_checkout_items(db, current_user.id, payload.buy_now_item)
    for product, qty in line_items:
        if product.stock < qty:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Insufficient stock for '{product.name}'. Available: {product.stock}.",
            )
    coupon_code = payload.coupon_code or (cart.coupon_code if cart else None)
    pricing = order_service.compute_pricing(db, line_items, coupon_code, strict_coupon=bool(payload.coupon_code))
    receipt = f"rcpt_{current_user.id}_{secrets.token_hex(4)}"
    return payment_service.create_razorpay_order(pricing["total_amount"], receipt)


@router.post("/razorpay/simulate-authorize")
def simulate_razorpay_authorize(
    payload: SimulatePaymentAuthorizeRequest,
    current_user: User = Depends(get_current_user),
):
    if payment_service.has_live_test_credentials:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Live Razorpay test keys are active; simulation endpoint is disabled.",
        )
    if not payload.razorpay_order_id.startswith("order_sim_"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid simulated order ID.")
    sim_payment_id = f"pay_sim_{secrets.token_hex(8)}"
    signature = payment_service.generate_simulated_signature(payload.razorpay_order_id, sim_payment_id)
    return {
        "razorpay_order_id": payload.razorpay_order_id,
        "razorpay_payment_id": sim_payment_id,
        "razorpay_signature": signature,
    }


@router.post("", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def place_order(
    payload: PlaceOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return order_service.place_order(db, current_user, payload)


@router.get("", response_model=list[OrderOut])
def list_my_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.scalars(
        select(Order)
        .options(joinedload(Order.items), joinedload(Order.payment), joinedload(Order.invoice))
        .where(Order.user_id == current_user.id)
        .order_by(Order.created_at.desc())
    ).unique().all()


def _get_owned_order(db: Session, order_id: int, user: User) -> Order:
    order = db.scalar(
        select(Order)
        .options(joinedload(Order.items), joinedload(Order.payment), joinedload(Order.invoice))
        .where(Order.id == order_id)
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.user_id != user.id and user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this order.",
        )
    return order


@router.get("/{order_id}", response_model=OrderOut)
def get_order_detail(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_owned_order(db, order_id, current_user)


@router.get("/{order_id}/invoice")
def download_invoice_pdf(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = _get_owned_order(db, order_id, current_user)
    if not order.invoice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not generated for this order.")

    pdf_path = Path(order.invoice.pdf_path)
    if not pdf_path.exists():
        owner = db.get(User, order.user_id)
        pdf_path = generate_invoice_pdf(order, owner, order.invoice.invoice_number)
        order.invoice.pdf_path = str(pdf_path)
        db.commit()

    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        filename=f"SmartCart-Invoice-{order.order_number}.pdf",
    )


@router.post("/{order_id}/email-invoice")
def email_invoice(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = _get_owned_order(db, order_id, current_user)
    if not order.invoice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not available.")

    pdf_path = Path(order.invoice.pdf_path)
    if not pdf_path.exists():
        owner = db.get(User, order.user_id)
        pdf_path = generate_invoice_pdf(order, owner, order.invoice.invoice_number)

    owner = db.get(User, order.user_id)
    sent = email_service.send_order_confirmation_email(
        to_email=owner.email,
        name=owner.name,
        order_number=order.order_number,
        total_amount=float(order.total_amount),
        payment_method=order.payment_method,
        invoice_pdf_path=pdf_path,
    )
    if not sent:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to send invoice email.")
    return {"message": f"Invoice sent to {owner.email}."}
