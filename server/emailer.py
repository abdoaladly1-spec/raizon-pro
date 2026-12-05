"""إرسال إشعارات الفواتير والمرتجعات والمصروفات وتقارير الإقفال عبر Gmail SMTP بنمط داكن ومختصر - Flare One System Cashier."""
import base64
import html
import smtplib
import ssl
from datetime import datetime
from email import encoders
from email.mime.base import MIMEBase
from email.mime.image import MIMEImage
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import assets_data
import config
import database

email_mode = config.email_mode

BRAND_NAME = "Flare One System Cashier"
LOGO_CID = "flare_logo"

ARABIC_MONTHS = {
    1: "يناير", 2: "فبراير", 3: "مارس", 4: "أبريل",
    5: "مايو", 6: "يونيو", 7: "يوليو", 8: "أغسطس",
    9: "سبتمبر", 10: "أكتوبر", 11: "نوفمبر", 12: "ديسمبر",
}

PAYMENT_METHODS = {
    "cash": "نقداً",
    "card": "إنستاباي / تحويل بنكي",
    "visa": "بطاقة / فيزا",
    "mixed": "دفع مختلط",
    "split": "دفع مقسّم",
    "credit": "آجل",
    "online": "إلكتروني",
    "wallet": "محفظة",
    "vodafone_cash": "محفظة",
    "instapay": "إنستاباي",
    "loyalty": "نقاط ولاء",
}

EXPENSE_CATEGORIES = {
    "rent": "إيجار",
    "utilities": "فواتير ومرافق",
    "supplies": "مستلزمات",
    "salaries": "رواتب وعمولات",
    "maintenance": "صيانة",
    "marketing": "تسويق",
    "other": "متنوعة",
}


def _esc(val: Any) -> str:
    return html.escape(str(val if val is not None else ""))


def _num(val: Any, default: float = 0.0) -> float:
    try:
        return float(val)
    except (TypeError, ValueError):
        return default


def _money(val: Any) -> str:
    return f"{_num(val):,.2f}"


def _format_datetime(date_str: Any = None, time_str: Any = None, timestamp: Any = None) -> str:
    dt: Optional[datetime] = None
    if timestamp:
        try:
            ts = float(timestamp)
            if ts > 1e11:
                ts /= 1000.0
            dt = datetime.fromtimestamp(ts)
        except Exception:
            dt = None
    if dt is None and date_str:
        s = str(date_str).strip()
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d"):
            try:
                dt = datetime.strptime(s[:19], fmt)
                break
            except Exception:
                continue
    if dt is None:
        dt = datetime.now()

    month_ar = ARABIC_MONTHS.get(dt.month, str(dt.month))
    hour = dt.hour
    period = "م" if hour >= 12 else "ص"
    hour12 = hour % 12 or 12
    time_part = str(time_str).strip() if time_str else f"{hour12:02d}:{dt.minute:02d} {period}"
    return f"{dt.day:02d} {month_ar} {dt.year} • {time_part}"


def _get_logo_bytes() -> Optional[bytes]:
    b64 = getattr(assets_data, "FLARE_LOGO_BASE64", None) or getattr(assets_data, "RIZON_LOGO_BASE64", None)
    if b64:
        try:
            return base64.b64decode(b64)
        except Exception:
            pass
    for p in (
        Path(__file__).resolve().parent / "assets" / "email_logo.png",
        Path(__file__).resolve().parent.parent / "public" / "logo.png",
        Path(__file__).resolve().parent.parent / "logo.png",
    ):
        if p.exists():
            try:
                return p.read_bytes()
            except Exception:
                pass
    return None


def _attach_email_logo(msg: MIMEMultipart) -> None:
    try:
        raw = _get_logo_bytes()
        if raw:
            img = MIMEImage(raw, _subtype="png")
            img.add_header("Content-ID", f"<{LOGO_CID}>")
            img.add_header("Content-Disposition", "inline", filename="flare_one_logo.png")
            msg.attach(img)
    except Exception as exc:
        print(f"[EMAIL][LOGO_ATTACH_ERROR] {exc}")


