from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field


class AdminCategoryCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(min_length=2, max_length=140)
    description: Optional[str] = None
    image_url: Optional[str] = None
    icon_name: Optional[str] = None


class AdminCategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = None
    image_url: Optional[str] = None
    icon_name: Optional[str] = None


class AdminProductImageIn(BaseModel):
    image_url: str = Field(min_length=1, max_length=600)
    alt_text: Optional[str] = None
    is_primary: bool = False
    sort_order: int = 0


class AdminProductCreate(BaseModel):
    category_id: int
    name: str = Field(min_length=2, max_length=220)
    slug: Optional[str] = None
    brand: str = Field(min_length=1, max_length=120)
    description: str = Field(min_length=5)
    price: float = Field(gt=0)
    discount_price: Optional[float] = Field(default=None, gt=0)
    stock: int = Field(ge=0)
    sku: str = Field(min_length=2, max_length=80)
    tags: list[str] = Field(default_factory=list)
    specifications: dict = Field(default_factory=dict)
    is_featured: bool = False
    is_trending: bool = False
    is_active: bool = True
    images: list[AdminProductImageIn] = Field(default_factory=list)


class AdminProductUpdate(BaseModel):
    category_id: Optional[int] = None
    name: Optional[str] = Field(default=None, min_length=2, max_length=220)
    brand: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = None
    price: Optional[float] = Field(default=None, gt=0)
    discount_price: Optional[float] = None
    stock: Optional[int] = Field(default=None, ge=0)
    sku: Optional[str] = None
    tags: Optional[list[str]] = None
    specifications: Optional[dict] = None
    is_featured: Optional[bool] = None
    is_trending: Optional[bool] = None
    is_active: Optional[bool] = None
    images: Optional[list[AdminProductImageIn]] = None


class AdminCouponCreate(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    description: Optional[str] = None
    discount_type: Literal["percentage", "fixed"] = "percentage"
    discount_value: float = Field(gt=0)
    min_order_amount: float = Field(default=0, ge=0)
    max_discount_amount: Optional[float] = Field(default=None, ge=0)
    valid_until: Optional[datetime] = None
    usage_limit: Optional[int] = Field(default=None, ge=1)
    is_active: bool = True


class AdminCouponOut(BaseModel):
    id: int
    code: str
    description: Optional[str] = None
    discount_type: str
    discount_value: float
    min_order_amount: float
    max_discount_amount: Optional[float] = None
    valid_from: datetime
    valid_until: Optional[datetime] = None
    usage_limit: Optional[int] = None
    used_count: int
    is_active: bool

    model_config = {"from_attributes": True}


class AdminUserOut(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str
    auth_provider: str
    is_active: bool
    is_profile_completed: bool
    created_at: datetime
    order_count: int = 0
    total_spent: float = 0.0


class AdminAnalyticsOut(BaseModel):
    total_revenue: float
    total_orders: int
    total_users: int
    total_products: int
    low_stock_count: int
    orders_by_status: dict[str, int]
    popular_products: list[dict]
    recent_orders: list[dict]
