import re
from typing import Optional

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.catalog import Category, Product
from app.services.recommendation_service import serialize_product_summary


FILLER_PATTERN = re.compile(
    r"\b(please|can you|could you|i want to|i need|show me|find me|search for|look for|buy|get me|products?|items?)\b",
    re.IGNORECASE,
)

PRICE_UNDER_PATTERN = re.compile(
    r"\b(?:under|below|less than|cheaper than|max|within|up to)\s*(?:rs\.?|rupees|inr|₹)?\s*(\d[\d,]*)\b",
    re.IGNORECASE,
)

PRICE_OVER_PATTERN = re.compile(
    r"\b(?:above|over|more than|min|starting)\s*(?:rs\.?|rupees|inr|₹)?\s*(\d[\d,]*)\b",
    re.IGNORECASE,
)


def parse_and_search_voice_query(
    db: Session,
    transcript: str,
    limit: int = 8,
) -> dict:
    raw = (transcript or "").strip()
    lower = raw.lower()

    # Detect spoken navigation intents first
    nav_intents = [
        (["go to cart", "open cart", "my cart", "view cart", "shopping cart"], "/cart", "Opening your shopping cart."),
        (["go to checkout", "checkout", "place order"], "/checkout", "Opening checkout."),
        (["my orders", "track order", "order history", "go to orders"], "/account/orders", "Opening your orders and tracking page."),
        (["wishlist", "saved items", "favorites"], "/account/wishlist", "Opening your saved wishlist."),
        (["my profile", "my account", "account settings"], "/account/profile", "Opening your account profile."),
        (["go home", "home page", "dashboard", "main page"], "/", "Navigating to the SmartCart home dashboard."),
        (["all products", "open catalog", "browse catalog"], "/catalog", "Opening the full product catalog."),
    ]
    for phrases, route, spoken in nav_intents:
        if any(phrase in lower for phrase in phrases):
            return {
                "transcript": raw,
                "intent": "navigate",
                "target_route": route,
                "interpreted_keywords": "",
                "max_price": None,
                "min_price": None,
                "spoken_summary": spoken,
                "results": [],
            }

    # Extract price constraints if spoken
    max_price: Optional[float] = None
    min_price: Optional[float] = None

    m_under = PRICE_UNDER_PATTERN.search(raw)
    if m_under:
        max_price = float(m_under.group(1).replace(",", ""))

    m_over = PRICE_OVER_PATTERN.search(raw)
    if m_over:
        min_price = float(m_over.group(1).replace(",", ""))

    # Clean transcript down to meaningful search keywords
    cleaned = PRICE_UNDER_PATTERN.sub(" ", raw)
    cleaned = PRICE_OVER_PATTERN.sub(" ", cleaned)
    cleaned = FILLER_PATTERN.sub(" ", cleaned)
    cleaned = re.sub(r"\b(cheapest|lowest price|best|top rated|trending)\b", " ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"[^a-zA-Z0-9\s-]", " ", cleaned)
    keywords = " ".join(cleaned.split()).strip()

    stmt = (
        select(Product)
        .join(Category, Product.category_id == Category.id)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.is_active.is_(True))
    )

    products = db.scalars(stmt).unique().all()

    tokens = [t.lower() for t in keywords.split() if len(t) >= 2]
    scored: list[tuple[float, Product]] = []

    for prod in products:
        summary = serialize_product_summary(prod)
        eff_price = summary["effective_price"]

        if max_price is not None and eff_price > max_price:
            continue
        if min_price is not None and eff_price < min_price:
            continue

        if tokens:
            haystack = (
                f"{prod.name} {prod.brand} {prod.description} "
                f"{prod.category.name if prod.category else ''} "
                f"{' '.join(prod.tags or [])}"
            ).lower()
            hits = sum(1 for t in tokens if t in haystack)
            if hits == 0:
                continue
            score = hits * 20.0 + float(prod.rating_avg or 0) + min(prod.sales_count * 0.05, 5.0)
        else:
            score = float(prod.rating_avg or 0) * 5.0 + min(prod.sales_count * 0.1, 10.0)

        scored.append((score, prod))

    if any(w in lower for w in ["cheapest", "lowest price", "budget"]):
        scored.sort(key=lambda item: serialize_product_summary(item[1])["effective_price"])
    else:
        scored.sort(key=lambda item: item[0], reverse=True)

    results = [serialize_product_summary(prod, reason="Voice search match") for _, prod in scored[:limit]]

    if not results:
        spoken_summary = (
            f"Sorry, I could not find any products matching {keywords or raw}"
            + (f" under {int(max_price)} rupees." if max_price else ".")
            + " Try saying a different product name or category."
        )
    else:
        top = results[0]
        spoken_summary = (
            f"Found {len(results)} matching product{'s' if len(results) != 1 else ''}"
            + (f" for {keywords}" if keywords else "")
            + (f" under {int(max_price)} rupees" if max_price else "")
            + f". Top result: {top['name']} by {top['brand']}, priced at {int(round(top['effective_price']))} rupees."
        )

    return {
        "transcript": raw,
        "intent": "search",
        "target_route": f"/catalog?search={keywords}" if keywords else "/catalog",
        "interpreted_keywords": keywords,
        "max_price": max_price,
        "min_price": min_price,
        "spoken_summary": spoken_summary,
        "results": results,
    }