def _info_rows(rows: List[Tuple[str, str, Optional[str]]]) -> str:
    parts = []
    total_rows = len(rows)
    for idx, (label, value, color) in enumerate(rows):
        border = "border-bottom:1px solid #1e293b;" if idx < total_rows - 1 else ""
        val_color = color or "#f1f5f9"
        parts.append(
            f"""
            <tr>
              <td style="padding:7px 11px; font-size:12px; color:#94a3b8; font-weight:600; width:36%; {border} text-align:right; vertical-align:top;">{_esc(label)}</td>
              <td style="padding:7px 11px; font-size:12px; color:{val_color}; font-weight:700; width:64%; {border} text-align:left; vertical-align:top; word-break:break-word;">{value}</td>
            </tr>"""
        )
    return f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%; border-collapse:separate; border-spacing:0; background:#11192b; border:1px solid #1e293b; border-radius:10px; margin-bottom:10px;">
      {''.join(parts)}
    </table>"""


def _items_table(items: List[Dict[str, Any]], accent: str = "#34d399") -> str:
    rows_html = []
    for idx, it in enumerate(items or []):
        name = _esc(it.get("name") or it.get("itemName") or it.get("item_name") or "خدمة / صنف")
        qty = _num(it.get("quantity", it.get("qty", 1)), 1)
        qty_str = str(int(qty)) if qty == int(qty) else f"{qty:.2f}"
        price = _num(it.get("price", it.get("unitPrice", it.get("unit_price", 0))))
        line_total = _num(it.get("total", it.get("refundAmount", it.get("refund_amount", price * qty))))
        border = "border-bottom:1px solid #1e293b;" if idx < len(items) - 1 else ""
        rows_html.append(
            f"""
            <tr>
              <td style="padding:7px 8px; font-size:12px; color:#f1f5f9; font-weight:600; text-align:right; {border} word-break:break-word;">{name}</td>
              <td style="padding:7px 4px; font-size:11.5px; color:#94a3b8; font-weight:600; text-align:center; {border} white-space:nowrap;">{qty_str}</td>
              <td style="padding:7px 5px; font-size:11.5px; color:#94a3b8; text-align:left; {border} white-space:nowrap;" dir="ltr">{_money(price)}</td>
              <td style="padding:7px 8px; font-size:12px; color:{accent}; font-weight:700; text-align:left; {border} white-space:nowrap;" dir="ltr">{_money(line_total)}</td>
            </tr>"""
        )

    if not rows_html:
        rows_html.append(
            '<tr><td colspan="4" style="padding:10px; text-align:center; font-size:12px; color:#64748b;">لا توجد أصناف</td></tr>'
        )

    return f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%; table-layout:fixed; border-collapse:separate; border-spacing:0; background:#11192b; border:1px solid #1e293b; border-radius:10px; overflow:hidden; margin-bottom:10px;">
      <thead>
        <tr style="background:#162036;">
          <th style="width:45%; padding:7px 8px; font-size:11px; color:#94a3b8; font-weight:700; text-align:right; border-bottom:1px solid #1e293b;">الصنف</th>
          <th style="width:13%; padding:7px 4px; font-size:11px; color:#94a3b8; font-weight:700; text-align:center; border-bottom:1px solid #1e293b;">الكمية</th>
          <th style="width:20%; padding:7px 5px; font-size:11px; color:#94a3b8; font-weight:700; text-align:left; border-bottom:1px solid #1e293b;">السعر</th>
          <th style="width:22%; padding:7px 8px; font-size:11px; color:{accent}; font-weight:700; text-align:left; border-bottom:1px solid #1e293b;">الإجمالي</th>
        </tr>
      </thead>
      <tbody>
        {''.join(rows_html)}
      </tbody>
    </table>"""


