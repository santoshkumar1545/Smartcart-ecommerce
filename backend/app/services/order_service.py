from datetime import datetime, timezone
from pathlib import Path
import secrets
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.models.catalog import Product
from app.models.commerce import Cart, CartItem, Coupon, Invoice, Order, OrderItem, Payment
from app.models.user import Address, User
from app.schemas.order import DirectBuyItemIn, PlaceOrderRequest
from app.services.email_service import email_service
from app.services.invoice_service import generate_invoice_pdf
from app.services.payment_service import payment_service
from app.services.recommendation_service import serialize_product_summary


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def get_or_create_cart(db: Session, user_id: int) -> Cart:
    cart = db.scalar(
        select(Cart)
        .options(
            joinedload(Cart.items).joinedload(CartItem.product).joinedload(Product.images),
            joinedload(Cart.items).joinedload(CartItem.product).joinedload(Product.category),
        )
        .where(Cart.user_id == user_id)
    )
    if not cart:
        cart = Cart(user_id=user_id)
        db.add(cart)
        db.commit()
        db.refresh(cart)
    return cart


def validate_coupon(db: Session, code: str, subtotal: float) -> Coupon:
    normalized = code.strip().upper()
    coupon = db.scalar(select(Coupon).where(Coupon.code == normalized))
    if not coupon or not coupon.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Coupon code is invalid or inactive.")

    now = utcnow()
    valid_from = coupon.valid_from if coupon.valid_from.tzinfo else coupon.valid_from.replace(tzinfo=timezone.utc)
    if valid_from > now:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Coupon is not active yet.")

    if coupon.valid_until:
        valid_until = (
            coupon.valid_until if coupon.valid_until.tzinfo else coupon.valid_until.replace(tzinfo=timezone.utc)
        )
        if valid_until < now:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Coupon has expired.")

    if coupon.usage_limit is not None and coupon.used_count >= coupon.usage_limit:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Coupon usage limit reached.")

    if subtotal < float(coupon.min_order_amount):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Minimum order amount of ₹{float(coupon.min_order_amount):,.2f} required for this coupon.",
        )
    return coupon


def compute_pricing(
    db: Session,
    line_items: list[tuple[Product, int]],
    coupon_code: Optional[str],
    strict_coupon: bool = False,
) -> dict:
    subtotal = 0.0
    for product, qty in line_items:
        summary = serialize_product_summary(product)
        subtotal += summary["effective_price"] * qty

    subtotal = round(subtotal, 2)
    discount_amount = 0.0
    applied_coupon: Optional[Coupon] = None

    if coupon_code and subtotal > 0:
        try:
            applied_coupon = validate_coupon(db, coupon_code, subtotal)
            if applied_coupon.discount_type == "percentage":
                discount_amount = subtotal * (float(applied_coupon.discount_value) / 100.0)
            else:
                discount_amount = float(applied_coupon.discount_value)

            if applied_coupon.max_discount_amount is not None:
                discount_amount = min(discount_amount, float(applied_coupon.max_discount_amount))
            discount_amount = round(min(discount_amount, subtotal), 2)
        except HTTPException:
            if strict_coupon:
                raise
            applied_coupon = None
            discount_amount = 0.0

    taxable_amount = max(0.0, subtotal - discount_amount)
    tax_amount = round(taxable_amount * settings.TAX_RATE, 2)
    delivery_charge = (
        0.0
        if subtotal == 0 or taxable_amount >= settings.FREE_SHIPPING_THRESHOLD
        else settings.STANDARD_SHIPPING_FEE
    )
    total_amount = round(taxable_amount + tax_amount + delivery_charge, 2)

    return {
        "subtotal": subtotal,
        "discount_amount": discount_amount,
        "tax_amount": tax_amount,
        "delivery_charge": delivery_charge,
        "total_amount": total_amount,
        "applied_coupon": applied_coupon,
    }


