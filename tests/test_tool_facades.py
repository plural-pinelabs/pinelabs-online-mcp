"""Exercise current interfaces through real MCP calls and simulated APIs."""

import json

import httpx
import pytest
from fastmcp import Client

from pkg.pinelabs.config import Settings
from pkg.pinelabs.server import new_pinelabs_mcp_server

pytestmark = pytest.mark.respx(assert_all_called=False)

TOKEN_URL = "https://merchant.test/api/auth/v1/token"


@pytest.fixture
def server(respx_mock):
    respx_mock.post(TOKEN_URL).mock(
        return_value=httpx.Response(200, json={"access_token": "test-only-token"})
    )
    return new_pinelabs_mcp_server(
        Settings(
            environment="prod",
            tool_access="developer",
            client_id="00000000-0000-4000-8000-000000000000",
            client_secret="test-only-contract-secret",
            base_url="https://merchant.test/api",
            token_url=TOKEN_URL,
        )
    )


@pytest.mark.parametrize(
    ("name", "arguments", "path"),
    [
        (
            "get_payment_link",
            {"payment_link_id": "link-1"},
            "/api/pay/v1/paymentlink/link-1",
        ),
        (
            "get_payment_link",
            {"merchant_payment_link_reference": "reference-1"},
            "/api/pay/v1/paymentlink/ref/reference-1",
        ),
        (
            "get_payment_link",
            {
                "merchant_id": "merchant-1",
                "start_date": "2026-01-01",
                "end_date": "2026-01-02",
            },
            "/api/mcp/v1/payment-link/details",
        ),
        ("get_order_details", {"order_id": "order-1"}, "/api/pay/v1/orders/order-1"),
        (
            "get_order_details",
            {"order_id": "order-1", "payments_only": True},
            "/api/pay/v1/orders/order-1",
        ),
        (
            "get_order_details",
            {"merchant_order_reference": "reference-1"},
            "/api/pay/v1/orders/reference/reference-1",
        ),
        (
            "get_order_details",
            {
                "merchant_id": "merchant-1",
                "start_date": "2026-01-01",
                "end_date": "2026-01-02",
                "record_type": "refunds",
            },
            "/api/mcp/v1/refund/order/details",
        ),
        ("get_plans", {"lookup_plan_id": "plan-1"}, "/ps/api/v1/public/plans/plan-1"),
        (
            "get_plans",
            {"merchant_plan_reference": "reference-1"},
            "/ps/api/v1/public/plans/reference/reference-1",
        ),
        ("get_plans", {"plan_id": "plan-filter"}, "/ps/api/v1/public/plans"),
        (
            "get_subscriptions",
            {"subscription_id": "subscription-1"},
            "/ps/api/v1/public/subscriptions/subscription-1",
        ),
        (
            "get_subscriptions",
            {"merchant_subscription_reference": "reference-1"},
            "/ps/api/v1/public/subscriptions/reference/reference-1",
        ),
        ("get_subscriptions", {"plan_id": "plan-1"}, "/ps/api/v1/public/subscriptions"),
        (
            "get_presentation",
            {"presentation_id": "presentation-1"},
            "/ps/api/v1/public/presentations/presentation-1",
        ),
        (
            "get_presentation",
            {"subscription_id": "subscription-1"},
            "/ps/api/v1/public/subscriptions/subscription-1/presentations",
        ),
        (
            "get_presentation",
            {"merchant_presentation_reference": "reference-1"},
            "/ps/api/v1/public/presentations/reference/reference-1",
        ),
        ("get_settlement", {"utr": "utr-1"}, "/api/settlements/v1/detail/utr-1"),
        (
            "get_settlement",
            {"start_date": "2026-01-01", "end_date": "2026-01-02"},
            "/api/settlements/v1/list",
        ),
    ],
)
async def test_consolidated_lookup_routes(server, respx_mock, name, arguments, path):
    api = respx_mock.get("https://merchant.test" + path).mock(
        return_value=httpx.Response(200, json={"status": "OK", "payments": []})
    )
    async with Client(server) as client:
        result = await client.call_tool(name, arguments)
        assert not result.is_error
    assert api.call_count == 1
    request = api.calls[0].request
    assert request.headers["Authorization"] == "Bearer test-only-token"
    if "merchant_id" in arguments:
        assert request.headers["merchant-id"] == "merchant-1"
    if name == "get_plans" and "plan_id" in arguments:
        assert request.url.params["plan_id"] == "plan-filter"


@pytest.mark.parametrize(
    ("name", "arguments"),
    [
        ("get_payment_link", {}),
        (
            "get_payment_link",
            {"payment_link_id": "link-1", "merchant_payment_link_reference": "ref"},
        ),
        ("get_payment_link", {"merchant_id": "merchant-1"}),
        ("get_order_details", {}),
        (
            "get_order_details",
            {"order_id": "order-1", "merchant_order_reference": "ref"},
        ),
        (
            "get_order_details",
            {
                "merchant_id": "merchant-1",
                "start_date": "2026-01-01",
                "end_date": "2026-01-02",
            },
        ),
        ("get_plans", {"lookup_plan_id": "plan-1", "plan_id": "list-filter"}),
        ("get_plans", {"lookup_plan_id": "plan-1", "merchant_plan_reference": "ref"}),
        (
            "get_subscriptions",
            {"subscription_id": "subscription-1", "status": "ACTIVE"},
        ),
        (
            "get_subscriptions",
            {
                "subscription_id": "subscription-1",
                "merchant_subscription_reference": "ref",
            },
        ),
        ("get_presentation", {}),
        ("get_presentation", {"presentation_id": "presentation-1", "page": 1}),
        (
            "get_presentation",
            {"presentation_id": "presentation-1", "subscription_id": "subscription-1"},
        ),
        ("get_settlement", {}),
        ("get_settlement", {"utr": "utr-1", "start_date": "2026-01-01"}),
        ("get_settlement", {"start_date": "2026-01-01"}),
    ],
)
async def test_ambiguous_or_partial_routes_make_no_api_call(
    server, respx_mock, name, arguments
):
    async with Client(server) as client:
        result = await client.call_tool(name, arguments)
        assert json.loads(result.content[0].text)["code"] == "CLARIFICATION_REQUIRED"
    assert not respx_mock.calls


