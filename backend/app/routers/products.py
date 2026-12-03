from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import get_current_user, get_optional_current_user
from app.models.catalog import Category, Product, ProductView, Review, Wishlist
from app.models.user import User
from app.schemas.catalog import (
    CategoryOut,
    DashboardFeedOut,
    ProductCompareItemOut,
    ProductCompareRequest,
    ProductCompareResponse,
    ProductDetailOut,
    ProductImageOut,
    ProductSearchSuggestion,
    ProductSummaryOut,
    ReviewCreate,
    ReviewOut,
    SmartBundleRequest,
    SmartBundleResponse,
    VisualSearchResponse,
    VoiceSearchRequest,
    VoiceSearchResponse,
)
from app.services.bundle_service import build_smart_bundle
from app.services.recommendation_service import recommender_engine, serialize_product_summary
from app.services.visual_search_service import visual_search_products
from app.services.voice_search_service import parse_and_search_voice_query


router = APIRouter(prefix="/products", tags=["Products & Discovery"])


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return db.scalars(select(Category).order_by(Category.name.asc())).all()


@router.get("/dashboard", response_model=DashboardFeedOut)
def get_personalized_dashboard(
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    categories = db.scalars(select(Category).order_by(Category.name.asc())).all()
    all_active = db.scalars(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.is_active.is_(True))
    ).unique().all()

    recommended = recommender_engine.recommend_for_user(db, current_user, limit=8)

    featured = [
        serialize_product_summary(p)
        for p in sorted(
            [p for p in all_active if p.is_featured],
            key=lambda x: x.rating_avg,
            reverse=True,
        )[:8]
    ]
    trending = [
        serialize_product_summary(p)
        for p in sorted(
            [p for p in all_active if p.is_trending],
            key=lambda x: (x.sales_count, x.rating_avg),
            reverse=True,
        )[:8]
    ]
    best_selling = [
        serialize_product_summary(p)
        for p in sorted(all_active, key=lambda x: x.sales_count, reverse=True)[:8]
    ]
    recently_added = [
        serialize_product_summary(p)
        for p in sorted(all_active, key=lambda x: x.created_at, reverse=True)[:8]
    ]
    special_offers = [
        serialize_product_summary(p)
        for p in sorted(
            [
                p
                for p in all_active
                if p.discount_price is not None and float(p.discount_price) < float(p.price)
            ],
            key=lambda x: (float(x.price) - float(x.discount_price)) / float(x.price)
            if float(x.price) > 0
            else 0,
            reverse=True,
        )[:8]
    ]

    recently_viewed: list[dict] = []
    if current_user:
        view_rows = db.scalars(
            select(ProductView)
            .where(ProductView.user_id == current_user.id)
            .order_by(ProductView.viewed_at.desc())
            .limit(20)
        ).all()
        seen_ids: set[int] = set()
        by_id = {p.id: p for p in all_active}
        for view in view_rows:
            if view.product_id not in seen_ids and view.product_id in by_id:
                seen_ids.add(view.product_id)
                recently_viewed.append(serialize_product_summary(by_id[view.product_id]))
            if len(recently_viewed) >= 8:
                break

    welcome_message = (
        f"Welcome back, {current_user.name.split()[0]} — here's your curated SmartCart"
        if current_user
        else "Discover thoughtfully curated products tailored to your lifestyle"
    )

    return DashboardFeedOut(
        welcome_message=welcome_message,
        categories=[CategoryOut.model_validate(c) for c in categories],
        recommended=recommended,
        featured=featured,
        trending=trending,
        best_selling=best_selling,
        recently_added=recently_added,
        recently_viewed=recently_viewed,
        special_offers=special_offers,
    )


@router.get("/suggestions", response_model=list[ProductSearchSuggestion])
def search_suggestions(
    q: str = Query(min_length=1, max_length=100),
    limit: int = Query(default=6, ge=1, le=15),
    db: Session = Depends(get_db),
):
    pattern = f"%{q.strip()}%"
    products = db.scalars(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(
            Product.is_active.is_(True),
            or_(
                Product.name.ilike(pattern),
                Product.brand.ilike(pattern),
                Product.description.ilike(pattern),
            ),
        )
        .order_by(Product.sales_count.desc(), Product.rating_avg.desc())
        .limit(limit)
    ).unique().all()

    results: list[ProductSearchSuggestion] = []
    for prod in products:
        summary = serialize_product_summary(prod)
        results.append(
            ProductSearchSuggestion(
                id=prod.id,
                name=prod.name,
                slug=prod.slug,
                brand=prod.brand,
                category_name=summary["category_name"],
                effective_price=summary["effective_price"],
                primary_image=summary["primary_image"],
            )
        )
    return results


