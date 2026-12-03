from sqlalchemy import select

from app.core.security import generate_secure_token
from app.models.user import PasswordResetToken, User


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health_endpoint(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "healthy"


def test_registration_profile_completion_and_personalization(client):
    # 1. Register new shopper
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Kabir Verma",
            "email": "kabir@example.com",
            "password": "StrongPassword@123",
        },
    )
    assert reg.status_code == 201, reg.text
    data = reg.json()
    assert data["is_new_user"] is True
    assert data["user"]["is_profile_completed"] is False
    token = data["access_token"]

    # 2. Complete profile with preferences
    comp = client.post(
        "/api/v1/users/complete-profile",
        headers=_auth_header(token),
        json={
            "full_name": "Kabir Verma",
            "phone": "+91 9988776655",
            "street_address": "14 Linking Road, Bandra West",
            "city": "Mumbai",
            "state": "Maharashtra",
            "country": "India",
            "pin_code": "400050",
            "preferences": {
                "preferred_categories": ["Electronics & Audio", "Books & Education"],
                "fashion_preferences": ["Minimalist"],
                "electronics_preferences": ["Mechanical Keyboards", "Wireless Audio"],
                "home_kitchen_preferences": [],
                "sports_fitness_preferences": [],
                "books_education_preferences": ["Software Architecture", "Technology"],
                "budget_min": 500,
                "budget_max": 15000,
                "favorite_brands": ["Keychron", "O'Reilly Media"],
            },
        },
    )
    assert comp.status_code == 200, comp.text
    profile_data = comp.json()
    assert profile_data["is_profile_completed"] is True
    assert len(profile_data["addresses"]) == 1

    # 3. Verify theme & voice accessibility preferences persist in DB
    upd_ui = client.put(
        "/api/v1/users/me",
        headers=_auth_header(token),
        json={"theme_preference": "dark", "voice_assist_enabled": False},
    )
    assert upd_ui.status_code == 200
    assert upd_ui.json()["theme_preference"] == "dark"
    assert upd_ui.json()["voice_assist_enabled"] is False

    # 4. Verify personalized dashboard reflects preferences
    dash = client.get("/api/v1/products/dashboard", headers=_auth_header(token))
    assert dash.status_code == 200
    feed = dash.json()
    assert len(feed["recommended"]) >= 4
    top_brands = {p["brand"] for p in feed["recommended"][:5]}
    assert "Keychron" in top_brands or "O'Reilly Media" in top_brands


def test_password_reset_flow(client, db_session):
    resp = client.post("/api/v1/auth/forgot-password", json={"email": "kabir@example.com"})
    assert resp.status_code == 200

    # Inject a known secure reset token to simulate clicking email link
    user = db_session.scalar(select(User).where(User.email == "kabir@example.com"))
    raw, token_hash = generate_secure_token()
    from datetime import datetime, timedelta, timezone

    db_session.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
        )
    )
    db_session.commit()

    reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw, "new_password": "NewStrongPassword@99"},
    )
    assert reset.status_code == 200

    # Reusing the same token must fail
    reuse = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw, "new_password": "AnotherPassword@99"},
    )
    assert reuse.status_code == 400

    # Login with new password succeeds
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "kabir@example.com", "password": "NewStrongPassword@99"},
    )
    assert login.status_code == 200