def serialize_cart(db: Session, cart: Cart) -> dict:
    line_items: list[tuple[Product, int]] = []
    serialized_items: list[dict] = []

    for item in cart.items:
        if not item.product or not item.product.is_active:
            continue
        summary = serialize_product_summary(item.product)
        unit_price = summary["effective_price"]
        line_total = round(unit_price * item.quantity, 2)
        line_items.append((item.product, item.quantity))
        serialized_items.append(
            {
                "id": item.id,
                "product_id": item.product_id,
                "name": item.product.name,
                "slug": item.product.slug,
                "brand": item.product.brand,
                "sku": item.product.sku,
                "unit_price": unit_price,
                "original_price": summary["price"],
                "stock": item.product.stock,
                "quantity": item.quantity,
                "line_total": line_total,
                "primary_image": summary["primary_image"],
            }
        )

    pricing = compute_pricing(db, line_items, cart.coupon_code, strict_coupon=False)
    if cart.coupon_code and pricing["applied_coupon"] is None:
        cart.coupon_code = None
        db.commit()

    return {
        "id": cart.id,
        "items": serialized_items,
        "item_count": sum(i["quantity"] for i in serialized_items),
        "coupon_code": pricing["applied_coupon"].code if pricing["applied_coupon"] else None,
        "coupon_description": pricing["applied_coupon"].description if pricing["applied_coupon"] else None,
        "subtotal": pricing["subtotal"],
        "discount_amount": pricing["discount_amount"],
        "tax_amount": pricing["tax_amount"],
        "delivery_charge": pricing["delivery_charge"],
        "total_amount": pricing["total_amount"],
        "free_shipping_threshold": settings.FREE_SHIPPING_THRESHOLD,
    }


def resolve_checkout_items(
    db: Session,
    user_id: int,
    buy_now_item: Optional[DirectBuyItemIn],
) -> tuple[list[tuple[Product, int]], Optional[Cart]]:
    if buy_now_item:
        product = db.scalar(
            select(Product)
            .options(joinedload(Product.images), joinedload(Product.category))
            .where(Product.id == buy_now_item.product_id, Product.is_active.is_(True))
        )
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected product not found.")
        return [(product, buy_now_item.quantity)], None

    cart = get_or_create_cart(db, user_id)
    items = [(ci.product, ci.quantity) for ci in cart.items if ci.product and ci.product.is_active]
    if not items:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Your shopping cart is empty.")
    return items, cart


def _resolve_shipping_address(db: Session, user_id: int, payload: PlaceOrderRequest) -> dict:
    if payload.shipping_address:
        return payload.shipping_address.model_dump()
    if payload.address_id:
        addr = db.scalar(
            select(Address).where(Address.id == payload.address_id, Address.user_id == user_id)
        )
        if not addr:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected address not found.")
        return {
            "recipient_name": addr.recipient_name,
            "phone": addr.phone,
            "street_address": addr.street_address,
            "city": addr.city,
            "state": addr.state,
            "country": addr.country,
            "pin_code": addr.pin_code,
        }
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Please select or provide a delivery address.",
    )