@router.get("", response_model=list[ProductSummaryOut])
def list_products(
    search: Optional[str] = None,
    category: Optional[str] = None,
    brand: Optional[str] = None,
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    on_sale: bool = False,
    featured: bool = False,
    trending: bool = False,
    sort: str = Query(default="popular", pattern="^(popular|newest|price_asc|price_desc|rating)$"),
    limit: int = Query(default=48, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Product)
        .join(Category, Product.category_id == Category.id)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.is_active.is_(True))
    )

    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Product.name.ilike(pattern),
                Product.brand.ilike(pattern),
                Product.description.ilike(pattern),
                Category.name.ilike(pattern),
            )
        )
    if category:
        stmt = stmt.where(or_(Category.slug == category.strip().lower(), Category.name.ilike(category.strip())))
    if brand:
        stmt = stmt.where(Product.brand.ilike(brand.strip()))
    if featured:
        stmt = stmt.where(Product.is_featured.is_(True))
    if trending:
        stmt = stmt.where(Product.is_trending.is_(True))
    if on_sale:
        stmt = stmt.where(Product.discount_price.is_not(None), Product.discount_price < Product.price)

    products = db.scalars(stmt).unique().all()

    summaries = [serialize_product_summary(p) for p in products]
    if min_price is not None:
        summaries = [p for p in summaries if p["effective_price"] >= min_price]
    if max_price is not None:
        summaries = [p for p in summaries if p["effective_price"] <= max_price]

    if sort == "newest":
        id_order = {p.id: p.created_at for p in products}
        summaries.sort(key=lambda item: id_order[item["id"]], reverse=True)
    elif sort == "price_asc":
        summaries.sort(key=lambda item: item["effective_price"])
    elif sort == "price_desc":
        summaries.sort(key=lambda item: item["effective_price"], reverse=True)
    elif sort == "rating":
        summaries.sort(key=lambda item: (item["rating_avg"], item["rating_count"]), reverse=True)
    else:
        summaries.sort(key=lambda item: (item["sales_count"], item["rating_avg"]), reverse=True)

    return summaries[offset : offset + limit]


@router.post("/visual-search", response_model=VisualSearchResponse)
async def visual_search(
    file: UploadFile = File(...),
    hint: Optional[str] = Form(default=None),
    limit: int = Query(default=8, ge=1, le=20),
    db: Session = Depends(get_db),
):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty image uploaded.")
    if len(content) > 8 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be 8 MB or smaller.",
        )
    return visual_search_products(
        db=db,
        image_bytes=content,
        filename=file.filename,
        hint=hint,
        limit=limit,
    )


@router.post("/voice-search", response_model=VoiceSearchResponse)
def voice_search(
    payload: VoiceSearchRequest,
    db: Session = Depends(get_db),
):
    return parse_and_search_voice_query(
        db=db,
        transcript=payload.transcript,
        limit=payload.limit,
    )


