from typing import Optional

from pydantic import BaseModel, Field


class CartItemAddRequest(BaseModel):
    product_id: int
    quantity: int = Field(default=1, ge=1, le=50)


class CartItemUpdateRequest(BaseModel):
    quantity: int = Field(ge=0, le=50)


class ApplyCouponRequest(BaseModel):
    code: str = Field(min_length=2, max_length=40)


class CartItemOut(BaseModel):
    id: int
    product_id: int
    name: str
    slug: str
    brand: str
    sku: str
    unit_price: float
    original_price: float
    stock: int
    quantity: int
    line_total: float
    primary_image: Optional[str] = None


class CartOut(BaseModel):
    id: int
    items: list[CartItemOut] = Field(default_factory=list)
    item_count: int
    coupon_code: Optional[str] = None
    coupon_description: Optional[str] = None
    subtotal: float
    discount_amount: float
    tax_amount: float
    delivery_charge: float
    total_amount: float
    free_shipping_threshold: float