def place_order(db: Session, user: User, payload: PlaceOrderRequest) -> Order:
    # 1. Duplicate / idempotency guard
    if payload.idempotency_key:
        existing = db.scalar(
            select(Order)
            .options(joinedload(Order.items), joinedload(Order.payment), joinedload(Order.invoice))
            .where(Order.idempotency_key == payload.idempotency_key, Order.user_id == user.id)
        )
        if existing:
            return existing

    # 2. Resolve items & address
    line_items, cart = resolve_checkout_items(db, user.id, payload.buy_now_item)
    shipping_address = _resolve_shipping_address(db, user.id, payload)

    # 3. Validate stock for every line item before confirming
    for product, qty in line_items:
        if product.stock < qty:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Insufficient stock for '{product.name}'. Available: {product.stock}.",
            )

    coupon_code = payload.coupon_code or (cart.coupon_code if cart else None)
    pricing = compute_pricing(db, line_items, coupon_code, strict_coupon=bool(payload.coupon_code))

    # 4. Validate payment
    now = utcnow()
    if payload.payment_method == "razorpay":
        verified = payment_service.verify_razorpay_signature(
            payload.razorpay_order_id,
            payload.razorpay_payment_id,
            payload.razorpay_signature,
        )
        if not verified:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Payment signature verification failed.",
            )
        payment_status = "Paid"
        order_status = "Order Confirmed"
        tracking_history = [
            {"status": "Order Placed", "timestamp": now.isoformat(), "note": "Order submitted by customer."},
            {
                "status": "Order Confirmed",
                "timestamp": now.isoformat(),
                "note": f"Online payment verified ({payload.razorpay_payment_id}).",
            },
        ]
    else:
        payment_status = "Pending (COD)"
        order_status = "Order Placed"
        tracking_history = [
            {
                "status": "Order Placed",
                "timestamp": now.isoformat(),
                "note": "Cash on Delivery order placed successfully.",
            }
        ]

    # 5. Create Order + OrderItems + decrement inventory
    order_number = f"SC-{now.strftime('%Y%m%d')}-{secrets.token_hex(3).upper()}"
    order = Order(
        order_number=order_number,
        user_id=user.id,
        status=order_status,
        payment_method=payload.payment_method,
        payment_status=payment_status,
        subtotal=pricing["subtotal"],
        discount_amount=pricing["discount_amount"],
        tax_amount=pricing["tax_amount"],
        delivery_charge=pricing["delivery_charge"],
        total_amount=pricing["total_amount"],
        coupon_code=pricing["applied_coupon"].code if pricing["applied_coupon"] else None,
        idempotency_key=payload.idempotency_key,
        shipping_address=shipping_address,
        tracking_history=tracking_history,
    )
    db.add(order)
    db.flush()

    for product, qty in line_items:
        summary = serialize_product_summary(product)
        unit_price = summary["effective_price"]
        db.add(
            OrderItem(
                order_id=order.id,
                product_id=product.id,
                product_name=product.name,
                product_sku=product.sku,
                product_image=summary["primary_image"],
                unit_price=unit_price,
                quantity=qty,
                total_price=round(unit_price * qty, 2),
            )
        )
        product.stock -= qty
        product.sales_count += qty

    if pricing["applied_coupon"]:
        pricing["applied_coupon"].used_count += 1

    payment = Payment(
        order_id=order.id,
        provider=payload.payment_method,
        razorpay_order_id=payload.razorpay_order_id,
        razorpay_payment_id=payload.razorpay_payment_id,
        razorpay_signature=payload.razorpay_signature,
        amount=pricing["total_amount"],
        currency="INR",
        status="Paid" if payload.payment_method == "razorpay" else "Pending",
        paid_at=now if payload.payment_method == "razorpay" else None,
    )
    db.add(payment)

    # Clear cart if checkout was from cart
    if cart:
        for cart_item in list(cart.items):
            db.delete(cart_item)
        cart.coupon_code = None

    db.commit()

    # Load full order for invoice generation
    order = db.scalar(
        select(Order)
        .options(joinedload(Order.items), joinedload(Order.payment), joinedload(Order.invoice))
        .where(Order.id == order.id)
    )

    invoice_number = f"INV-{now.strftime('%Y%m%d')}-{order.id:05d}"
    pdf_path: Path = generate_invoice_pdf(order, user, invoice_number)
    invoice = Invoice(
        order_id=order.id,
        invoice_number=invoice_number,
        pdf_path=str(pdf_path),
        issued_at=now,
    )
    db.add(invoice)
    db.commit()
    db.refresh(order)

    if user.email_notifications:
        email_service.send_order_confirmation_email(
            to_email=user.email,
            name=user.name,
            order_number=order.order_number,
            total_amount=float(order.total_amount),
            payment_method=order.payment_method,
            invoice_pdf_path=pdf_path,
        )
        if payload.payment_method == "razorpay" and payload.razorpay_payment_id:
            email_service.send_payment_confirmation_email(
                to_email=user.email,
                name=user.name,
                order_number=order.order_number,
                amount=float(order.total_amount),
                payment_id=payload.razorpay_payment_id,
            )

    return db.scalar(
        select(Order)
        .options(joinedload(Order.items), joinedload(Order.payment), joinedload(Order.invoice))
        .where(Order.id == order.id)
    )
