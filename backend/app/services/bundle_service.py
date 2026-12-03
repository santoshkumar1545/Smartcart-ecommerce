from datetime import datetime, timezone
import re
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.catalog import Product
from app.models.commerce import Coupon
from app.models.user import User, UserPreference
from app.services.recommendation_service import serialize_product_summary


GOAL_PROFILES = {
    "work from home": {
        "categories": ["electronics", "accessories", "books-education", "home-kitchen"],
        "keywords": ["keyboard", "wireless", "desk", "light", "backpack", "software", "kettle"],
        "slots": ["Primary Tech", "Workspace Upgrade", "Ambient & Comfort", "Carry & Knowledge"],
    },
    "home barista": {
        "categories": ["home-kitchen", "electronics", "books-education", "accessories"],
        "keywords": ["coffee", "espresso", "kettle", "cookware", "light", "minimalist"],
        "slots": ["Brewing Core", "Kitchen Craft", "Ambient Mood", "Lifestyle Pairing"],
    },
    "fitness": {
        "categories": ["sports-fitness", "fashion", "electronics", "accessories"],
        "keywords": ["yoga", "dumbbell", "smartwatch", "sneakers", "fitness", "gym"],
        "slots": ["Training Gear", "Wearable / Footwear", "Active Apparel", "Recovery & Carry"],
    },
    "minimalist wardrobe": {
        "categories": ["fashion", "accessories", "electronics"],
        "keywords": ["linen", "cotton", "sneakers", "minimalist", "backpack", "earbuds"],
        "slots": ["Core Apparel", "Footwear", "Everyday Carry", "Audio Essential"],
    },
    "student": {
        "categories": ["books-education", "electronics", "accessories", "fashion"],
        "keywords": ["book", "architecture", "design", "keyboard", "backpack", "earbuds"],
        "slots": ["Learning Essential", "Study Tech", "Daily Carry", "Comfort Essential"],
    },
}


def _find_best_coupon(db: Session, subtotal: float) -> tuple[Optional[str], float]:
    if subtotal <= 0:
        return None, 0.0
    now = datetime.now(timezone.utc)
    coupons = db.scalars(select(Coupon).where(Coupon.is_active.is_(True))).all()

    best_code: Optional[str] = None
    best_discount = 0.0
    for cp in coupons:
        if cp.valid_until:
            vu = cp.valid_until if cp.valid_until.tzinfo else cp.valid_until.replace(tzinfo=timezone.utc)
            if vu < now:
                continue
        if cp.usage_limit is not None and cp.used_count >= cp.usage_limit:
            continue
        if subtotal < float(cp.min_order_amount):
            continue

        if cp.discount_type == "percentage":
            disc = subtotal * (float(cp.discount_value) / 100.0)
        else:
            disc = float(cp.discount_value)
        if cp.max_discount_amount is not None:
            disc = min(disc, float(cp.max_discount_amount))
        disc = round(min(disc, subtotal), 2)

        if disc > best_discount:
            best_discount = disc
            best_code = cp.code

    return best_code, best_discount


