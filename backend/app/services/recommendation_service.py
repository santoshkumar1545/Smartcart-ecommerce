from abc import ABC, abstractmethod
from collections import Counter
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.catalog import Product, ProductView, Wishlist
from app.models.commerce import Order, OrderItem
from app.models.user import User, UserPreference


def serialize_product_summary(
    product: Product,
    reason: Optional[str] = None,
) -> dict:
    price = float(product.price)
    discount_price = float(product.discount_price) if product.discount_price is not None else None
    effective_price = discount_price if (discount_price is not None and discount_price < price) else price
    discount_percent = (
        round(((price - effective_price) / price) * 100) if price > 0 and effective_price < price else 0
    )

    primary_image = None
    if product.images:
        primaries = [img for img in product.images if img.is_primary]
        primary_image = (primaries[0] if primaries else product.images[0]).image_url

    return {
        "id": product.id,
        "category_id": product.category_id,
        "category_name": product.category.name if product.category else "",
        "category_slug": product.category.slug if product.category else "",
        "name": product.name,
        "slug": product.slug,
        "brand": product.brand,
        "price": price,
        "discount_price": discount_price,
        "effective_price": effective_price,
        "discount_percent": discount_percent,
        "stock": product.stock,
        "sku": product.sku,
        "tags": product.tags or [],
        "rating_avg": float(product.rating_avg or 0.0),
        "rating_count": int(product.rating_count or 0),
        "sales_count": int(product.sales_count or 0),
        "is_featured": product.is_featured,
        "is_trending": product.is_trending,
        "is_active": product.is_active,
        "primary_image": primary_image,
        "recommendation_reason": reason,
    }


class BaseRecommender(ABC):
    """Strategy interface so future ML/vector recommenders can swap in cleanly."""

    @abstractmethod
    def recommend_for_user(
        self,
        db: Session,
        user: Optional[User],
        limit: int = 8,
    ) -> list[dict]:
        raise NotImplementedError

    @abstractmethod
    def related_products(
        self,
        db: Session,
        product: Product,
        user: Optional[User] = None,
        limit: int = 4,
    ) -> list[dict]:
        raise NotImplementedError


