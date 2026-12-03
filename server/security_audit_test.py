"""Security regression tests for Flare One (ProCashier)."""
from pathlib import Path
import re
import sys
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))


def test_no_leaked_secrets_in_agents_md():
    agents_md = (ROOT / "AGENTS.md").read_text(encoding="utf-8")
    forbidden_patterns = [
        r"ghp_[A-Za-z0-9]{20,}",
        r"github_pat_[A-Za-z0-9_]{20,}",
        r"rz_cloud_pos_session_hmac_key",
        r"rz_cloud_pos_secure_2026",
        r"22122005Me#",
        r"2212205Me#",
        r"`22122005`",
    ]
    for pat in forbidden_patterns:
        assert not re.search(pat, agents_md), f"Leaked secret pattern found in AGENTS.md: {pat}"


def test_cashier_sync_and_api_key_fail_closed():
    # 1. Verify website/server.ts protects /api/public/reservations/cashier-sync
    server_ts = (ROOT / "website" / "server.ts").read_text(encoding="utf-8")
    idx = server_ts.find("'/api/public/reservations/cashier-sync'")
    assert idx != -1, "cashier-sync route missing"
    snippet = server_ts[idx:idx + 1200]
    assert "optionalAuthenticatedUser" in snippet, "cashier-sync must parse auth user"
    assert "x-sync-secret" in snippet and "timingSafeEqual" in snippet, "cashier-sync must check timing-safe X-Sync-Secret"
    assert "401" in snippet, "cashier-sync must reject unauthorized requests with 401"

    # 2. Verify server/main.py require_api_key fails closed for remote clients when API_KEY is empty
    import main as server_main
    from fastapi import HTTPException

    orig_key = server_main.API_KEY
    try:
        server_main.API_KEY = ""
        remote_req = SimpleNamespace(client=SimpleNamespace(host="192.168.1.50"), headers={})
        try:
            server_main.require_api_key(remote_req, x_api_key=None)
            raise AssertionError("Expected 503 when remote client connects with empty API_KEY")
        except HTTPException as exc:
            assert exc.status_code == 503, f"Expected 503, got {exc.status_code}"

        # Localhost remains allowed for local Electron POS
        local_req = SimpleNamespace(client=SimpleNamespace(host="127.0.0.1"), headers={})
        server_main.require_api_key(local_req, x_api_key=None)

        # Spoofed host ending with 127.0.0.1 must NOT bypass auth
        spoof_req = SimpleNamespace(client=SimpleNamespace(host="10.0.127.0.0.1"), headers={})
        try:
            server_main.require_api_key(spoof_req, x_api_key=None)
            raise AssertionError("Spoofed host ending in 127.0.0.1 must be rejected")
        except HTTPException as exc:
            assert exc.status_code == 503
    finally:
        server_main.API_KEY = orig_key


def test_supabase_rls_blocks_anon_writes_and_sensitive_reads():
    rls_sql = (ROOT / "supabase" / "supabase_schema_rls.sql").read_text(encoding="utf-8")
    # Never grant FOR ALL TO anon on any table
    assert not re.search(r"FOR\s+ALL\s+TO\s+anon\b", rls_sql, re.IGNORECASE), "RLS must never grant FOR ALL to anon"
    # Never allow empty spoofable header fallback in policies
    assert "public.req_account_user() = ''" not in rls_sql, "RLS must not bypass isolation when header is empty"
    # Sensitive tables must only grant policies to authenticated (never anon)
    for sensitive in ("invoices", "system_users", "customers", "inventory_items", "expenses", "closing_reports"):
        m = re.search(rf"ON\s+public\.{sensitive}\s+FOR\s+[^\n]*\bTO\s+anon\b", rls_sql, re.IGNORECASE)
        assert m is None, f"Table {sensitive} must not grant RLS policy to anon"


def test_thermal_printer_escapes_html():
    tp = (ROOT / "lib" / "thermalPrinter.ts").read_text(encoding="utf-8")
    assert "import { escapeHtml } from './escapeHtml'" in tp, "thermalPrinter must import escapeHtml"
    for expected in (
        "escapeHtml(staff.name)",
        "escapeHtml(customer.name)",
        "escapeHtml(r.desc)",
        "escapeHtml(c.name)",
        "escapeHtml(order.notes)",
    ):
        assert expected in tp, f"Missing XSS escaping in thermalPrinter.ts: {expected}"