def build_smart_bundle(
    db: Session,
    user: Optional[User],
    goal: str,
    max_budget: float,
    max_items: int = 4,
) -> dict:
    products = db.scalars(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.is_active.is_(True), Product.stock > 0)
    ).unique().all()

    if not products:
        return {
            "goal": goal,
            "max_budget": max_budget,
            "slots": [],
            "subtotal": 0.0,
            "product_savings": 0.0,
            "recommended_coupon": None,
            "coupon_discount": 0.0,
            "final_estimated_total": 0.0,
            "budget_remaining": max_budget,
            "spoken_summary": "No in-stock products available to build a bundle.",
        }

    goal_lower = goal.lower()
    goal_tokens = set(re.findall(r"[a-z0-9]{3,}", goal_lower))

    matched_profile = None
    for key, profile in GOAL_PROFILES.items():
        if key in goal_lower or any(tok in key for tok in goal_tokens):
            matched_profile = profile
            break

    fav_brands: set[str] = set()
    pref_cats: set[str] = set()
    if user:
        prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
        if prefs:
            fav_brands = {b.strip().lower() for b in (prefs.favorite_brands or [])}
            pref_cats = {c.strip().lower() for c in (prefs.preferred_categories or [])}

    # Score every product against goal + user profile
    scored: list[tuple[float, Product, str]] = []
    for p in products:
        summary = serialize_product_summary(p)
        eff_price = summary["effective_price"]
        if eff_price > max_budget:
            continue

        score = float(p.rating_avg or 0) * 4.0 + min(p.sales_count * 0.1, 8.0)
        cat_slug = (p.category.slug if p.category else "").lower()
        cat_name = (p.category.name if p.category else "").lower()
        haystack = f"{p.name} {p.brand} {p.description} {cat_name} {' '.join(p.tags or [])}".lower()

        reasons = []
        if matched_profile:
            if cat_slug in matched_profile["categories"]:
                score += 25.0
                reasons.append(f"Fits {goal}")
            kw_hits = sum(1 for kw in matched_profile["keywords"] if kw in haystack)
            score += kw_hits * 12.0

        token_hits = sum(1 for tok in goal_tokens if tok in haystack)
        if token_hits:
            score += token_hits * 18.0
            reasons.append(f"Matches '{goal}'")

        if p.brand.lower() in fav_brands:
            score += 14.0
            reasons.append(f"Favorite brand {p.brand}")
        if any(pc in cat_name or pc in cat_slug for pc in pref_cats):
            score += 10.0

        reason_text = reasons[0] if reasons else "High-rated kit match"
        scored.append((score, p, reason_text))

    scored.sort(key=lambda item: item[0], reverse=True)

    # Select diverse categories within max_budget
    chosen: list[tuple[Product, str]] = []
    used_ids: set[int] = set()
    used_categories: set[int] = set()
    running_total = 0.0

    # Pass 1: maximize category diversity while staying under budget
    for _, prod, reason in scored:
        if len(chosen) >= max_items:
            break
        eff = serialize_product_summary(prod)["effective_price"]
        if prod.category_id in used_categories:
            continue
        if running_total + eff <= max_budget:
            chosen.append((prod, reason))
            used_ids.add(prod.id)
            used_categories.add(prod.category_id)
            running_total += eff

    # Pass 2: fill remaining slots if budget allows
    if len(chosen) < max_items:
        for _, prod, reason in scored:
            if len(chosen) >= max_items:
                break
            if prod.id in used_ids:
                continue
            eff = serialize_product_summary(prod)["effective_price"]
            if running_total + eff <= max_budget:
                chosen.append((prod, reason))
                used_ids.add(prod.id)
                running_total += eff

    # Fallback: if budget was tight and nothing fit multi-item, pick cheapest fitting items
    if not chosen and scored:
        cheapest = sorted(scored, key=lambda item: serialize_product_summary(item[1])["effective_price"])
        for _, prod, reason in cheapest[:max_items]:
            eff = serialize_product_summary(prod)["effective_price"]
            if running_total + eff <= max_budget:
                chosen.append((prod, reason))
                used_ids.add(prod.id)
                running_total += eff

    slot_labels = (
        matched_profile["slots"]
        if matched_profile
        else ["Core Pick", "Essential Add-on", "Smart Upgrade", "Bonus Companion", "Extra Pick", "Final Touch"]
    )

    slots_out = []
    subtotal = 0.0
    mrp_total = 0.0
    for idx, (prod, reason) in enumerate(chosen):
        selected_summary = serialize_product_summary(prod, reason=reason)
        subtotal += selected_summary["effective_price"]
        mrp_total += selected_summary["price"]

        # Up to 3 swap alternatives in the same category or within budget slack
        max_alt_price = selected_summary["effective_price"] + max(0.0, max_budget - running_total)
        alts = []
        for _, cand, cand_reason in scored:
            if cand.id == prod.id or cand.id in used_ids:
                continue
            cand_summary = serialize_product_summary(cand, reason=cand_reason)
            if cand_summary["effective_price"] <= max_alt_price and (
                cand.category_id == prod.category_id or len(alts) < 2
            ):
                alts.append(cand_summary)
            if len(alts) >= 3:
                break

        slots_out.append(
            {
                "slot_label": slot_labels[idx] if idx < len(slot_labels) else f"Kit Item {idx + 1}",
                "selected": selected_summary,
                "alternatives": alts,
            }
        )

    subtotal = round(subtotal, 2)
    product_savings = round(max(0.0, mrp_total - subtotal), 2)
    coupon_code, coupon_discount = _find_best_coupon(db, subtotal)
    final_total = round(max(0.0, subtotal - coupon_discount), 2)
    budget_remaining = round(max(0.0, max_budget - final_total), 2)

    spoken_summary = (
        f"Built a {len(slots_out)}-item SmartBundle for {goal}. "
        f"Bundle subtotal is {int(round(subtotal))} rupees"
        + (
            f", with coupon {coupon_code} saving an extra {int(round(coupon_discount))} rupees for a final total of {int(round(final_total))} rupees."
            if coupon_code
            else "."
        )
    )

    return {
        "goal": goal,
        "max_budget": max_budget,
        "slots": slots_out,
        "subtotal": subtotal,
        "product_savings": product_savings,
        "recommended_coupon": coupon_code,
        "coupon_discount": coupon_discount,
        "final_estimated_total": final_total,
        "budget_remaining": budget_remaining,
        "spoken_summary": spoken_summary,
    }
