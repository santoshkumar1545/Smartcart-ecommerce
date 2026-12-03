from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.core.config import settings
from app.models.commerce import Order
from app.models.user import User


BRAND_DARK = colors.HexColor("#064E3B")
BRAND_ACCENT = colors.HexColor("#059669")
SLATE_900 = colors.HexColor("#0F172A")
SLATE_600 = colors.HexColor("#475569")
SLATE_200 = colors.HexColor("#E2E8F0")
BG_SUBTLE = colors.HexColor("#F8FAFC")


def generate_invoice_pdf(order: Order, user: User, invoice_number: str) -> Path:
    """Create a branded ReportLab PDF invoice for a confirmed order."""
    filename = f"{invoice_number}.pdf"
    output_path = settings.invoice_path / filename

    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"SmartCart Invoice {invoice_number}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "BrandTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=22,
        textColor=BRAND_DARK,
        spaceAfter=2,
    )
    subtitle_style = ParagraphStyle(
        "SubTitle",
        parent=styles["Normal"],
        fontSize=9,
        textColor=SLATE_600,
    )
    section_heading = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading3"],
        fontName="Helvetica-Bold",
        fontSize=10,
        textColor=BRAND_DARK,
        spaceBefore=6,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "Body",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13,
        textColor=SLATE_900,
    )

    elements = []

    # Header Banner
    header_table = Table(
        [
            [
                Paragraph("SmartCart", title_style),
                Paragraph(
                    f"<b>TAX INVOICE</b><br/>Invoice #: {invoice_number}<br/>Order #: {order.order_number}",
                    ParagraphStyle("RightMeta", parent=body_style, alignment=2),
                ),
            ],
            [
                Paragraph("Personalized Smart E-Commerce Platform<br/>support@smartcart.local | GSTIN: 29SMARTC1234F1Z5", subtitle_style),
                Paragraph(
                    f"Date: {order.created_at.strftime('%d %b %Y, %I:%M %p UTC')}",
                    ParagraphStyle("RightDate", parent=subtitle_style, alignment=2),
                ),
            ],
        ],
        colWidths=[105 * mm, 69 * mm],
    )
    header_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LINEBELOW", (0, 1), (-1, 1), 1.2, BRAND_ACCENT),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 10),
            ]
        )
    )
    elements.append(header_table)
    elements.append(Spacer(1, 12))

    # Customer & Payment Information
    addr = order.shipping_address or {}
    address_lines = (
        f"<b>{addr.get('recipient_name', user.name)}</b><br/>"
        f"{addr.get('street_address', '')}<br/>"
        f"{addr.get('city', '')}, {addr.get('state', '')} - {addr.get('pin_code', '')}<br/>"
        f"{addr.get('country', 'India')}<br/>"
        f"Phone: {addr.get('phone', 'N/A')}<br/>"
        f"Email: {user.email}"
    )
    payment_txn = (
        order.payment.razorpay_payment_id
        if order.payment and order.payment.razorpay_payment_id
        else "Cash on Delivery"
    )
    payment_lines = (
        f"<b>Method:</b> {order.payment_method.upper()}<br/>"
        f"<b>Payment Status:</b> {order.payment_status}<br/>"
        f"<b>Order Status:</b> {order.status}<br/>"
        f"<b>Transaction Ref:</b> {payment_txn}<br/>"
        f"<b>Coupon:</b> {order.coupon_code or 'None'}"
    )

    info_table = Table(
        [
            [
                Paragraph("BILL TO / SHIP TO", section_heading),
                Paragraph("PAYMENT & ORDER DETAILS", section_heading),
            ],
            [Paragraph(address_lines, body_style), Paragraph(payment_lines, body_style)],
        ],
        colWidths=[92 * mm, 82 * mm],
    )
    info_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BACKGROUND", (0, 0), (-1, 0), BG_SUBTLE),
                ("BOX", (0, 0), (-1, -1), 0.5, SLATE_200),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, SLATE_200),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(info_table)
    elements.append(Spacer(1, 14))

    # Line Items Table
    items_data = [["#", "Product", "SKU", "Qty", "Unit Price (Rs.)", "Total (Rs.)"]]
    for idx, item in enumerate(order.items, start=1):
        items_data.append(
            [
                str(idx),
                Paragraph(item.product_name, body_style),
                item.product_sku,
                str(item.quantity),
                f"{float(item.unit_price):,.2f}",
                f"{float(item.total_price):,.2f}",
            ]
        )

    items_table = Table(
        items_data,
        colWidths=[10 * mm, 72 * mm, 28 * mm, 14 * mm, 25 * mm, 25 * mm],
        repeatRows=1,
    )
    items_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), BRAND_DARK),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 9),
                ("ALIGN", (0, 0), (0, -1), "CENTER"),
                ("ALIGN", (3, 0), (-1, -1), "RIGHT"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BG_SUBTLE]),
                ("BOX", (0, 0), (-1, -1), 0.6, SLATE_200),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, SLATE_200),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(items_table)
    elements.append(Spacer(1, 14))

    # Price Summary Table
    summary_rows = [
        ["Subtotal", f"Rs. {float(order.subtotal):,.2f}"],
        ["Coupon / Offer Discount", f"- Rs. {float(order.discount_amount):,.2f}"],
        ["Estimated Tax (18% GST)", f"Rs. {float(order.tax_amount):,.2f}"],
        ["Delivery Charges", f"Rs. {float(order.delivery_charge):,.2f}"],
        ["Grand Total", f"Rs. {float(order.total_amount):,.2f}"],
    ]
    summary_table = Table(summary_rows, colWidths=[45 * mm, 35 * mm], hAlign="RIGHT")
    summary_table.setStyle(
        TableStyle(
            [
                ("ALIGN", (0, 0), (0, -1), "LEFT"),
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("FONTSIZE", (0, 0), (-1, -2), 9.5),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, -1), (-1, -1), 11),
                ("BACKGROUND", (0, -1), (-1, -1), BRAND_DARK),
                ("TEXTCOLOR", (0, -1), (-1, -1), colors.white),
                ("BOX", (0, 0), (-1, -1), 0.6, SLATE_200),
                ("LINEABOVE", (0, -1), (-1, -1), 1, BRAND_ACCENT),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    elements.append(summary_table)
    elements.append(Spacer(1, 22))

    footer_note = Paragraph(
        "This is a computer-generated invoice from SmartCart and does not require a physical signature. "
        "For support, contact support@smartcart.local.",
        subtitle_style,
    )
    elements.append(footer_note)

    doc.build(elements)
    return output_path