@pytest.mark.parametrize("name", ["get_bin_details", "get_card_details"])
@pytest.mark.parametrize("prefix", ["123456789", "1234567890"])
async def test_bin_prefix_and_compatibility_alias(server, respx_mock, name, prefix):
    api = respx_mock.post("https://merchant.test/api/pay/v1/getCardDetails").mock(
        return_value=httpx.Response(
            200,
            json={
                "card_network": "TEST",
                "card_number": "test-sensitive-value",
                "cvv": "test-sensitive-value",
            },
        )
    )
    async with Client(server) as client:
        result = await client.call_tool(name, {"card_bin": prefix})
    assert json.loads(api.calls[0].request.content) == {
        "card_details": [{"card_number": prefix}]
    }
    assert "test-sensitive-value" not in result.content[0].text


@pytest.mark.parametrize("prefix", ["12345678", "1234567890123456", "abcdefghi"])
async def test_bin_rejects_invalid_or_full_card_values(server, respx_mock, prefix):
    async with Client(server) as client:
        for name in ("get_bin_details", "get_card_details"):
            result = await client.call_tool(
                name, {"card_bin": prefix}, raise_on_error=False
            )
            assert result.is_error
    assert not respx_mock.calls


async def test_safe_subscription_creation(server, respx_mock):
    api = respx_mock.post("https://merchant.test/ps/api/v1/public/subscriptions").mock(
        return_value=httpx.Response(200, json={"status": "CREATED"})
    )
    async with Client(server) as client:
        await client.call_tool(
            "create_subscription",
            {
                "merchant_subscription_reference": "ref-1",
                "plan_id": "plan-1",
                "start_date": "2027-01-01T00:00:00Z",
                "end_date": "2027-02-01T00:00:00Z",
                "customer_id": "customer-1",
            },
        )
    payload = json.loads(api.calls[0].request.content)
    assert payload["integration_mode"] == "REDIRECT"
    assert payload["payment_mode"] == "UPI"
    assert payload["allowed_payment_methods"] == ["UPI"]
    assert "bank_account" not in payload


async def test_logout_uses_dashboard_session_not_merchant_api_token(server, respx_mock):
    api = respx_mock.post(
        "https://api.pluralonline.com/api/v1/dashboard/auth/merchant/user/logout"
    ).mock(return_value=httpx.Response(200))
    async with Client(server) as client:
        result = await client.call_tool(
            "logout",
            {"token": "test-dashboard-session", "cookies": '{"session":"test-cookie"}'},
        )
    assert json.loads(result.content[0].text)["summary"]["status"] == "success"
    assert (
        api.calls[0].request.headers["Authorization"] == "Bearer test-dashboard-session"
    )
    assert "session=test-cookie" in api.calls[0].request.headers["Cookie"]
    assert (
        api.calls[0].request.headers["Origin"] == "https://dashboardv2.pluralonline.com"
    )
    assert len(respx_mock.calls) == 1


async def test_logout_rejects_non_object_cookies_without_request(server, respx_mock):
    async with Client(server) as client:
        result = await client.call_tool(
            "logout", {"token": "test-dashboard-session", "cookies": "[]"}
        )
    assert json.loads(result.content[0].text)["code"] == "INVALID_COOKIES"
    assert not respx_mock.calls


async def test_payout_update_uses_product_root(server, respx_mock):
    api = respx_mock.put(
        "https://merchant.test/payouts/v3/payments/banks/payout-1"
    ).mock(return_value=httpx.Response(200, json={"status": "SCHEDULED"}))
    async with Client(server) as client:
        await client.call_tool(
            "update_payout",
            {"payment_reference_id": "payout-1", "schedule_at": "2027-01-01T10:00:00Z"},
        )
    assert api.call_count == 1
    assert api.calls[0].request.headers.get("Idempotency-Key")


async def test_capture_uses_current_signature_and_existing_client_idempotency(
    server, respx_mock
):
    api = respx_mock.put(
        "https://merchant.test/api/pay/v1/orders/order-1/capture"
    ).mock(return_value=httpx.Response(200, json={"status": "CAPTURED"}))
    async with Client(server) as client:
        await client.call_tool(
            "capture_order",
            {
                "order_id": "order-1",
                "merchant_capture_reference": "capture-1",
                "capture_amount_value": 100,
            },
        )
    assert api.call_count == 1
    assert (
        json.loads(api.calls[0].request.content)["merchant_capture_reference"]
        == "capture-1"
    )
    assert api.calls[0].request.headers.get("Idempotency-Key")
