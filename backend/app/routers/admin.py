from datetime import datetime, timezone
import re
import secrets
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import require_admin
from app.models.catalog import Category, Product, ProductImage
from app.models.commerce import Coupon, Order
from app.models.user import User
from app.schemas.admin import (
    AdminAnalyticsOut,
    AdminCategoryCreate,
    AdminCategoryUpdate,
    AdminCouponCreate,
    AdminCouponOut,
    AdminProductCreate,
    AdminProductUpdate,
    AdminUserOut,
)
from app.schemas.catalog import CategoryOut, ProductSummaryOut
from app.schemas.order import OrderOut, OrderStatusUpdateRequest
from app.services.email_service import email_service
from app.services.recommendation_service import serialize_product_summary


router = APIRouter(prefix="/admin", tags=["Admin Dashboard"])

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or f"item-{secrets.token_hex(3)}"


@router.get("/analytics", response_model=AdminAnalyticsOut)
def get_admin_analytics(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    orders = db.scalars(select(Order).order_by(Order.created_at.desc())).all()
    products = db.scalars(
        select(Product).options(joinedload(Product.category), joinedload(Product.images))
    ).unique().all()
    users = db.scalars(select(User)).all()

    total_revenue = round(
        sum(float(o.total_amount) for o in orders if o.status != "Cancelled"),
        2,
    )
    orders_by_status: dict[str, int] = {}
    for order in orders:
        orders_by_status[order.status] = orders_by_status.get(order.status, 0) + 1

    popular = sorted(products, key=lambda p: (p.sales_count, p.rating_avg), reverse=True)[:6]
    popular_products = [
        {
            "id": p.id,
            "name": p.name,
            "sku": p.sku,
            "sales_count": p.sales_count,
            "stock": p.stock,
            "price": float(p.discount_price or p.price),
            "primary_image": serialize_product_summary(p)["primary_image"],
        }
        for p in popular
    ]

    recent_orders = [
        {
            "id": o.id,
            "order_number": o.order_number,
            "status": o.status,
            "payment_status": o.payment_status,
            "total_amount": float(o.total_amount),
            "created_at": o.created_at.isoformat(),
        }
        for o in orders[:8]
    ]

    return AdminAnalyticsOut(
        total_revenue=total_revenue,
        total_orders=len(orders),
        total_users=len(users),
        total_products=len([p for p in products if p.is_active]),
        low_stock_count=len([p for p in products if p.is_active and p.stock <= 5]),
        orders_by_status=orders_by_status,
        popular_products=popular_products,
        recent_orders=recent_orders,
    )


@router.post("/upload-image")
async def upload_product_image(
    file: UploadFile = File(...),
    _admin: User = Depends(require_admin),
):
    ext = Path(file.filename or "image.png").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Allowed: jpg, jpeg, png, webp, gif.",
        )

    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image size must be 5 MB or smaller.",
        )

    filename = f"prod_{secrets.token_hex(8)}{ext}"
    dest = settings.upload_path / filename
    dest.write_bytes(content)

    return {"image_url": f"/uploads/{filename}", "filename": filename}


@router.get("/products", response_model=list[ProductSummaryOut])
def admin_list_products(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    products = db.scalars(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .order_by(Product.created_at.desc())
    ).unique().all()
    return [serialize_product_summary(p) for p in products]


@router.post("/products", response_model=ProductSummaryOut, status_code=status.HTTP_201_CREATED)
def admin_create_product(
    payload: AdminProductCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    category = db.get(Category, payload.category_id)
    if not category:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")

    if payload.discount_price is not None and payload.discount_price >= payload.price:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Discount price must be lower than regular price.",
        )

    if db.scalar(select(Product).where(Product.sku == payload.sku.strip())):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="SKU already exists.")

    slug = _slugify(payload.slug or payload.name)
    if db.scalar(select(Product).where(Product.slug == slug)):
        slug = f"{slug}-{secrets.token_hex(2)}"

    product = Product(
        category_id=payload.category_id,
        name=payload.name.strip(),
        slug=slug,
        brand=payload.brand.strip(),
        description=payload.description.strip(),
        price=payload.price,
        discount_price=payload.discount_price,
        stock=payload.stock,
        sku=payload.sku.strip(),
        tags=payload.tags,
        specifications=payload.specifications,
        is_featured=payload.is_featured,
        is_trending=payload.is_trending,
        is_active=payload.is_active,
    )
    db.add(product)
    db.flush()

    for idx, img in enumerate(payload.images):
        db.add(
            ProductImage(
                product_id=product.id,
                image_url=img.image_url,
                alt_text=img.alt_text or product.name,
                is_primary=img.is_primary or idx == 0,
                sort_order=img.sort_order if img.sort_order else idx,
            )
        )

    db.commit()
    product = db.scalar(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.id == product.id)
    )
    return serialize_product_summary(product)


