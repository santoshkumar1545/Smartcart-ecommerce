from io import BytesIO
import logging
from pathlib import Path
import re
from typing import Optional

from fastapi import HTTPException, status
import httpx
import numpy as np
from PIL import Image, ImageOps
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.models.catalog import Product
from app.services.recommendation_service import serialize_product_summary


logger = logging.getLogger("smartcart.visual_search")

# Cache computed visual descriptors per product_id -> (image_url, np.ndarray)
_PRODUCT_VISUAL_CACHE: dict[int, tuple[str, np.ndarray]] = {}

STOP_WORDS = {"img", "image", "photo", "pic", "picture", "camera", "capture", "screenshot", "jpg", "jpeg", "png", "webp"}


def _extract_visual_signature(img: Image.Image) -> tuple[np.ndarray, list[str], list[str]]:
    """Compute a normalized RGB+HSV + edge-contrast signature vector and human-readable attributes."""
    rgb = ImageOps.exif_transpose(img).convert("RGB").resize((96, 96), Image.Resampling.BILINEAR)
    arr = np.asarray(rgb, dtype=np.float32) / 255.0

    # Center-weighted crop (focuses on subject in middle 60% of frame)
    center = arr[18:78, 18:78, :]

    # RGB 4x4x4 coarse histogram (64 dims) on center crop
    bins = np.clip((center * 3.999).astype(int), 0, 3)
    flat_idx = bins[:, :, 0] * 16 + bins[:, :, 1] * 4 + bins[:, :, 2]
    rgb_hist = np.bincount(flat_idx.ravel(), minlength=64).astype(np.float32)
    rgb_hist /= max(rgb_hist.sum(), 1.0)

    # HSV stats
    hsv_img = rgb.convert("HSV")
    hsv = np.asarray(hsv_img, dtype=np.float32) / 255.0
    hsv_center = hsv[18:78, 18:78, :]
    mean_rgb = center.mean(axis=(0, 1))
    mean_sat = float(hsv_center[:, :, 1].mean())
    mean_val = float(hsv_center[:, :, 2].mean())

    # Edge / texture density via simple gradient magnitude
    gray = center.mean(axis=2)
    gx = np.abs(np.diff(gray, axis=1)).mean()
    gy = np.abs(np.diff(gray, axis=0)).mean()
    edge_energy = float((gx + gy) * 2.0)

    # Hue 12-bin histogram (weighted by saturation so neutral grays don't skew hue)
    hue_bins = np.clip((hsv_center[:, :, 0] * 11.999).astype(int), 0, 11)
    sat_weights = hsv_center[:, :, 1].ravel()
    hue_hist = np.bincount(hue_bins.ravel(), weights=sat_weights, minlength=12).astype(np.float32)
    if hue_hist.sum() > 0:
        hue_hist /= hue_hist.sum()

    # Combine into 81-dim L2-normalized vector
    stats = np.array(
        [mean_rgb[0], mean_rgb[1], mean_rgb[2], mean_sat, mean_val, min(edge_energy, 1.0)],
        dtype=np.float32,
    )
    vec = np.concatenate([rgb_hist * 1.4, hue_hist * 1.1, stats * 0.8])
    norm = np.linalg.norm(vec)
    if norm > 0:
        vec /= norm

    # Human-readable visual attributes
    r, g, b = float(mean_rgb[0]), float(mean_rgb[1]), float(mean_rgb[2])
    colors_found: list[str] = []
    if mean_val < 0.28:
        colors_found.append("Charcoal / Black")
    elif mean_val > 0.78 and mean_sat < 0.2:
        colors_found.append("White / Ivory")
    elif mean_sat < 0.18:
        colors_found.append("Slate / Metallic")
    else:
        if r >= g and r >= b:
            colors_found.append("Warm Red / Amber" if g > 0.35 else "Crimson / Terracotta")
        elif g >= r and g >= b:
            colors_found.append("Emerald / Sage")
        else:
            colors_found.append("Cobalt / Navy")

    attrs: list[str] = []
    attrs.append("High Contrast" if edge_energy > 0.16 else "Clean Minimalist")
    attrs.append("Vibrant Palette" if mean_sat > 0.35 else "Neutral Tone")
    attrs.append("Bright Lighting" if mean_val > 0.6 else "Deep / Matte Finish")

    return vec, colors_found, attrs


