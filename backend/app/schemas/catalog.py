from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class CategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    description: Optional[str] = None
    image_url: Optional[str] = None
    icon_name: Optional[str] = None

    model_config = {"from_attributes": True}


class ProductImageOut(BaseModel):
    id: int
    image_url: str
    alt_text: Optional[str] = None
    is_primary: bool
    sort_order: int

    model_config = {"from_attributes": True}


class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    title: Optional[str] = Field(default=None, max_length=150)
    comment: str = Field(min_length=3, max_length=2000)


class ReviewOut(BaseModel):
    id: int
    user_id: int
    reviewer_name: str
    rating: int
    title: Optional[str] = None
    comment: str
    created_at: datetime


class ProductSummaryOut(BaseModel):
    id: int
    category_id: int
    category_name: str
    category_slug: str
    name: str
    slug: str
    brand: str
    price: float
    discount_price: Optional[float] = None
    effective_price: float
    discount_percent: int
    stock: int
    sku: str
    tags: list[str] = Field(default_factory=list)
    rating_avg: float
    rating_count: int
    sales_count: int
    is_featured: bool
    is_trending: bool
    is_active: bool
    primary_image: Optional[str] = None
    recommendation_reason: Optional[str] = None


class ProductDetailOut(ProductSummaryOut):
    description: str
    specifications: dict = Field(default_factory=dict)
    images: list[ProductImageOut] = Field(default_factory=list)
    reviews: list[ReviewOut] = Field(default_factory=list)
    in_wishlist: bool = False
    related_products: list[ProductSummaryOut] = Field(default_factory=list)


class ProductSearchSuggestion(BaseModel):
    id: int
    name: str
    slug: str
    brand: str
    category_name: str
    effective_price: float
    primary_image: Optional[str] = None


class DashboardFeedOut(BaseModel):
    welcome_message: str
    categories: list[CategoryOut]
    recommended: list[ProductSummaryOut]
    featured: list[ProductSummaryOut]
    trending: list[ProductSummaryOut]
    best_selling: list[ProductSummaryOut]
    recently_added: list[ProductSummaryOut]
    recently_viewed: list[ProductSummaryOut]
    special_offers: list[ProductSummaryOut]


class WishlistItemOut(BaseModel):
    id: int
    product_id: int
    created_at: datetime
    product: ProductSummaryOut


class VisualSearchResponse(BaseModel):
    detected_colors: list[str] = Field(default_factory=list)
    visual_attributes: list[str] = Field(default_factory=list)
    results: list[ProductSummaryOut] = Field(default_factory=list)


class VoiceSearchRequest(BaseModel):
    transcript: str = Field(min_length=1, max_length=300)
    limit: int = Field(default=8, ge=1, le=20)


class VoiceSearchResponse(BaseModel):
    transcript: str
    intent: str
    target_route: str
    interpreted_keywords: str
    max_price: Optional[float] = None
    min_price: Optional[float] = None
    spoken_summary: str
    results: list[ProductSummaryOut] = Field(default_factory=list)


class SmartBundleRequest(BaseModel):
    goal: str = Field(default="Work From Home Desk Setup", min_length=2, max_length=200)
    max_budget: float = Field(default=25000, gt=0, le=500000)
    max_items: int = Field(default=4, ge=2, le=6)


class SmartBundleSlotOut(BaseModel):
    slot_label: str
    selected: ProductSummaryOut
    alternatives: list[ProductSummaryOut] = Field(default_factory=list)


class SmartBundleResponse(BaseModel):
    goal: str
    max_budget: float
    slots: list[SmartBundleSlotOut] = Field(default_factory=list)
    subtotal: float
    product_savings: float
    recommended_coupon: Optional[str] = None
    coupon_discount: float = 0.0
    final_estimated_total: float
    budget_remaining: float
    spoken_summary: str


class ProductCompareRequest(BaseModel):
    product_ids: list[int] = Field(min_length=1, max_length=4)


class ProductCompareItemOut(ProductSummaryOut):
    description: str
    specifications: dict = Field(default_factory=dict)


class ProductCompareResponse(BaseModel):
    items: list[ProductCompareItemOut] = Field(default_factory=list)
    spec_keys: list[str] = Field(default_factory=list)
    best_price_product_id: Optional[int] = None
    best_rated_product_id: Optional[int] = None
    best_discount_product_id: Optional[int] = None
    spoken_summary: str
