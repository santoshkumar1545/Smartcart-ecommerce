from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field


class AddressBase(BaseModel):
    label: str = Field(default="Home", min_length=1, max_length=50)
    recipient_name: str = Field(min_length=2, max_length=150)
    phone: str = Field(min_length=7, max_length=30)
    street_address: str = Field(min_length=3, max_length=300)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    country: str = Field(default="India", min_length=2, max_length=100)
    pin_code: str = Field(min_length=4, max_length=20)
    is_default: bool = False


class AddressCreate(AddressBase):
    pass


class AddressUpdate(BaseModel):
    label: Optional[str] = Field(default=None, min_length=1, max_length=50)
    recipient_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, min_length=7, max_length=30)
    street_address: Optional[str] = Field(default=None, min_length=3, max_length=300)
    city: Optional[str] = Field(default=None, min_length=2, max_length=100)
    state: Optional[str] = Field(default=None, min_length=2, max_length=100)
    country: Optional[str] = Field(default=None, min_length=2, max_length=100)
    pin_code: Optional[str] = Field(default=None, min_length=4, max_length=20)
    is_default: Optional[bool] = None


class AddressOut(AddressBase):
    id: int
    created_at: datetime

    model_config = {"from_attributes": True}


class UserPreferencesIn(BaseModel):
    preferred_categories: list[str] = Field(default_factory=list)
    fashion_preferences: list[str] = Field(default_factory=list)
    electronics_preferences: list[str] = Field(default_factory=list)
    home_kitchen_preferences: list[str] = Field(default_factory=list)
    sports_fitness_preferences: list[str] = Field(default_factory=list)
    books_education_preferences: list[str] = Field(default_factory=list)
    budget_min: float = Field(default=0, ge=0)
    budget_max: float = Field(default=100000, ge=0)
    favorite_brands: list[str] = Field(default_factory=list)


class UserPreferencesOut(UserPreferencesIn):
    id: int
    updated_at: datetime

    model_config = {"from_attributes": True}


class UserProfileIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, max_length=30)
    avatar_url: Optional[str] = Field(default=None, max_length=500)
    bio: Optional[str] = Field(default=None, max_length=500)


class UserProfileOut(UserProfileIn):
    id: int
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProfileCompletionRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: Optional[EmailStr] = None
    phone: str = Field(min_length=7, max_length=30)
    street_address: str = Field(min_length=3, max_length=300)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    country: str = Field(default="India", min_length=2, max_length=100)
    pin_code: str = Field(min_length=4, max_length=20)
    preferences: UserPreferencesIn


class UserAccountUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, max_length=30)
    bio: Optional[str] = Field(default=None, max_length=500)
    email_notifications: Optional[bool] = None
    theme_preference: Optional[Literal["light", "dark"]] = None
    voice_assist_enabled: Optional[bool] = None


class UserMeOut(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str
    auth_provider: str
    is_profile_completed: bool
    email_notifications: bool
    theme_preference: str = "light"
    voice_assist_enabled: bool = True
    created_at: datetime
    profile: Optional[UserProfileOut] = None
    preferences: Optional[UserPreferencesOut] = None
    addresses: list[AddressOut] = Field(default_factory=list)

    model_config = {"from_attributes": True}
