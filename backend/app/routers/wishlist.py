from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.catalog import Product, Wishlist
from app.models.user import User
from app.schemas.catalog import WishlistItemOut
from app.services.recommendation_service import serialize_product_summary


router = APIRouter(prefix="/wishlist", tags=["Wishlist"])


@router.get("", response_model=list[WishlistItemOut])
def get_wishlist(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(Wishlist)
        .options(
            joinedload(Wishlist.product).joinedload(Product.category),
            joinedload(Wishlist.product).joinedload(Product.images),
        )
        .where(Wishlist.user_id == current_user.id)
        .order_by(Wishlist.created_at.desc())
    ).unique().all()

    return [
        WishlistItemOut(
            id=row.id,
            product_id=row.product_id,
            created_at=row.created_at,
            product=serialize_product_summary(row.product),
        )
        for row in rows
        if row.product and row.product.is_active
    ]


@router.post("/{product_id}", response_model=WishlistItemOut, status_code=status.HTTP_201_CREATED)
def add_to_wishlist(
    product_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.id == product_id, Product.is_active.is_(True))
    )
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    existing = db.scalar(
        select(Wishlist).where(Wishlist.user_id == current_user.id, Wishlist.product_id == product_id)
    )
    if existing:
        return WishlistItemOut(
            id=existing.id,
            product_id=existing.product_id,
            created_at=existing.created_at,
            product=serialize_product_summary(product),
        )

    row = Wishlist(user_id=current_user.id, product_id=product_id)
    db.add(row)
    db.commit()
    db.refresh(row)
    return WishlistItemOut(
        id=row.id,
        product_id=row.product_id,
        created_at=row.created_at,
        product=serialize_product_summary(product),
    )


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_from_wishlist(
    product_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.scalar(
        select(Wishlist).where(Wishlist.user_id == current_user.id, Wishlist.product_id == product_id)
    )
    if row:
        db.delete(row)
        db.commit()