class RuleBasedRecommender(BaseRecommender):
    """Rule-based multi-signal scorer using preferences, views, purchases, wishlist, and budget."""

    def recommend_for_user(
        self,
        db: Session,
        user: Optional[User],
        limit: int = 8,
    ) -> list[dict]:
        products = db.scalars(
            select(Product)
            .options(joinedload(Product.category), joinedload(Product.images))
            .where(Product.is_active.is_(True), Product.stock > 0)
        ).unique().all()

        if not products:
            return []

        if not user:
            ranked = sorted(
                products,
                key=lambda p: (p.is_featured, p.rating_avg * 2 + min(p.sales_count, 50) * 0.1),
                reverse=True,
            )
            return [serialize_product_summary(p, "Top rated pick") for p in ranked[:limit]]

        prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))

        viewed_rows = db.scalars(
            select(ProductView)
            .where(ProductView.user_id == user.id)
            .order_by(ProductView.viewed_at.desc())
            .limit(25)
        ).all()
        viewed_product_ids = {v.product_id for v in viewed_rows}

        wishlist_ids = set(
            db.scalars(select(Wishlist.product_id).where(Wishlist.user_id == user.id)).all()
        )

        purchased_items = db.scalars(
            select(OrderItem)
            .join(Order, OrderItem.order_id == Order.id)
            .where(Order.user_id == user.id, Order.status != "Cancelled")
        ).all()
        purchased_product_ids = {item.product_id for item in purchased_items if item.product_id}

        product_by_id = {p.id: p for p in products}
        affinitive_category_counts: Counter[int] = Counter()
        affinitive_brand_counts: Counter[str] = Counter()

        for pid in viewed_product_ids | wishlist_ids | purchased_product_ids:
            prod = product_by_id.get(pid)
            if prod:
                affinitive_category_counts[prod.category_id] += 1
                affinitive_brand_counts[prod.brand.lower()] += 1

        preferred_cat_tokens: set[str] = set()
        preferred_sub_tokens: set[str] = set()
        preferred_brands: set[str] = set()
        budget_min = 0.0
        budget_max = 1_000_000.0

        if prefs:
            preferred_cat_tokens = {c.strip().lower() for c in (prefs.preferred_categories or [])}
            all_sub = (
                (prefs.fashion_preferences or [])
                + (prefs.electronics_preferences or [])
                + (prefs.home_kitchen_preferences or [])
                + (prefs.sports_fitness_preferences or [])
                + (prefs.books_education_preferences or [])
            )
            preferred_sub_tokens = {t.strip().lower() for t in all_sub}
            preferred_brands = {b.strip().lower() for b in (prefs.favorite_brands or [])}
            budget_min = float(prefs.budget_min or 0)
            budget_max = float(prefs.budget_max or 1_000_000)

        scored: list[tuple[float, Product, str]] = []
        for product in products:
            score = 0.0
            reasons: list[str] = []

            cat_name = (product.category.name if product.category else "").lower()
            cat_slug = (product.category.slug if product.category else "").lower()
            brand_lower = product.brand.lower()
            tags_lower = {str(t).lower() for t in (product.tags or [])}
            effective_price = (
                float(product.discount_price)
                if product.discount_price is not None and float(product.discount_price) < float(product.price)
                else float(product.price)
            )

            # 1. Explicit category preference
            if any(tok in cat_name or tok in cat_slug for tok in preferred_cat_tokens):
                score += 35.0
                reasons.append(f"Matches your {product.category.name} interest")

            # 2. Sub-category / style tag overlap
            tag_hits = sum(
                1
                for tok in preferred_sub_tokens
                if tok in tags_lower or tok in product.name.lower() or tok in product.description.lower()
            )
            if tag_hits:
                score += min(tag_hits * 12.0, 30.0)
                reasons.append("Aligned with your style & feature preferences")

            # 3. Favorite brands + brands from past orders/views/wishlist
            if brand_lower in preferred_brands:
                score += 22.0
                reasons.append(f"From your favorite brand {product.brand}")
            elif affinitive_brand_counts.get(brand_lower, 0) > 0:
                score += min(affinitive_brand_counts[brand_lower] * 7.0, 15.0)
                reasons.append(f"Similar to {product.brand} items you explored")

            # 4. Category affinity from views, wishlist, and past purchases
            if affinitive_category_counts.get(product.category_id, 0) > 0:
                score += min(affinitive_category_counts[product.category_id] * 6.0, 18.0)
                if not reasons:
                    reasons.append("Based on your recent browsing & purchases")

            # 5. Budget fit
            if budget_min <= effective_price <= budget_max:
                score += 14.0
            elif effective_price > budget_max * 1.25:
                score -= 10.0

            # 6. Wishlist boost (saved items) or slight penalty if already purchased
            if product.id in wishlist_ids:
                score += 8.0
            if product.id in purchased_product_ids:
                score -= 12.0

            # 7. Quality & popularity baseline
            score += float(product.rating_avg or 0) * 2.5
            score += min(float(product.sales_count or 0) * 0.15, 10.0)
            if product.discount_price is not None and float(product.discount_price) < float(product.price):
                score += 4.0

            reason_text = reasons[0] if reasons else "Curated for your SmartCart profile"
            scored.append((score, product, reason_text))

        scored.sort(key=lambda item: item[0], reverse=True)
        return [serialize_product_summary(prod, reason) for _, prod, reason in scored[:limit]]

    def related_products(
        self,
        db: Session,
        product: Product,
        user: Optional[User] = None,
        limit: int = 4,
    ) -> list[dict]:
        candidates = db.scalars(
            select(Product)
            .options(joinedload(Product.category), joinedload(Product.images))
            .where(Product.is_active.is_(True), Product.id != product.id, Product.stock > 0)
        ).unique().all()

        target_tags = {str(t).lower() for t in (product.tags or [])}
        target_price = float(product.discount_price or product.price)

        scored: list[tuple[float, Product]] = []
        for cand in candidates:
            score = 0.0
            if cand.category_id == product.category_id:
                score += 40.0
            if cand.brand.lower() == product.brand.lower():
                score += 15.0
            cand_tags = {str(t).lower() for t in (cand.tags or [])}
            score += len(target_tags & cand_tags) * 8.0

            cand_price = float(cand.discount_price or cand.price)
            if target_price > 0:
                diff_ratio = abs(cand_price - target_price) / target_price
                score += max(0.0, 10.0 - diff_ratio * 10.0)

            score += float(cand.rating_avg or 0) * 2.0
            scored.append((score, cand))

        scored.sort(key=lambda item: item[0], reverse=True)
        return [serialize_product_summary(prod, "Related item") for _, prod in scored[:limit]]


recommender_engine: BaseRecommender = RuleBasedRecommender()