def test_cart_checkout_razorpay_invoice_and_isolation(client):
    # Login as seeded shopper Aria
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "aria@smartcart.com", "password": "Shopper@1234"},
    )
    assert login.status_code == 200
    aria_token = login.json()["access_token"]

    # Fetch products & pick one
    prods = client.get("/api/v1/products").json()
    target = prods[0]

    # Product detail + view tracking + review
    detail = client.get(f"/api/v1/products/{target['id']}", headers=_auth_header(aria_token))
    assert detail.status_code == 200
    assert "related_products" in detail.json()

    # Wishlist toggle
    wl_add = client.post(f"/api/v1/wishlist/{target['id']}", headers=_auth_header(aria_token))
    assert wl_add.status_code == 201
    wl_list = client.get("/api/v1/wishlist", headers=_auth_header(aria_token)).json()
    assert any(item["product_id"] == target["id"] for item in wl_list)

    # Add to cart (quantity 2 to satisfy SMART10 ₹1500 minimum) & apply coupon SMART10
    add_cart = client.post(
        "/api/v1/cart/items",
        headers=_auth_header(aria_token),
        json={"product_id": target["id"], "quantity": 2},
    )
    assert add_cart.status_code == 201
    coupon = client.post(
        "/api/v1/cart/apply-coupon",
        headers=_auth_header(aria_token),
        json={"code": "SMART10"},
    )
    assert coupon.status_code == 200
    assert coupon.json()["coupon_code"] == "SMART10"
    assert coupon.json()["discount_amount"] > 0

    # Create Razorpay test-mode order & simulate signature
    rzp_create = client.post(
        "/api/v1/orders/razorpay/create-order",
        headers=_auth_header(aria_token),
        json={},
    )
    assert rzp_create.status_code == 200
    rzp_order_id = rzp_create.json()["razorpay_order_id"]

    # Reject forged signature
    bad_order = client.post(
        "/api/v1/orders",
        headers=_auth_header(aria_token),
        json={
            "payment_method": "razorpay",
            "razorpay_order_id": rzp_order_id,
            "razorpay_payment_id": "pay_fake",
            "razorpay_signature": "forged_signature",
            "shipping_address": {
                "recipient_name": "Aria Sharma",
                "phone": "+91 9876543210",
                "street_address": "42 Residency Road",
                "city": "Bengaluru",
                "state": "Karnataka",
                "country": "India",
                "pin_code": "560038",
            },
        },
    )
    assert bad_order.status_code == 400

    # Authorize simulated payment properly
    sim_auth = client.post(
        "/api/v1/orders/razorpay/simulate-authorize",
        headers=_auth_header(aria_token),
        json={"razorpay_order_id": rzp_order_id},
    )
    assert sim_auth.status_code == 200
    auth_payload = sim_auth.json()

    idem_key = "test-idem-order-1"
    place = client.post(
        "/api/v1/orders",
        headers=_auth_header(aria_token),
        json={
            "payment_method": "razorpay",
            "idempotency_key": idem_key,
            "razorpay_order_id": auth_payload["razorpay_order_id"],
            "razorpay_payment_id": auth_payload["razorpay_payment_id"],
            "razorpay_signature": auth_payload["razorpay_signature"],
            "shipping_address": {
                "recipient_name": "Aria Sharma",
                "phone": "+91 9876543210",
                "street_address": "42 Residency Road",
                "city": "Bengaluru",
                "state": "Karnataka",
                "country": "India",
                "pin_code": "560038",
            },
        },
    )
    assert place.status_code == 201, place.text
    order = place.json()
    assert order["status"] == "Order Confirmed"
    assert order["payment_status"] == "Paid"
    assert order["invoice"] is not None

    # Idempotency prevents duplicate orders
    duplicate = client.post(
        "/api/v1/orders",
        headers=_auth_header(aria_token),
        json={
            "payment_method": "razorpay",
            "idempotency_key": idem_key,
            "razorpay_order_id": auth_payload["razorpay_order_id"],
            "razorpay_payment_id": auth_payload["razorpay_payment_id"],
            "razorpay_signature": auth_payload["razorpay_signature"],
            "shipping_address": {
                "recipient_name": "Aria Sharma",
                "phone": "+91 9876543210",
                "street_address": "42 Residency Road",
                "city": "Bengaluru",
                "state": "Karnataka",
                "country": "India",
                "pin_code": "560038",
            },
        },
    )
    assert duplicate.status_code == 201
    assert duplicate.json()["id"] == order["id"]

    # Download PDF invoice
    pdf_resp = client.get(f"/api/v1/orders/{order['id']}/invoice", headers=_auth_header(aria_token))
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content[:4] == b"%PDF"

    # Another user must NOT be able to access Aria's order or invoice
    kabir_login = client.post(
        "/api/v1/auth/login",
        json={"email": "kabir@example.com", "password": "NewStrongPassword@99"},
    )
    kabir_token = kabir_login.json()["access_token"]
    forbidden_order = client.get(f"/api/v1/orders/{order['id']}", headers=_auth_header(kabir_token))
    assert forbidden_order.status_code == 403
    forbidden_pdf = client.get(f"/api/v1/orders/{order['id']}/invoice", headers=_auth_header(kabir_token))
    assert forbidden_pdf.status_code == 403


