from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.catalog import Product
from app.models.commerce import CartItem
from app.models.user import User
from app.schemas.cart import (
    ApplyCouponRequest,
    CartItemAddRequest,
    CartItemUpdateRequest,
    CartOut,
)
from app.services import order_service


router = APIRouter(prefix="/cart", tags=["Shopping Cart"])


@router.get("", response_model=CartOut)
def get_cart(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = order_service.get_or_create_cart(db, current_user.id)
    return order_service.serialize_cart(db, cart)


@router.post("/items", response_model=CartOut, status_code=status.HTTP_201_CREATED)
def add_cart_item(
    payload: CartItemAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product)
        .options(joinedload(Product.images), joinedload(Product.category))
        .where(Product.id == payload.product_id, Product.is_active.is_(True))
    )
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    if product.stock < 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Product is currently out of stock.")

    cart = order_service.get_or_create_cart(db, current_user.id)
    existing = db.scalar(
        select(CartItem).where(CartItem.cart_id == cart.id, CartItem.product_id == product.id)
    )
    new_qty = (existing.quantity if existing else 0) + payload.quantity
    if new_qty > product.stock:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only {product.stock} unit(s) available in stock.",
        )

    if existing:
        existing.quantity = new_qty
    else:
        db.add(CartItem(cart_id=cart.id, product_id=product.id, quantity=payload.quantity))

    db.commit()
    db.expire_all()
    cart = order_service.get_or_create_cart(db, current_user.id)
    return order_service.serialize_cart(db, cart)


@router.put("/items/{item_id}", response_model=CartOut)
def update_cart_item(
    item_id: int,
    payload: CartItemUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = order_service.get_or_create_cart(db, current_user.id)
    item = db.scalar(select(CartItem).where(CartItem.id == item_id, CartItem.cart_id == cart.id))
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cart item not found.")

    if payload.quantity == 0:
        db.delete(item)
    else:
        product = db.get(Product, item.product_id)
        if not product or not product.is_active:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product unavailable.")
        if payload.quantity > product.stock:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Only {product.stock} unit(s) available in stock.",
            )
        item.quantity = payload.quantity

    db.commit()
    db.expire_all()
    cart = order_service.get_or_create_cart(db, current_user.id)
    return order_service.serialize_cart(db, cart)


@router.delete("/items/{item_id}", response_model=CartOut)
def remove_cart_item(
    item_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = order_service.get_or_create_cart(db, current_user.id)
    item = db.scalar(select(CartItem).where(CartItem.id == item_id, CartItem.cart_id == cart.id))
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cart item not found.")

    db.delete(item)
    db.commit()
    db.expire_all()
    cart = order_service.get_or_create_cart(db, current_user.id)
    return order_service.serialize_cart(db, cart)


@router.post("/apply-coupon", response_model=CartOut)
def apply_coupon(
    payload: ApplyCouponRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = order_service.get_or_create_cart(db, current_user.id)
    line_items = [(ci.product, ci.quantity) for ci in cart.items if ci.product and ci.product.is_active]
    if not line_items:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Add items to cart before applying a coupon.")

    pricing = order_service.compute_pricing(db, line_items, payload.code, strict_coupon=True)
    cart.coupon_code = pricing["applied_coupon"].code
    db.commit()
    db.expire_all()
    cart = order_service.get_or_create_cart(db, current_user.id)
    return order_service.serialize_cart(db, cart)


@router.delete("/coupon", response_model=CartOut)
def remove_coupon(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = order_service.get_or_create_cart(db, current_user.id)
    cart.coupon_code = None
    db.commit()
    db.expire_all()
    cart = order_service.get_or_create_cart(db, current_user.id)
    return order_service.serialize_cart(db, cart)