def _total_bar(
    label: str,
    amount_text: str,
    bg: str = "#09211b",
    border: str = "#115e46",
    amount_color: str = "#34d399",
) -> str:
    return f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%; background:{bg}; border:1px solid {border}; border-radius:10px;">
      <tr>
        <td style="padding:10px 13px; text-align:right; vertical-align:middle; font-size:13px; font-weight:800; color:#e2e8f0;">{_esc(label)}</td>
        <td style="padding:10px 13px; text-align:left; vertical-align:middle; white-space:nowrap;" dir="ltr">
          <span style="font-size:18px; font-weight:900; color:{amount_color};">{_esc(amount_text)}</span>
          <span style="font-size:11px; font-weight:700; color:#94a3b8; margin-left:4px;">EGP</span>
        </td>
      </tr>
    </table>"""


def _wrap_email(
    doc_title: str,
    dt_text: str,
    badge_text: str,
    badge_bg: str,
    badge_color: str,
    accent_bar: str,
    content_html: str,
) -> str:
    """قالب داكن مضغوط ومرتب يعرض محتويات المستند فقط بوضوح تام على الموبايل."""
    return f"""<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <title>{_esc(doc_title)} - {BRAND_NAME}</title>
</head>
<body style="margin:0; padding:0; background-color:#060a12; font-family:'Segoe UI', Tahoma, Arial, sans-serif; color:#f1f5f9;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="rtl" style="width:100%; background-color:#060a12; padding:12px 8px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="rtl" style="width:100%; max-width:500px; background:#0b1220; border-radius:14px; overflow:hidden; border:1px solid #1e293b;">
          <tr>
            <td style="height:3px; background:{accent_bar}; font-size:0; line-height:0;">&nbsp;</td>
          </tr>

          <!-- الترويسة المختصرة: اللوجو + الاسم + الحالة -->
          <tr>
            <td style="padding:12px 14px; border-bottom:1px solid #1e293b;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="rtl" style="width:100%;">
                <tr>
                  <td style="width:40px; vertical-align:middle; text-align:right; padding-left:10px;">
                    <div style="width:36px; height:36px; background:#11192b; border:1px solid #1e293b; border-radius:9px; padding:4px; box-sizing:border-box;">
                      <img src="cid:{LOGO_CID}" alt="Flare One" width="28" height="28" style="display:block; width:28px; height:28px; border:0; object-fit:contain; margin:0 auto;" />
                    </div>
                  </td>
                  <td style="vertical-align:middle; text-align:right;">
                    <div style="color:#ffffff; font-size:14px; font-weight:800; line-height:1.2;" dir="ltr">{BRAND_NAME}</div>
                    <div style="color:#94a3b8; font-size:11px; margin-top:2px;">{_esc(doc_title)} • {_esc(dt_text)}</div>
                  </td>
                  <td style="vertical-align:middle; text-align:left; white-space:nowrap; padding-right:6px;">
                    <span style="display:inline-block; background:{badge_bg}; color:{badge_color}; font-size:11px; font-weight:700; padding:4px 9px; border-radius:999px;">{_esc(badge_text)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- محتوى المستند -->
          <tr>
            <td style="padding:12px 14px;">
              {content_html}
            </td>
          </tr>

          <!-- تذييل مختصر -->
          <tr>
            <td style="padding:8px 14px; border-top:1px solid #1e293b; text-align:center; font-size:10.5px; color:#64748b;" dir="ltr">
              {BRAND_NAME}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _dispatch_mime_email(
    mail: Dict[str, str],
    record_id: str,
    log_tag: str,
    attachments: Optional[List[Tuple[str, bytes, str]]] = None,
) -> Dict[str, str]:
    mode = config.email_mode()
    recipient = config.EMAIL_TO
    sender = config.EMAIL_FROM or config.SMTP_USER

    if mode == "off":
        database.log_email(record_id, recipient, mail["subject"], mail["plain"], "off", "skipped")
        return {"status": "skipped", "mode": "off"}

    if mode == "simulation" or not recipient:
        database.log_email(
            record_id, recipient or "(غير محدد)", mail["subject"], mail["plain"], "simulation", "simulated"
        )
        print(f"[EMAIL][SIMULATION] {mail['subject']} -> {recipient or '(غير محدد)'}")
        return {"status": "simulated", "mode": "simulation"}

    try:
        if attachments:
            msg = MIMEMultipart("mixed")
            related = MIMEMultipart("related")
            alt_part = MIMEMultipart("alternative")
            alt_part.attach(MIMEText(mail["plain"], "plain", "utf-8"))
            alt_part.attach(MIMEText(mail["html"], "html", "utf-8"))
            related.attach(alt_part)
            _attach_email_logo(related)
            msg.attach(related)

            for att_name, att_bytes, att_mime in attachments:
                main_type, _, sub_type = att_mime.partition("/")
                part = MIMEBase(main_type or "application", sub_type or "octet-stream")
                part.set_payload(att_bytes)
                encoders.encode_base64(part)
                part.add_header("Content-Disposition", f'attachment; filename="{att_name}"')
                msg.attach(part)
        else:
            msg = MIMEMultipart("related")
            alt_part = MIMEMultipart("alternative")
            alt_part.attach(MIMEText(mail["plain"], "plain", "utf-8"))
            alt_part.attach(MIMEText(mail["html"], "html", "utf-8"))
            msg.attach(alt_part)
            _attach_email_logo(msg)

        msg["Subject"] = mail["subject"]
        msg["From"] = formataddr((BRAND_NAME, sender))
        msg["Reply-To"] = sender
        msg["To"] = recipient
        msg["Date"] = formatdate(localtime=True)
        msg["Message-ID"] = make_msgid(domain="gmail.com")

        context = ssl.create_default_context()
        with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=20) as server:
            server.starttls(context=context)
            server.login(config.SMTP_USER, config.SMTP_PASSWORD)
            server.sendmail(sender, [recipient], msg.as_string())

        database.log_email(record_id, recipient, mail["subject"], mail["plain"], "live", "sent")
        print(f"[EMAIL][SENT] {mail['subject']} -> {recipient}")
        return {"status": "sent", "mode": "live"}
    except Exception as exc:  # noqa: BLE001
        database.log_email(record_id, recipient, mail["subject"], mail["plain"], "live", "failed", str(exc))
        print(f"[EMAIL][{log_tag}_FAILED] {exc}")
        return {"status": "failed", "mode": "live", "error": str(exc)}


