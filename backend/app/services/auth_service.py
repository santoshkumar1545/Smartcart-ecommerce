from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_secure_token,
    hash_password,
    hash_reset_token,
    verify_password,
)
from app.models.commerce import Cart
from app.models.user import PasswordResetToken, User, UserProfile
from app.schemas.auth import (
    AuthTokenResponse,
    AuthUserSummary,
    GoogleAuthRequest,
    LoginRequest,
    RegisterRequest,
)
from app.services.email_service import email_service


def _issue_tokens(user: User, is_new_user: bool = False) -> AuthTokenResponse:
    return AuthTokenResponse(
        access_token=create_access_token(subject=str(user.id), role=user.role),
        refresh_token=create_refresh_token(subject=str(user.id), role=user.role),
        user=AuthUserSummary.model_validate(user),
        is_new_user=is_new_user,
    )


def register_user(db: Session, payload: RegisterRequest) -> AuthTokenResponse:
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        name=payload.name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        auth_provider="local",
        role="customer",
        is_active=True,
        is_profile_completed=False,
    )
    db.add(user)
    db.flush()

    db.add(UserProfile(user_id=user.id, full_name=user.name))
    db.add(Cart(user_id=user.id))
    db.commit()
    db.refresh(user)

    email_service.send_welcome_email(user.email, user.name)
    return _issue_tokens(user, is_new_user=True)


def login_user(db: Session, payload: LoginRequest) -> AuthTokenResponse:
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )
    return _issue_tokens(user, is_new_user=False)


def refresh_access_token(db: Session, refresh_token: str) -> AuthTokenResponse:
    payload = decode_token(refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token.",
        )
    sub = payload.get("sub")
    if not sub or not str(sub).isdigit():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject.")

    user = db.get(User, int(sub))
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account unavailable.")
    return _issue_tokens(user, is_new_user=False)


def _verify_google_credentials(payload: GoogleAuthRequest) -> dict:
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured on this server (missing GOOGLE_CLIENT_ID).",
        )

    if payload.id_token:
        try:
            info = google_id_token.verify_oauth2_token(
                payload.id_token,
                google_requests.Request(),
                settings.GOOGLE_CLIENT_ID,
            )
            if not info.get("email") or not info.get("email_verified"):
                raise ValueError("Google account email is not verified.")
            return info
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid Google ID token: {exc}",
            ) from exc

    if payload.access_token:
        try:
            resp = httpx.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {payload.access_token}"},
                timeout=10.0,
            )
            if resp.status_code != 200:
                raise ValueError("Google userinfo rejected the access token.")
            info = resp.json()
            if not info.get("email") or not info.get("email_verified"):
                raise ValueError("Google account email is not verified.")
            return info
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Failed to verify Google access token: {exc}",
            ) from exc

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Either id_token or access_token must be provided.",
    )


def google_login_or_register(db: Session, payload: GoogleAuthRequest) -> AuthTokenResponse:
    info = _verify_google_credentials(payload)
    google_sub = str(info["sub"])
    email = str(info["email"]).strip().lower()
    name = str(info.get("name") or email.split("@")[0]).strip()
    picture: Optional[str] = info.get("picture")

    user = db.scalar(select(User).where((User.google_id == google_sub) | (User.email == email)))
    is_new_user = False

    if not user:
        is_new_user = True
        user = User(
            name=name,
            email=email,
            google_id=google_sub,
            auth_provider="google",
            role="customer",
            is_active=True,
            is_profile_completed=False,
        )
        db.add(user)
        db.flush()
        db.add(UserProfile(user_id=user.id, full_name=name, avatar_url=picture))
        db.add(Cart(user_id=user.id))
        db.commit()
        db.refresh(user)
        email_service.send_welcome_email(user.email, user.name)
    else:
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This account has been deactivated.",
            )
        if not user.google_id:
            user.google_id = google_sub
        if user.profile and picture and not user.profile.avatar_url:
            user.profile.avatar_url = picture
        db.commit()
        db.refresh(user)

    return _issue_tokens(user, is_new_user=is_new_user)


def request_password_reset(db: Session, email: str) -> None:
    normalized_email = email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user or not user.is_active:
        return

    now = datetime.now(timezone.utc)
    existing_tokens = db.scalars(
        select(PasswordResetToken).where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        )
    ).all()
    for token_row in existing_tokens:
        token_row.used_at = now

    raw_token, token_hash = generate_secure_token()
    expires_at = now + timedelta(minutes=settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES)
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=expires_at,
        )
    )
    db.commit()

    reset_url = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={raw_token}"
    email_service.send_password_reset_email(user.email, user.name, reset_url)


def reset_password_with_token(db: Session, raw_token: str, new_password: str) -> None:
    token_hash = hash_reset_token(raw_token.strip())
    token_row = db.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    )
    now = datetime.now(timezone.utc)

    if not token_row or token_row.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset link is invalid or has already been used.",
        )

    expires_at = token_row.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset link has expired. Please request a new one.",
        )

    user = db.get(User, token_row.user_id)
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.password_hash = hash_password(new_password)
    token_row.used_at = now
    db.commit()