@router.put("/products/{product_id}", response_model=ProductSummaryOut)
def admin_update_product(
    product_id: int,
    payload: AdminProductUpdate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.id == product_id)
    )
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    data = payload.model_dump(exclude_unset=True)
    images_payload = data.pop("images", None)

    for key, value in data.items():
        setattr(product, key, value.strip() if isinstance(value, str) else value)

    if images_payload is not None:
        for old in list(product.images):
            db.delete(old)
        db.flush()
        for idx, img in enumerate(images_payload):
            db.add(
                ProductImage(
                    product_id=product.id,
                    image_url=img["image_url"],
                    alt_text=img.get("alt_text") or product.name,
                    is_primary=bool(img.get("is_primary") or idx == 0),
                    sort_order=img.get("sort_order", idx),
                )
            )

    db.commit()
    product = db.scalar(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.id == product_id)
    )
    return serialize_product_summary(product)


@router.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_product(
    product_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    db.delete(product)
    db.commit()


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def admin_create_category(
    payload: AdminCategoryCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    slug = _slugify(payload.slug)
    if db.scalar(select(Category).where((Category.slug == slug) | (Category.name == payload.name.strip()))):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Category already exists.")

    cat = Category(
        name=payload.name.strip(),
        slug=slug,
        description=payload.description,
        image_url=payload.image_url,
        icon_name=payload.icon_name,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


@router.put("/categories/{category_id}", response_model=CategoryOut)
def admin_update_category(
    category_id: int,
    payload: AdminCategoryUpdate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cat = db.get(Category, category_id)
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")

    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(cat, key, value.strip() if isinstance(value, str) else value)
    db.commit()
    db.refresh(cat)
    return cat


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_category(
    category_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cat = db.get(Category, category_id)
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")
    has_products = db.scalar(select(Product.id).where(Product.category_id == category_id))
    if has_products:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete category that still contains products.",
        )
    db.delete(cat)
    db.commit()


@router.get("/users", response_model=list[AdminUserOut])
def admin_list_users(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    users = db.scalars(select(User).options(joinedload(User.orders)).order_by(User.created_at.desc())).unique().all()
    results: list[AdminUserOut] = []
    for u in users:
        valid_orders = [o for o in u.orders if o.status != "Cancelled"]
        results.append(
            AdminUserOut(
                id=u.id,
                name=u.name,
                email=u.email,
                role=u.role,
                auth_provider=u.auth_provider,
                is_active=u.is_active,
                is_profile_completed=u.is_profile_completed,
                created_at=u.created_at,
                order_count=len(u.orders),
                total_spent=round(sum(float(o.total_amount) for o in valid_orders), 2),
            )
        )
    return results


@router.get("/orders", response_model=list[OrderOut])
def admin_list_orders(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return db.scalars(
        select(Order)
        .options(joinedload(Order.items), joinedload(Order.payment), joinedload(Order.invoice))
        .order_by(Order.created_at.desc())
    ).unique().all()


@router.put("/orders/{order_id}/status", response_model=OrderOut)
def admin_update_order_status(
    order_id: int,
    payload: OrderStatusUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order)
        .options(joinedload(Order.items), joinedload(Order.payment), joinedload(Order.invoice))
        .where(Order.id == order_id)
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    now = datetime.now(timezone.utc)
    order.status = payload.status
    if payload.status == "Delivered" and order.payment_method == "cod":
        order.payment_status = "Paid"
        if order.payment:
            order.payment.status = "Paid"
            order.payment.paid_at = now

    history = list(order.tracking_history or [])
    history.append(
        {
            "status": payload.status,
            "timestamp": now.isoformat(),
            "note": payload.note or f"Status updated to {payload.status} by SmartCart operations.",
        }
    )
    order.tracking_history = history
    db.commit()

    customer = db.get(User, order.user_id)
    if customer and customer.email_notifications:
        email_service.send_order_status_email(
            to_email=customer.email,
            name=customer.name,
            order_number=order.order_number,
            new_status=payload.status,
        )

    return db.scalar(
        select(Order)
        .options(joinedload(Order.items), joinedload(Order.payment), joinedload(Order.invoice))
        .where(Order.id == order_id)
    )


@router.get("/coupons", response_model=list[AdminCouponOut])
def admin_list_coupons(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return db.scalars(select(Coupon).order_by(Coupon.created_at.desc())).all()


@router.post("/coupons", response_model=AdminCouponOut, status_code=status.HTTP_201_CREATED)
def admin_create_coupon(
    payload: AdminCouponCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    code = payload.code.strip().upper()
    if db.scalar(select(Coupon).where(Coupon.code == code)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Coupon code already exists.")

    coupon = Coupon(
        code=code,
        description=payload.description,
        discount_type=payload.discount_type,
        discount_value=payload.discount_value,
        min_order_amount=payload.min_order_amount,
        max_discount_amount=payload.max_discount_amount,
        valid_until=payload.valid_until,
        usage_limit=payload.usage_limit,
        is_active=payload.is_active,
    )
    db.add(coupon)
    db.commit()
    db.refresh(coupon)
    return coupon


@router.put("/coupons/{coupon_id}/toggle", response_model=AdminCouponOut)
def admin_toggle_coupon(
    coupon_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    coupon = db.get(Coupon, coupon_id)
    if not coupon:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coupon not found.")
    coupon.is_active = not coupon.is_active
    db.commit()
    db.refresh(coupon)
    return coupon


@router.delete("/coupons/{coupon_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_coupon(
    coupon_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    coupon = db.get(Coupon, coupon_id)
    if not coupon:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coupon not found.")
    db.delete(coupon)
    db.commit()