# =====================================================================
# 1. فاتورة مبيعات
# =====================================================================
def build_invoice_email(inv: Dict[str, Any]) -> Dict[str, str]:
    inv_id = str(inv.get("local_id") or inv.get("invoice_id") or inv.get("id") or "0")
    customer = str(inv.get("customerName") or inv.get("customer_name") or "عميل نقدي")
    phone = str(inv.get("customerPhone") or inv.get("customer_phone") or inv.get("phone") or "").strip()
    cashier = str(inv.get("createdBy") or inv.get("created_by") or inv.get("cashier") or "الكاشير")
    branch = str(inv.get("branchName") or inv.get("branch_name") or inv.get("locationName") or "").strip()
    pay_key = str(inv.get("paymentMethod") or inv.get("payment_method") or "cash").lower()
    pay_ar = PAYMENT_METHODS.get(pay_key, pay_key)
    dt_ar = _format_datetime(inv.get("date"), inv.get("time"), inv.get("timestamp"))
    items = inv.get("items") or []
    total = _num(inv.get("total"))
    discount = _num(inv.get("discountAmount") or inv.get("discount_amount") or inv.get("discount"))
    tax = _num(inv.get("taxAmount") or inv.get("tax_amount") or inv.get("tax"))
    notes = str(inv.get("notes") or "").strip()

    cust_display = f"{_esc(customer)}" + (f" <span style='color:#94a3b8; font-weight:600;' dir='ltr'>({_esc(phone)})</span>" if phone else "")
    info: List[Tuple[str, str, Optional[str]]] = [
        ("العميل", cust_display, None),
        ("الكاشير / الدفع", f"{_esc(cashier)} • <span style='color:#34d399;'>{_esc(pay_ar)}</span>", None),
    ]
    if branch:
        info.append(("الفرع", _esc(branch), None))
    if discount > 0:
        info.append(("الخصم", f"<span dir='ltr'>-{_money(discount)} EGP</span>", "#fbbf24"))
    if tax > 0:
        info.append(("الضريبة", f"<span dir='ltr'>{_money(tax)} EGP</span>", None))
    if notes:
        info.append(("ملاحظات", _esc(notes), "#cbd5e1"))

    content = _info_rows(info) + _items_table(items, accent="#34d399") + _total_bar("الإجمالي الصافي", _money(total))

    body_html = _wrap_email(
        doc_title=f"فاتورة #{inv_id}",
        dt_text=dt_ar,
        badge_text="✓ مدفوعة",
        badge_bg="rgba(16,185,129,0.16)",
        badge_color="#34d399",
        accent_bar="#10b981",
        content_html=content,
    )

    subject = f"{config.EMAIL_SUBJECT_PREFIX} فاتورة #{inv_id} • {_money(total)} ج.م"
    plain = f"{BRAND_NAME} | فاتورة #{inv_id} | {dt_ar} | {customer} | الإجمالي: {_money(total)} ج.م\n"
    return {"subject": subject, "html": body_html, "plain": plain}