def test_admin_rbac_and_operations(client):
    # Normal customer blocked from admin endpoints
    shopper_login = client.post(
        "/api/v1/auth/login",
        json={"email": "aria@smartcart.com", "password": "Shopper@1234"},
    )
    shopper_token = shopper_login.json()["access_token"]
    denied = client.get("/api/v1/admin/analytics", headers=_auth_header(shopper_token))
    assert denied.status_code == 403

    # Admin login
    admin_login = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@smartcart.com", "password": "Admin@1234"},
    )
    assert admin_login.status_code == 200
    admin_token = admin_login.json()["access_token"]

    analytics = client.get("/api/v1/admin/analytics", headers=_auth_header(admin_token))
    assert analytics.status_code == 200
    assert analytics.json()["total_products"] >= 16

    # Admin updates an existing order status
    orders = client.get("/api/v1/admin/orders", headers=_auth_header(admin_token)).json()
    if orders:
        oid = orders[0]["id"]
        upd = client.put(
            f"/api/v1/admin/orders/{oid}/status",
            headers=_auth_header(admin_token),
            json={"status": "Shipped", "note": "Dispatched via BlueDart Express"},
        )
        assert upd.status_code == 200
        assert upd.json()["status"] == "Shipped"


def test_visual_camera_search_endpoint(client):
    from io import BytesIO
    from PIL import Image

    # Create a real in-memory PNG test image
    buf = BytesIO()
    Image.new("RGB", (64, 64), color=(20, 20, 25)).save(buf, format="PNG")
    buf.seek(0)

    resp = client.post(
        "/api/v1/products/visual-search",
        files={"file": ("camera_headphones.png", buf, "image/png")},
        data={"hint": "wireless headphones"},
    )
    assert resp.status_code == 200, resp.text
    payload = resp.json()
    assert len(payload["detected_colors"]) >= 1
    assert len(payload["results"]) >= 1
    assert "Visual match" in payload["results"][0]["recommendation_reason"]

    # Reject non-image bytes
    bad = client.post(
        "/api/v1/products/visual-search",
        files={"file": ("not_an_image.txt", BytesIO(b"hello world"), "text/plain")},
    )
    assert bad.status_code == 400


def test_voice_audio_search_endpoint(client):
    # 1. Spoken product query with price constraint
    resp = client.post(
        "/api/v1/products/voice-search",
        json={"transcript": "find me wireless headphones under 30000"},
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["intent"] == "search"
    assert data["max_price"] == 30000
    assert len(data["results"]) >= 1
    assert "Top result:" in data["spoken_summary"]

    # 2. Spoken navigation command
    nav = client.post(
        "/api/v1/products/voice-search",
        json={"transcript": "go to my orders"},
    )
    assert nav.status_code == 200
    assert nav.json()["intent"] == "navigate"
    assert nav.json()["target_route"] == "/account/orders"


def test_smart_bundle_builder_endpoint(client):
    resp = client.post(
        "/api/v1/products/smart-bundle",
        json={"goal": "Work From Home Desk Setup", "max_budget": 25000, "max_items": 4},
    )
    assert resp.status_code == 200, resp.text
    bundle = resp.json()
    assert len(bundle["slots"]) >= 2
    assert bundle["subtotal"] <= 25000
    assert bundle["recommended_coupon"] is not None
    assert bundle["final_estimated_total"] <= bundle["subtotal"]


def test_product_comparison_endpoint(client):
    prods = client.get("/api/v1/products").json()
    ids = [prods[0]["id"], prods[1]["id"], prods[2]["id"]]

    resp = client.post("/api/v1/products/compare", json={"product_ids": ids})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert len(data["items"]) == 3
    assert len(data["spec_keys"]) >= 1
    assert data["best_price_product_id"] in ids
    assert data["best_rated_product_id"] in ids
    assert "Comparing 3 products" in data["spoken_summary"]
