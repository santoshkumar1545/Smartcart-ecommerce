from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import Address, User, UserPreference, UserProfile
from app.schemas.user import (
    AddressCreate,
    AddressOut,
    AddressUpdate,
    ProfileCompletionRequest,
    UserAccountUpdateRequest,
    UserMeOut,
    UserPreferencesIn,
    UserPreferencesOut,
)


router = APIRouter(prefix="/users", tags=["Users & Profile"])


def _load_full_user(db: Session, user_id: int) -> User:
    user = db.scalar(
        select(User)
        .options(
            joinedload(User.profile),
            joinedload(User.preferences),
            joinedload(User.addresses),
        )
        .where(User.id == user_id)
    )
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    return user


@router.get("/me", response_model=UserMeOut)
def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _load_full_user(db, current_user.id)


@router.put("/me", response_model=UserMeOut)
def update_my_account(
    payload: UserAccountUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = _load_full_user(db, current_user.id)
    if payload.full_name is not None:
        user.name = payload.full_name.strip()
        if user.profile:
            user.profile.full_name = payload.full_name.strip()
        else:
            db.add(UserProfile(user_id=user.id, full_name=payload.full_name.strip()))

    if payload.phone is not None:
        if user.profile:
            user.profile.phone = payload.phone.strip()
        else:
            db.add(UserProfile(user_id=user.id, full_name=user.name, phone=payload.phone.strip()))

    if payload.bio is not None:
        if user.profile:
            user.profile.bio = payload.bio.strip()
        else:
            db.add(UserProfile(user_id=user.id, full_name=user.name, bio=payload.bio.strip()))

    if payload.email_notifications is not None:
        user.email_notifications = payload.email_notifications

    if payload.theme_preference is not None:
        user.theme_preference = payload.theme_preference

    if payload.voice_assist_enabled is not None:
        user.voice_assist_enabled = payload.voice_assist_enabled

    db.commit()
    return _load_full_user(db, current_user.id)


@router.post("/complete-profile", response_model=UserMeOut)
def complete_profile(
    payload: ProfileCompletionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = _load_full_user(db, current_user.id)
    user.name = payload.full_name.strip()

    if user.profile:
        user.profile.full_name = payload.full_name.strip()
        user.profile.phone = payload.phone.strip()
    else:
        db.add(
            UserProfile(
                user_id=user.id,
                full_name=payload.full_name.strip(),
                phone=payload.phone.strip(),
            )
        )

    existing_default = db.scalar(
        select(Address).where(Address.user_id == user.id, Address.is_default.is_(True))
    )
    if existing_default:
        existing_default.recipient_name = payload.full_name.strip()
        existing_default.phone = payload.phone.strip()
        existing_default.street_address = payload.street_address.strip()
        existing_default.city = payload.city.strip()
        existing_default.state = payload.state.strip()
        existing_default.country = payload.country.strip()
        existing_default.pin_code = payload.pin_code.strip()
    else:
        db.add(
            Address(
                user_id=user.id,
                label="Home",
                recipient_name=payload.full_name.strip(),
                phone=payload.phone.strip(),
                street_address=payload.street_address.strip(),
                city=payload.city.strip(),
                state=payload.state.strip(),
                country=payload.country.strip(),
                pin_code=payload.pin_code.strip(),
                is_default=True,
            )
        )

    pref_data = payload.preferences.model_dump()
    if pref_data["budget_max"] < pref_data["budget_min"]:
        pref_data["budget_max"] = pref_data["budget_min"]

    if user.preferences:
        for key, value in pref_data.items():
            setattr(user.preferences, key, value)
    else:
        db.add(UserPreference(user_id=user.id, **pref_data))

    user.is_profile_completed = True
    db.commit()
    return _load_full_user(db, user.id)


@router.put("/preferences", response_model=UserPreferencesOut)
def update_preferences(
    payload: UserPreferencesIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref_data = payload.model_dump()
    if pref_data["budget_max"] < pref_data["budget_min"]:
        pref_data["budget_max"] = pref_data["budget_min"]

    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == current_user.id))
    if prefs:
        for key, value in pref_data.items():
            setattr(prefs, key, value)
    else:
        prefs = UserPreference(user_id=current_user.id, **pref_data)
        db.add(prefs)

    db.commit()
    db.refresh(prefs)
    return prefs


@router.get("/addresses", response_model=list[AddressOut])
def list_addresses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.scalars(
        select(Address)
        .where(Address.user_id == current_user.id)
        .order_by(Address.is_default.desc(), Address.created_at.desc())
    ).all()


@router.post("/addresses", response_model=AddressOut, status_code=status.HTTP_201_CREATED)
def create_address(
    payload: AddressCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    has_any = db.scalar(select(Address.id).where(Address.user_id == current_user.id))
    make_default = payload.is_default or has_any is None
    if make_default:
        for addr in db.scalars(select(Address).where(Address.user_id == current_user.id)).all():
            addr.is_default = False

    address = Address(
        user_id=current_user.id,
        label=payload.label.strip(),
        recipient_name=payload.recipient_name.strip(),
        phone=payload.phone.strip(),
        street_address=payload.street_address.strip(),
        city=payload.city.strip(),
        state=payload.state.strip(),
        country=payload.country.strip(),
        pin_code=payload.pin_code.strip(),
        is_default=make_default,
    )
    db.add(address)
    db.commit()
    db.refresh(address)
    return address


@router.put("/addresses/{address_id}", response_model=AddressOut)
def update_address(
    address_id: int,
    payload: AddressUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    address = db.scalar(
        select(Address).where(Address.id == address_id, Address.user_id == current_user.id)
    )
    if not address:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found.")

    update_data = payload.model_dump(exclude_unset=True)
    if update_data.get("is_default"):
        for other in db.scalars(select(Address).where(Address.user_id == current_user.id)).all():
            other.is_default = False

    for key, value in update_data.items():
        setattr(address, key, value.strip() if isinstance(value, str) else value)

    db.commit()
    db.refresh(address)
    return address


@router.delete("/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_address(
    address_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    address = db.scalar(
        select(Address).where(Address.id == address_id, Address.user_id == current_user.id)
    )
    if not address:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found.")

    was_default = address.is_default
    db.delete(address)
    db.flush()

    if was_default:
        replacement = db.scalar(select(Address).where(Address.user_id == current_user.id))
        if replacement:
            replacement.is_default = True

    db.commit()