def send_invoice_notification(inv: Dict[str, Any]) -> Dict[str, str]:
    return _dispatch_mime_email(build_invoice_email(inv), str(inv.get("id") or ""), "INVOICE")


# =====================================================================
# 2. تقفيل الوردية
# =====================================================================
def build_closing_email(rep: Dict[str, Any]) -> Dict[str, str]:
    rep_id = str(rep.get("id") or "CLOSE")
    performed_by = str(rep.get("performedBy") or "الكاشير")
    branch = str(rep.get("branchName") or rep.get("locationName") or "").strip()
    dt_ar = _format_datetime(rep.get("date"), None, rep.get("timestamp"))
    opening = _num(rep.get("openingBalance"))
    cash_sales = _num(rep.get("cashSales"))
    card_sales = _num(rep.get("cardSales"))
    wallet_sales = _num(rep.get("walletSales"))
    expenses = _num(rep.get("totalExpenses"))
    expected = _num(rep.get("expectedCash"))
    actual = _num(rep.get("actualCash"))
    diff = _num(rep.get("difference", actual - expected))
    status = str(rep.get("status") or ("matched" if abs(diff) < 0.01 else ("surplus" if diff > 0 else "shortage"))).lower()
    notes = str(rep.get("notes") or "").strip()

    if status == "matched" or abs(diff) < 0.01:
        badge_text, badge_bg, badge_color, accent = "✓ مطابق", "rgba(16,185,129,0.16)", "#34d399", "#10b981"
        diff_label, diff_color = "0.00 EGP", "#34d399"
        t_bg, t_border, t_col = "#09211b", "#115e46", "#34d399"
    elif status == "surplus" or diff > 0:
        badge_text, badge_bg, badge_color, accent = "▲ زيادة", "rgba(56,189,248,0.16)", "#38bdf8", "#0ea5e9"
        diff_label, diff_color = f"+{_money(diff)} EGP", "#38bdf8"
        t_bg, t_border, t_col = "#082032", "#0369a1", "#38bdf8"
    else:
        badge_text, badge_bg, badge_color, accent = "! عجز", "rgba(244,63,94,0.16)", "#fb7185", "#e11d48"
        diff_label, diff_color = f"{_money(diff)} EGP", "#fb7185"
        t_bg, t_border, t_col = "#240b14", "#881337", "#fb7185"

    rows: List[Tuple[str, str, Optional[str]]] = [
        ("المسؤول", _esc(performed_by) + (f" • {_esc(branch)}" if branch else ""), None),
        ("الافتتاحي", f"<span dir='ltr'>{_money(opening)} EGP</span>", None),
        ("مبيعات نقدية", f"<span dir='ltr'>{_money(cash_sales)} EGP</span>", "#34d399"),
    ]
    if card_sales > 0:
        rows.append(("تحويل / إنستاباي", f"<span dir='ltr'>{_money(card_sales)} EGP</span>", "#38bdf8"))
    if wallet_sales > 0:
        rows.append(("محافظ", f"<span dir='ltr'>{_money(wallet_sales)} EGP</span>", "#a78bfa"))
    rows.extend([
        ("المصروفات", f"<span dir='ltr'>-{_money(expenses)} EGP</span>", "#fbbf24"),
        ("المتوقع بالدرج", f"<span dir='ltr'>{_money(expected)} EGP</span>", None),
        ("الفرق", f"<span dir='ltr'>{diff_label}</span>", diff_color),
    ])
    if notes:
        rows.append(("ملاحظات", _esc(notes), "#cbd5e1"))

    content = _info_rows(rows) + _total_bar("النقد الفعلي بالدرج", _money(actual), t_bg, t_border, t_col)

    body_html = _wrap_email(
        doc_title=f"تقفيل #{rep_id}",
        dt_text=dt_ar,
        badge_text=badge_text,
        badge_bg=badge_bg,
        badge_color=badge_color,
        accent_bar=accent,
        content_html=content,
    )

    subject = f"{config.EMAIL_SUBJECT_PREFIX} تقفيل وردية ({badge_text}) • {_money(actual)} ج.م"
    plain = f"{BRAND_NAME} | تقفيل #{rep_id} | {dt_ar} | الفعلي: {_money(actual)} | المتوقع: {_money(expected)} | الفرق: {diff_label}\n"
    return {"subject": subject, "html": body_html, "plain": plain}