@router.post("/smart-bundle", response_model=SmartBundleResponse)
def generate_smart_bundle(
    payload: SmartBundleRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    return build_smart_bundle(
        db=db,
        user=current_user,
        goal=payload.goal,
        max_budget=payload.max_budget,
        max_items=payload.max_items,
    )


@router.post("/compare", response_model=ProductCompareResponse)
def compare_products(
    payload: ProductCompareRequest,
    db: Session = Depends(get_db),
):
    unique_ids = list(dict.fromkeys(payload.product_ids))
    products = db.scalars(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.id.in_(unique_ids), Product.is_active.is_(True))
    ).unique().all()

    by_id = {p.id: p for p in products}
    ordered = [by_id[pid] for pid in unique_ids if pid in by_id]
    if not ordered:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No matching active products found for comparison.",
        )

    items_out: list[ProductCompareItemOut] = []
    spec_keys: list[str] = []
    seen_keys: set[str] = set()

    for prod in ordered:
        summary = serialize_product_summary(prod)
        specs = prod.specifications or {}
        for key in specs.keys():
            if key not in seen_keys:
                seen_keys.add(key)
                spec_keys.append(key)
        items_out.append(
            ProductCompareItemOut(
                **summary,
                description=prod.description,
                specifications=specs,
            )
        )

    best_price_item = min(items_out, key=lambda x: x.effective_price)
    best_rated_item = max(items_out, key=lambda x: (x.rating_avg, x.rating_count))
    best_discount_item = max(items_out, key=lambda x: x.discount_percent)

    if len(items_out) == 1:
        only = items_out[0]
        spoken_summary = (
            f"Showing {only.name} by {only.brand} at {int(round(only.effective_price))} rupees. "
            "Add at least one more product by search or camera photo to compare side by side."
        )
    else:
        names = ", ".join(item.name for item in items_out)
        spoken_summary = (
            f"Comparing {len(items_out)} products: {names}. "
            f"Lowest price is {best_price_item.name} at {int(round(best_price_item.effective_price))} rupees. "
            f"Highest rated is {best_rated_item.name} with {best_rated_item.rating_avg:.1f} stars."
        )

    return ProductCompareResponse(
        items=items_out,
        spec_keys=spec_keys,
        best_price_product_id=best_price_item.id,
        best_rated_product_id=best_rated_item.id,
        best_discount_product_id=best_discount_item.id if best_discount_item.discount_percent > 0 else None,
        spoken_summary=spoken_summary,
    )


@router.get("/{product_id}", response_model=ProductDetailOut)
def get_product_detail(
    product_id: int,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product)
        .options(
            joinedload(Product.category),
            joinedload(Product.images),
            joinedload(Product.reviews).joinedload(Review.user),
        )
        .where(Product.id == product_id, Product.is_active.is_(True))
    )
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    in_wishlist = False
    if current_user:
        db.add(
            ProductView(
                user_id=current_user.id,
                product_id=product.id,
                viewed_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
        in_wishlist = (
            db.scalar(
                select(Wishlist.id).where(
                    Wishlist.user_id == current_user.id, Wishlist.product_id == product.id
                )
            )
            is not None
        )

    summary = serialize_product_summary(product)
    reviews_out = [
        ReviewOut(
            id=rev.id,
            user_id=rev.user_id,
            reviewer_name=rev.user.name if rev.user else "SmartCart Shopper",
            rating=rev.rating,
            title=rev.title,
            comment=rev.comment,
            created_at=rev.created_at,
        )
        for rev in sorted(product.reviews, key=lambda r: r.created_at, reverse=True)
    ]

    related = recommender_engine.related_products(db, product, current_user, limit=4)

    return ProductDetailOut(
        **summary,
        description=product.description,
        specifications=product.specifications or {},
        images=[ProductImageOut.model_validate(img) for img in product.images],
        reviews=reviews_out,
        in_wishlist=in_wishlist,
        related_products=related,
    )


@router.post("/{product_id}/reviews", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
def add_or_update_review(
    product_id: int,
    payload: ReviewCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product = db.get(Product, product_id)
    if not product or not product.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    existing = db.scalar(
        select(Review).where(Review.user_id == current_user.id, Review.product_id == product_id)
    )
    if existing:
        existing.rating = payload.rating
        existing.title = payload.title.strip() if payload.title else None
        existing.comment = payload.comment.strip()
        review = existing
    else:
        review = Review(
            user_id=current_user.id,
            product_id=product_id,
            rating=payload.rating,
            title=payload.title.strip() if payload.title else None,
            comment=payload.comment.strip(),
        )
        db.add(review)

    db.flush()

    all_reviews = db.scalars(select(Review).where(Review.product_id == product_id)).all()
    product.rating_count = len(all_reviews)
    product.rating_avg = round(sum(r.rating for r in all_reviews) / len(all_reviews), 2) if all_reviews else 0.0

    db.commit()
    db.refresh(review)

    return ReviewOut(
        id=review.id,
        user_id=review.user_id,
        reviewer_name=current_user.name,
        rating=review.rating,
        title=review.title,
        comment=review.comment,
        created_at=review.created_at,
    )
