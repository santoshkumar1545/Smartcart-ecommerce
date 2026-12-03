import hashlib
import hmac
import secrets
from typing import Optional

from fastapi import HTTPException, status
import razorpay

from app.core.config import settings


SIMULATED_KEY_ID = "rzp_test_smartcart_sim"
SIMULATED_SECRET = "smartcart_local_razorpay_test_secret"


class PaymentService:
    """Razorpay Test Mode integration with genuine HMAC signature verification."""

    @property
    def has_live_test_credentials(self) -> bool:
        return bool(
            settings.RAZORPAY_KEY_ID
            and settings.RAZORPAY_KEY_SECRET
            and not settings.RAZORPAY_KEY_ID.endswith("your_key_id")
            and not settings.RAZORPAY_KEY_SECRET.startswith("your_")
        )

    def _client(self) -> razorpay.Client:
        return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))

    def create_razorpay_order(self, amount_rupees: float, receipt: str) -> dict:
        amount_paise = max(100, int(round(amount_rupees * 100)))
        if self.has_live_test_credentials:
            try:
                order = self._client().order.create(
                    {
                        "amount": amount_paise,
                        "currency": "INR",
                        "receipt": receipt,
                        "payment_capture": 1,
                    }
                )
                return {
                    "razorpay_order_id": order["id"],
                    "razorpay_key_id": settings.RAZORPAY_KEY_ID,
                    "amount_paise": amount_paise,
                    "currency": "INR",
                    "total_amount": round(amount_rupees, 2),
                    "is_test_simulation": False,
                }
            except Exception as exc:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Razorpay order creation failed: {exc}",
                ) from exc

        # Local Razorpay Test-Mode Simulation when API keys are not yet supplied
        sim_order_id = f"order_sim_{secrets.token_hex(8)}"
        return {
            "razorpay_order_id": sim_order_id,
            "razorpay_key_id": SIMULATED_KEY_ID,
            "amount_paise": amount_paise,
            "currency": "INR",
            "total_amount": round(amount_rupees, 2),
            "is_test_simulation": True,
        }

    def generate_simulated_signature(self, razorpay_order_id: str, razorpay_payment_id: str) -> str:
        payload = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
        return hmac.new(SIMULATED_SECRET.encode("utf-8"), payload, hashlib.sha256).hexdigest()

    def verify_razorpay_signature(
        self,
        razorpay_order_id: Optional[str],
        razorpay_payment_id: Optional[str],
        razorpay_signature: Optional[str],
    ) -> bool:
        if not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
            return False

        if razorpay_order_id.startswith("order_sim_") and not self.has_live_test_credentials:
            expected = self.generate_simulated_signature(razorpay_order_id, razorpay_payment_id)
            return hmac.compare_digest(expected, razorpay_signature)

        if not self.has_live_test_credentials:
            return False

        payload = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
        expected = hmac.new(
            settings.RAZORPAY_KEY_SECRET.encode("utf-8"),
            payload,
            hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(expected, razorpay_signature)


payment_service = PaymentService()