def send_closing_notification(rep: Dict[str, Any]) -> Dict[str, str]:
    return _dispatch_mime_email(build_closing_email(rep), str(rep.get("id") or "CLOSE"), "CLOSING")


# =====================================================================
# 3. مرتجع مالي
# =====================================================================
def build_return_email(ret: Dict[str, Any]) -> Dict[str, str]:
    orig_id = str(
        ret.get("originalInvoiceId")
        or ret.get("invoice_id")
        or ret.get("invoiceId")
        or ret.get("local_id")
        or "0"
    )
    customer = str(ret.get("customerName") or ret.get("customer_name") or "عميل نقدي")
    cashier = str(ret.get("performedBy") or ret.get("createdBy") or ret.get("created_by") or "الكاشير")
    reason = str(ret.get("reason") or "مرتجع")
    refund_parts = ret.get("refundParts") or ret.get("refund_parts") or []
    if isinstance(refund_parts, list) and len(refund_parts) > 0:
        methods_ar = [
            PAYMENT_METHODS.get(str(p.get("method") or "cash").lower(), str(p.get("method") or ""))
            for p in refund_parts
            if isinstance(p, dict) and _num(p.get("amount")) > 0
        ]
        pay_ar = " + ".join(dict.fromkeys(m for m in methods_ar if m)) or "نقداً"
    else:
        pay_key = str(ret.get("refundMethod") or ret.get("refund_method") or ret.get("paymentMethod") or ret.get("payment_method") or "cash").lower()
        pay_ar = PAYMENT_METHODS.get(pay_key, pay_key)
    dt_ar = _format_datetime(ret.get("date"), None, ret.get("timestamp"))
    items = ret.get("items") or []
    refund_total = _num(ret.get("totalRefund") or ret.get("refund_amount") or ret.get("refundAmount") or ret.get("total"))
    raw_type = str(ret.get("type") or ret.get("return_type") or "full").lower()
    ret_type = "مرتجع كامل" if raw_type == "full" else "مرتجع جزئي"

    info: List[Tuple[str, str, Optional[str]]] = [
        ("العميل", _esc(customer), None),
        ("المسؤول / الرد", f"{_esc(cashier)} • {_esc(pay_ar)}", None),
        ("السبب", _esc(reason), "#cbd5e1"),
    ]

    content = (
        _info_rows(info)
        + _items_table(items, accent="#fb7185")
        + _total_bar("إجمالي المسترد", f"-{_money(refund_total)}", "#240b14", "#881337", "#fb7185")
    )

    body_html = _wrap_email(
        doc_title=f"مرتجع فاتورة #{orig_id}",
        dt_text=dt_ar,
        badge_text=f"↺ {ret_type}",
        badge_bg="rgba(244,63,94,0.16)",
        badge_color="#fb7185",
        accent_bar="#e11d48",
        content_html=content,
    )

    subject = f"{config.EMAIL_SUBJECT_PREFIX} مرتجع #{orig_id} • -{_money(refund_total)} ج.م"
    plain = f"{BRAND_NAME} | {ret_type} للفاتورة #{orig_id} | {dt_ar} | المسترد: -{_money(refund_total)} ج.م\n"
    return {"subject": subject, "html": body_html, "plain": plain}


def send_return_notification(ret: Dict[str, Any]) -> Dict[str, str]:
    return _dispatch_mime_email(build_return_email(ret), str(ret.get("id") or "RET"), "RETURN")