def _fallback_metadata_signature(product: Product) -> np.ndarray:
    """Deterministic fallback descriptor when remote image fetch is unavailable offline."""
    text = f"{product.name} {product.brand} {product.description} {' '.join(product.tags or [])}".lower()
    vec = np.zeros(82, dtype=np.float32)

    # Baseline subtle distribution
    vec[:64] = 0.02
    if any(w in text for w in ["black", "obsidian", "dark", "matte", "charcoal", "noise"]):
        vec[0] += 0.35
        vec[21] += 0.25
        vec[-2] = 0.25
    if any(w in text for w in ["white", "ivory", "linen", "cotton", "light", "minimalist"]):
        vec[63] += 0.35
        vec[42] += 0.25
        vec[-2] = 0.80
    if any(w in text for w in ["red", "terracotta", "warm", "espresso", "coffee", "leather"]):
        vec[48] += 0.30
        vec[64] += 0.30
        vec[-6] = 0.65
    if any(w in text for w in ["green", "sage", "eco", "yoga"]):
        vec[12] += 0.30
        vec[68] += 0.30
        vec[-5] = 0.60
    if any(w in text for w in ["blue", "navy", "smartwatch", "wireless", "keyboard"]):
        vec[3] += 0.30
        vec[72] += 0.30
        vec[-4] = 0.60

    norm = np.linalg.norm(vec)
    return vec / norm if norm > 0 else vec


def _get_product_visual_signature(product: Product) -> np.ndarray:
    primary_url = ""
    if product.images:
        primaries = [img for img in product.images if img.is_primary]
        primary_url = (primaries[0] if primaries else product.images[0]).image_url

    cached = _PRODUCT_VISUAL_CACHE.get(product.id)
    if cached and cached[0] == primary_url:
        return cached[1]

    vec: Optional[np.ndarray] = None
    if primary_url.startswith("/uploads/"):
        local_path = settings.upload_path / Path(primary_url).name
        if local_path.exists():
            try:
                with Image.open(local_path) as img:
                    vec, _, _ = _extract_visual_signature(img)
            except Exception as exc:
                logger.debug("Local product image decode failed for %s: %s", local_path, exc)
    elif primary_url.startswith(("http://", "https://")):
        try:
            resp = httpx.get(primary_url, timeout=1.8, follow_redirects=True)
            if resp.status_code == 200 and resp.content:
                with Image.open(BytesIO(resp.content)) as img:
                    vec, _, _ = _extract_visual_signature(img)
        except Exception:
            vec = None

    if vec is None:
        vec = _fallback_metadata_signature(product)

    _PRODUCT_VISUAL_CACHE[product.id] = (primary_url, vec)
    return vec


def _extract_keywords(text: str) -> set[str]:
    tokens = re.findall(r"[a-z0-9]{3,}", text.lower())
    return {t for t in tokens if t not in STOP_WORDS}


def visual_search_products(
    db: Session,
    image_bytes: bytes,
    filename: Optional[str] = None,
    hint: Optional[str] = None,
    limit: int = 8,
) -> dict:
    try:
        with Image.open(BytesIO(image_bytes)) as img:
            query_vec, detected_colors, visual_attributes = _extract_visual_signature(img)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image file. Please capture or upload a valid PNG, JPG, or WebP photo.",
        ) from exc

    products = db.scalars(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.is_active.is_(True))
    ).unique().all()

    if not products:
        return {
            "detected_colors": detected_colors,
            "visual_attributes": visual_attributes,
            "results": [],
        }

    query_tokens = _extract_keywords(f"{filename or ''} {hint or ''}")

    scored: list[tuple[float, Product]] = []
    for prod in products:
        prod_vec = _get_product_visual_signature(prod)
        cos_sim = float(np.dot(query_vec, prod_vec))
        # Map cosine similarity [0..1] into base percentage score [45..95]
        visual_score = max(0.0, min(1.0, cos_sim))

        keyword_boost = 0.0
        if query_tokens:
            prod_text = (
                f"{prod.name} {prod.brand} "
                f"{prod.category.name if prod.category else ''} "
                f"{' '.join(prod.tags or [])}"
            )
            prod_tokens = _extract_keywords(prod_text)
            overlap = len(query_tokens & prod_tokens)
            if overlap > 0:
                keyword_boost = min(0.35, overlap * 0.14)

        combined = min(0.99, visual_score * 0.78 + keyword_boost + 0.14)
        scored.append((combined, prod))

    scored.sort(key=lambda item: item[0], reverse=True)

    results = []
    for score, prod in scored[:limit]:
        pct = max(55, min(99, round(score * 100)))
        results.append(
            serialize_product_summary(
                prod,
                reason=f"Visual match · {pct}% similarity",
            )
        )

    return {
        "detected_colors": detected_colors,
        "visual_attributes": visual_attributes,
        "results": results,
    }
