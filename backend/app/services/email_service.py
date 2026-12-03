from email.message import EmailMessage
import logging
from pathlib import Path
import smtplib
from typing import Optional

from app.core.config import settings


logger = logging.getLogger("smartcart.email")


class EmailService:
    """Transactional email sender supporting SMTP with clean development fallback."""

    def send_email(
        self,
        to_email: str,
        subject: str,
        html_body: str,
        text_body: str,
        attachment_path: Optional[Path] = None,
        attachment_name: Optional[str] = None,
    ) -> bool:
        if not settings.SMTP_HOST or not settings.SMTP_USERNAME or not settings.SMTP_PASSWORD:
            if settings.EMAIL_CONSOLE_FALLBACK:
                logger.info(
                    "[EMAIL FALLBACK] To=%s | Subject=%s | Attachment=%s\n%s",
                    to_email,
                    subject,
                    attachment_name or "None",
                    text_body,
                )
                return True
            logger.warning("SMTP is not configured and fallback is disabled; skipping email to %s.", to_email)
            return False

        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        if attachment_path and attachment_path.exists():
            data = attachment_path.read_bytes()
            msg.add_attachment(
                data,
                maintype="application",
                subtype="pdf",
                filename=attachment_name or attachment_path.name,
            )

        try:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
                if settings.SMTP_USE_TLS:
                    server.starttls()
                server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                server.send_message(msg)
            return True
        except Exception as exc:
            logger.error("Failed to send SMTP email to %s: %s", to_email, exc)
            return False

    def send_welcome_email(self, to_email: str, name: str) -> bool:
        subject = "Welcome to SmartCart — Your Personalized Storefront Awaits"
        text = (
            f"Hi {name},\n\n"
            f"Welcome to SmartCart! Complete your profile and shopping preferences to unlock "
            f"curated product picks tailored just for you.\n\n"
            f"Visit SmartCart: {settings.FRONTEND_URL}\n"
        )
        html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
          <h2 style="color: #064e3b;">Welcome to SmartCart, {name}!</h2>
          <p>Your account is ready. Tell us what you love so we can personalize your storefront, deals, and recommendations.</p>
          <p style="margin: 24px 0;">
            <a href="{settings.FRONTEND_URL}/complete-profile" style="background:#059669;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">
              Complete Your Profile
            </a>
          </p>
          <p style="color:#475569;font-size:13px;">Thank you for choosing SmartCart.</p>
        </div>
        """
        return self.send_email(to_email, subject, html, text)

    def send_password_reset_email(self, to_email: str, name: str, reset_url: str) -> bool:
        subject = "SmartCart Password Reset Request"
        text = (
            f"Hi {name},\n\n"
            f"We received a request to reset your SmartCart password. "
            f"Use the secure link below within {settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES} minutes:\n"
            f"{reset_url}\n\n"
            f"If you did not request this, you can safely ignore this email.\n"
        )
        html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
          <h2 style="color: #064e3b;">Reset Your SmartCart Password</h2>
          <p>Hi {name}, click the button below to choose a new password. This link expires in {settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES} minutes.</p>
          <p style="margin: 24px 0;">
            <a href="{reset_url}" style="background:#059669;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">
              Reset Password
            </a>
          </p>
          <p style="color:#475569;font-size:12px;">If you did not request a password reset, please ignore this email.</p>
        </div>
        """
        return self.send_email(to_email, subject, html, text)

    def send_order_confirmation_email(
        self,
        to_email: str,
        name: str,
        order_number: str,
        total_amount: float,
        payment_method: str,
        invoice_pdf_path: Optional[Path] = None,
    ) -> bool:
        subject = f"SmartCart Order Confirmed — {order_number}"
        text = (
            f"Hi {name},\n\n"
            f"Thank you for shopping with SmartCart! Your order {order_number} for Rs. {total_amount:,.2f} "
            f"({payment_method.upper()}) has been placed.\n"
            f"Your PDF invoice is attached to this email.\n\n"
            f"Track your order: {settings.FRONTEND_URL}/account/orders\n"
        )
        html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
          <h2 style="color: #064e3b;">Order Confirmed: {order_number}</h2>
          <p>Hi {name}, thank you for your order!</p>
          <p><strong>Total Amount:</strong> ₹{total_amount:,.2f}<br/>
             <strong>Payment Method:</strong> {payment_method.upper()}</p>
          <p>Your GST invoice PDF is attached to this email for your records.</p>
          <p style="margin: 24px 0;">
            <a href="{settings.FRONTEND_URL}/account/orders" style="background:#059669;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">
              Track Order
            </a>
          </p>
        </div>
        """
        return self.send_email(
            to_email,
            subject,
            html,
            text,
            attachment_path=invoice_pdf_path,
            attachment_name=f"SmartCart-Invoice-{order_number}.pdf",
        )

    def send_payment_confirmation_email(
        self,
        to_email: str,
        name: str,
        order_number: str,
        amount: float,
        payment_id: str,
    ) -> bool:
        subject = f"Payment Received for Order {order_number}"
        text = (
            f"Hi {name},\n\n"
            f"We received your payment of Rs. {amount:,.2f} (Transaction ID: {payment_id}) "
            f"for order {order_number}.\n"
        )
        html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
          <h2 style="color: #064e3b;">Payment Confirmed</h2>
          <p>Hi {name}, your payment of <strong>₹{amount:,.2f}</strong> for order <strong>{order_number}</strong> was successful.</p>
          <p><strong>Transaction Reference:</strong> {payment_id}</p>
        </div>
        """
        return self.send_email(to_email, subject, html, text)

    def send_order_status_email(
        self,
        to_email: str,
        name: str,
        order_number: str,
        new_status: str,
    ) -> bool:
        subject = f"SmartCart Order {order_number} Update: {new_status}"
        text = (
            f"Hi {name},\n\n"
            f"Your SmartCart order {order_number} is now: {new_status}.\n"
            f"Track live progress at {settings.FRONTEND_URL}/account/orders\n"
        )
        html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
          <h2 style="color: #064e3b;">Order Status Update</h2>
          <p>Hi {name}, your order <strong>{order_number}</strong> status has been updated to:</p>
          <p style="font-size: 18px; font-weight: 700; color: #059669;">{new_status}</p>
          <p><a href="{settings.FRONTEND_URL}/account/orders">View Tracking Timeline</a></p>
        </div>
        """
        return self.send_email(to_email, subject, html, text)


email_service = EmailService()