# =====================================================================
# 4. مصروف مالي
# =====================================================================
def build_expense_email(exp: Dict[str, Any]) -> Dict[str, str]:
    exp_id = str(exp.get("id") or "EXP")
    title = str(exp.get("title") or exp.get("description") or "مصروف")
    cat_key = str(exp.get("category") or "other").lower()
    cat_ar = EXPENSE_CATEGORIES.get(cat_key, cat_key)
    pay_key = str(exp.get("method") or exp.get("paymentMethod") or "cash").lower()
    pay_ar = PAYMENT_METHODS.get(pay_key, pay_key)
    created_by = str(exp.get("createdBy") or exp.get("created_by") or "الكاشير")
    dt_ar = _format_datetime(exp.get("date"), exp.get("time"), exp.get("timestamp"))
    amount = _num(exp.get("amount"))
    notes = str(exp.get("notes") or "").strip()

    info: List[Tuple[str, str, Optional[str]]] = [
        ("البند", _esc(title), None),
        ("التصنيف", _esc(cat_ar), "#fbbf24"),
        ("المسؤول / الصرف", f"{_esc(created_by)} • {_esc(pay_ar)}", None),
    ]
    if notes:
        info.append(("ملاحظات", _esc(notes), "#cbd5e1"))

    content = _info_rows(info) + _total_bar("قيمة المصروف", _money(amount), "#251a07", "#92400e", "#fbbf24")

    body_html = _wrap_email(
        doc_title=f"مصروف #{exp_id}",
        dt_text=dt_ar,
        badge_text="مصروف",
        badge_bg="rgba(245,158,11,0.16)",
        badge_color="#fbbf24",
        accent_bar="#f59e0b",
        content_html=content,
    )

    subject = f"{config.EMAIL_SUBJECT_PREFIX} مصروف: {title} • {_money(amount)} ج.م"
    plain = f"{BRAND_NAME} | مصروف: {title} ({cat_ar}) | {dt_ar} | {_money(amount)} ج.م\n"
    return {"subject": subject, "html": body_html, "plain": plain}


def send_expense_notification(exp: Dict[str, Any]) -> Dict[str, str]:
    return _dispatch_mime_email(build_expense_email(exp), str(exp.get("id") or "EXP"), "EXPENSE")


# =====================================================================
# 5. نسخة احتياطية
# =====================================================================
def build_backup_email(summary: Dict[str, Any]) -> Dict[str, str]:
    dt_ar = _format_datetime(None, None, summary.get("timestamp"))
    filename = str(summary.get("filename") or "flare_one_backup.json")
    size_kb = _num(summary.get("sizeKb") or summary.get("size_kb"))
    inv_count = int(_num(summary.get("invoicesCount") or summary.get("invoices_count")))
    cust_count = int(_num(summary.get("customersCount") or summary.get("customers_count")))

    info: List[Tuple[str, str, Optional[str]]] = [
        ("الملف", f"<span dir='ltr'>{_esc(filename)}</span>", "#34d399"),
        ("الحجم", f"<span dir='ltr'>{size_kb:,.1f} KB</span>", None),
        ("البيانات", f"{inv_count} فاتورة • {cust_count} عميل", None),
    ]

    body_html = _wrap_email(
        doc_title="نسخة احتياطية",
        dt_text=dt_ar,
        badge_text="✓ مكتملة",
        badge_bg="rgba(16,185,129,0.16)",
        badge_color="#34d399",
        accent_bar="#10b981",
        content_html=_info_rows(info),
    )

    subject = f"{config.EMAIL_SUBJECT_PREFIX} نسخة احتياطية • {dt_ar}"
    plain = f"{BRAND_NAME} | نسخة احتياطية: {filename} ({size_kb:.1f} KB) | {dt_ar}\n"
    return {"subject": subject, "html": body_html, "plain": plain}


def send_backup_notification(backup_bytes: bytes, filename: str, summary: Dict[str, Any]) -> Dict[str, str]:
    summary_with_file = {**summary, "filename": filename, "sizeKb": round(len(backup_bytes) / 1024, 1)}
    mail = build_backup_email(summary_with_file)
    return _dispatch_mime_email(
        mail,
        f"BACKUP-{int(datetime.now().timestamp())}",
        "BACKUP",
        attachments=[(filename, backup_bytes, "application/json")],
    )
