from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


ORDER_STATUSES = [
    "Order Placed",
    "Order Confirmed",
    "Processing",
    "Shipped",
    "Out for Delivery",
    "Delivered",
    "Cancelled",
]


class ShippingAddressIn(BaseModel):
    recipient_name: str = Field(min_length=2, max_length=150)
    phone: str = Field(min_length=7, max_length=30)
    street_address: str = Field(min_length=3, max_length=300)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    country: str = Field(default="India", min_length=2, max_length=100)
    pin_code: str = Field(min_length=4, max_length=20)


class DirectBuyItemIn(BaseModel):
    product_id: int
    quantity: int = Field(default=1, ge=1, le=20)


class CheckoutSummaryRequest(BaseModel):
    coupon_code: Optional[str] = None
    buy_now_item: Optional[DirectBuyItemIn] = None


class CreateRazorpayOrderRequest(BaseModel):
    coupon_code: Optional[str] = None
    buy_now_item: Optional[DirectBuyItemIn] = None


class CreateRazorpayOrderResponse(BaseModel):
    razorpay_order_id: str
    razorpay_key_id: str
    amount_paise: int
    currency: str = "INR"
    total_amount: float
    is_test_simulation: bool = False


class PlaceOrderRequest(BaseModel):
    address_id: Optional[int] = None
    shipping_address: Optional[ShippingAddressIn] = None
    payment_method: Literal["razorpay", "cod"]
    coupon_code: Optional[str] = None
    idempotency_key: Optional[str] = Field(default=None, max_length=80)
    buy_now_item: Optional[DirectBuyItemIn] = None
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    razorpay_signature: Optional[str] = None


class OrderItemOut(BaseModel):
    id: int
    product_id: Optional[int] = None
    product_name: str
    product_sku: str
    product_image: Optional[str] = None
    unit_price: float
    quantity: int
    total_price: float

    model_config = {"from_attributes": True}


class PaymentOut(BaseModel):
    id: int
    provider: str
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    amount: float
    currency: str
    status: str
    paid_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class InvoiceOut(BaseModel):
    id: int
    invoice_number: str
    issued_at: datetime

    model_config = {"from_attributes": True}


class TrackingStepOut(BaseModel):
    status: str
    timestamp: str
    note: str


class OrderOut(BaseModel):
    id: int
    order_number: str
    user_id: int
    status: str
    payment_method: str
    payment_status: str
    subtotal: float
    discount_amount: float
    tax_amount: float
    delivery_charge: float
    total_amount: float
    coupon_code: Optional[str] = None
    shipping_address: dict
    tracking_history: list[dict] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemOut] = Field(default_factory=list)
    payment: Optional[PaymentOut] = None
    invoice: Optional[InvoiceOut] = None

    model_config = {"from_attributes": True}


class OrderStatusUpdateRequest(BaseModel):
    status: Literal[
        "Order Placed",
        "Order Confirmed",
        "Processing",
        "Shipped",
        "Out for Delivery",
        "Delivered",
        "Cancelled",
    ]
    note: Optional[str] = Field(default=None, max_length=300)