def test_reservation_idor_mitigation():
    server_ts = (ROOT / "website" / "server.ts").read_text(encoding="utf-8")
    # Unauthenticated lookup must require BOTH validId AND phoneCheck.valid
    assert "if (!validId || !phoneCheck.valid)" in server_ts, "Public lookup must require both ID and phone"
    # Cancel route must have rate limiting and check booking_code for unauthenticated requests
    cancel_idx = server_ts.find("'/api/customer/reservations/:id/cancel'")
    assert cancel_idx != -1
    cancel_snip = server_ts[cancel_idx:cancel_idx + 1500]
    assert "authRateLimit" in cancel_snip, "Cancel route must be rate-limited"
    assert "booking_code" in cancel_snip, "Unauthenticated cancel must verify booking_code"


def test_invoice_price_and_quantity_validation():
    import main as server_main
    from pydantic import ValidationError

    # Valid invoice passes
    valid = server_main.InvoiceIn(
        items=[{"name": "Haircut", "price": 250, "quantity": 2}],
        subtotal=500,
        discount=0,
        tax=0,
        total=500,
        status="paid",
    )
    assert valid.total == 500

    # Negative / zero / fractional / huge quantities must fail
    for bad_qty in (-1, 0, 0.5, 999999):
        try:
            server_main.InvoiceIn(items=[{"name": "Haircut", "price": 100, "quantity": bad_qty}], total=100)
            raise AssertionError(f"Expected ValidationError for quantity={bad_qty}")
        except ValidationError:
            pass

    # Price tampering (500 EGP item reduced to 1 EGP total) must fail
    try:
        server_main.InvoiceIn(
            items=[{"name": "VIP Package", "price": 500, "quantity": 1}],
            subtotal=500,
            discount=0,
            tax=0,
            total=1,
        )
        raise AssertionError("Expected ValidationError for tampered total 500 -> 1")
    except ValidationError:
        pass


def test_no_hardcoded_passcodes_in_frontend():
    for rel in ("context/AppContext.tsx", "components/PatcherModal.tsx"):
        content = (ROOT / rel).read_text(encoding="utf-8")
        for secret in ("22122005Me#", "2212205Me#", "'22122005'", '"22122005"'):
            assert secret not in content, f"Hardcoded passcode {secret} found in {rel}"


def test_setup_disabled_in_prod_and_xff_spoof_blocked():
    # 1. /api/auth/setup must be gated off in production
    server_ts = (ROOT / "website" / "server.ts").read_text(encoding="utf-8")
    setup_idx = server_ts.find("'/api/auth/setup'")
    assert setup_idx != -1
    setup_snip = server_ts[setup_idx:setup_idx + 400]
    assert "IS_PROD" in setup_snip and "403" in setup_snip, "/api/auth/setup must return 403 in production"

    # 2. client_ip must ignore X-Forwarded-For from untrusted remote peers
    import main as server_main

    spoofed_req = SimpleNamespace(
        client=SimpleNamespace(host="203.0.113.9"),
        headers={"x-forwarded-for": "1.2.3.4"},
    )
    assert server_main.client_ip(spoofed_req) == "203.0.113.9", "Untrusted X-Forwarded-For must be ignored"

    proxied_req = SimpleNamespace(
        client=SimpleNamespace(host="127.0.0.1"),
        headers={"x-forwarded-for": "198.51.100.7, 127.0.0.1"},
    )
    assert server_main.client_ip(proxied_req) == "198.51.100.7", "Trusted local proxy X-Forwarded-For should be honored"


if __name__ == "__main__":
    test_no_leaked_secrets_in_agents_md()
    test_cashier_sync_and_api_key_fail_closed()
    test_supabase_rls_blocks_anon_writes_and_sensitive_reads()
    test_thermal_printer_escapes_html()
    test_reservation_idor_mitigation()
    test_invoice_price_and_quantity_validation()
    test_no_hardcoded_passcodes_in_frontend()
    test_setup_disabled_in_prod_and_xff_spoof_blocked()
    print("PASS: security_audit_test.py (8/8 passed)")
