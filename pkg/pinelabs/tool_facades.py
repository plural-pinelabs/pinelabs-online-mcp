"""Current consolidated read tools and safe compatibility entry points.

The implementation handlers remain reusable; this layer supplies the current
public signatures and deterministic lookup selection used by the hosted MCP.
"""

import json
from typing import Annotated, Optional

import httpx
from pydantic import Field

from pkg.pinelabs.client import PineLabsAPIError
from pkg.pinelabs import routes
from pkg.pinelabs.utils.errors import (
    api_error_response,
    error_response,
    unexpected_error_response,
)

CardBin = Annotated[str, Field(min_length=9, max_length=10, pattern=r"^\d{9,10}$")]


def is_provided(value):
    return value is not None and (not isinstance(value, str) or bool(value.strip()))


def count_provided(*values):
    return sum(is_provided(value) for value in values)


def clarification_required_response(
    message, *, missing_fields=None, allowed_routes=None
):
    details = {}
    if missing_fields:
        details["missing_fields"] = missing_fields
    if allowed_routes:
        details["allowed_routes"] = allowed_routes
    return error_response(
        error=message, code="CLARIFICATION_REQUIRED", status_code=422, details=details
    )


_PAYMENT_LINK_ALLOWED_ROUTES = ["by_id", "by_merchant_reference", "date_range_report"]
_ORDER_DETAILS_ALLOWED_ROUTES = [
    "order_id",
    "order_id+payments_only",
    "merchant_order_reference",
    "date_range_report(record_type=orders)",
    "date_range_report(record_type=refunds)",
]
_VALID_ORDER_RECORD_TYPES = frozenset({"orders", "refunds"})
_PLANS_ALLOWED_ROUTES = ["list", "by_id(lookup_plan_id)", "by_merchant_reference"]
_SUBSCRIPTIONS_ALLOWED_ROUTES = [
    "list",
    "by_id(subscription_id)",
    "by_merchant_reference",
]
_PRESENTATION_ALLOWED_ROUTES = ["by_id", "by_subscription_id", "by_merchant_reference"]
_SETTLEMENT_ALLOWED_ROUTES = ["date_range_list", "by_utr"]


def register_current_tools(registry, client, settings):
    legacy = {name: item["fn"] for name, item in registry.definitions.items()}
    _get_plan_by_id = legacy["get_plan_by_id"]
    _get_plan_by_merchant_reference = legacy["get_plan_by_merchant_reference"]
    _list_plans = legacy["get_plans"]
    _get_subscription_by_id = legacy["get_subscription_by_id"]
    _get_subscription_by_merchant_reference = legacy[
        "get_subscription_by_merchant_reference"
    ]
    _list_subscriptions = legacy["get_subscriptions"]
    _get_presentation_by_id = legacy["get_presentation"]
    _get_presentations_by_subscription_id = legacy[
        "get_presentations_by_subscription_id"
    ]
    _get_presentation_by_merchant_reference = legacy[
        "get_presentation_by_merchant_reference"
    ]
    _get_all_settlements = legacy["get_all_settlements"]
    _get_settlement_by_utr = legacy["get_settlement_by_utr"]

    async def _fetch_payment_link_by_id(_client, identifier):
        return await legacy["get_payment_link_by_id"](identifier)

    async def _fetch_payment_link_by_merchant_reference(_client, reference):
        return await legacy["get_payment_link_by_merchant_reference"](reference)

    async def _fetch_order(_client, identifier, *, payments_only=False):
        name = "fetch_order_payments" if payments_only else "get_order_by_order_id"
        return await legacy[name](identifier)

    async def _fetch_order_by_merchant_reference(_client, reference):
        return await legacy["get_order_by_merchant_order_reference"](reference)

    async def fetch_date_range_report(
        _client,
        path,
        *,
        merchant_id,
        start_date,
        end_date,
        page=None,
        per_page=None,
        **_context,
    ):
        name = {
            routes.MCP_PAYMENT_LINK_DETAILS: "get_payment_link_details",
            routes.MCP_ORDER_DETAILS: "get_order_details",
            routes.MCP_REFUND_ORDER_DETAILS: "get_refund_order_details",
        }[path]
        return await legacy[name](merchant_id, start_date, end_date, page, per_page)

    registry.group = "card_details"

    async def bin_lookup(card_bin):
        try:
            response = await client.post(
                routes.CARD_DETAILS_GET, {"card_details": [{"card_number": card_bin}]}
            )

            def clean(value):
                if isinstance(value, dict):
                    return {
                        key: clean(item)
                        for key, item in value.items()
                        if key.lower()
                        not in {"card_number", "card_cvv", "cvv", "pan", "otp"}
                    }
                if isinstance(value, list):
                    return [clean(item) for item in value]
                return value

            return json.dumps(clean(response), indent=2)
        except PineLabsAPIError as exc:
            return api_error_response(exc.message, exc.code, exc.status_code)
        except Exception as exc:
            return unexpected_error_response(exc, "get card BIN details")

    @registry.tool(
        name="get_bin_details", description="Look up a 9–10 digit card BIN/IIN prefix."
    )
    async def get_bin_details(card_bin: CardBin) -> str:
        return await bin_lookup(card_bin)

    @registry.tool(
        name="get_card_details",
        description="Compatibility alias for get_bin_details; accepts a BIN prefix only.",
    )
    async def get_card_details(card_bin: CardBin) -> str:
        return await bin_lookup(card_bin)

    registry.group = "api_docs"

    @registry.tool(
        name="list_plural_apis", description="List supported Pine Labs APIs."
    )
    async def list_plural_apis(search: Optional[str] = None) -> str:
        return await legacy["list_pinelabs_apis"](search)

    registry.group = "auth"

    @registry.tool(
        name="logout",
        description="End a dashboard session supplied through secure client context.",
    )
    async def logout(token: str, cookies: str = "{}") -> str:
        try:
            cookie_dict = json.loads(cookies)
            if not isinstance(cookie_dict, dict) or not all(
                isinstance(key, str) and isinstance(value, str)
                for key, value in cookie_dict.items()
            ):
                raise ValueError("Invalid cookies")
        except (ValueError, TypeError):
            return error_response(
                error="Cookies must be a JSON object of string values.",
                code="INVALID_COOKIES",
                status_code=400,
            )
        try:
            async with httpx.AsyncClient(
                timeout=settings.http_timeout, verify=True, cookies=cookie_dict
            ) as http:
                response = await http.post(
                    settings.dashboard_api_base_url + routes.DASHBOARD_LOGOUT,
                    headers={
                        "Authorization": f"Bearer {token}",
                        "Content-Type": "application/json",
                        "Origin": settings.dashboard_origin,
                        "Referer": settings.dashboard_origin + "/",
                        "Accept": "application/json, text/plain, */*",
                        "Accept-Language": "en-US,en;q=0.9",
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                    },
                )
            if response.status_code == 200:
                return json.dumps(
                    {
                        "summary": {
                            "status": "success",
                            "message": "Session invalidated.",
                        }
                    }
                )
            return error_response(
                error="Logout was rejected by the auth service.",
                code="LOGOUT_FAILED",
                status_code=403,
            )
        except Exception:
            return error_response(
                error="Logout request failed.", code="INTERNAL_ERROR", status_code=500
            )

    registry.group = "payment_links"

    @registry.tool(name="get_payment_link", description="Current public MCP tool.")
    async def get_payment_link(
        payment_link_id: Optional[str] = None,
        merchant_payment_link_reference: Optional[str] = None,
        merchant_id: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        page: Optional[int] = None,
        per_page: Optional[int] = None,
    ) -> str:
        is_report = any((is_provided(v) for v in (merchant_id, start_date, end_date)))
        route_count = count_provided(
            payment_link_id, merchant_payment_link_reference
        ) + (1 if is_report else 0)
        if route_count == 0:
            return clarification_required_response(
                "Specify payment_link_id, merchant_payment_link_reference, or a merchant_id + start_date + end_date date range to list payment links.",
                missing_fields=[
                    "payment_link_id or merchant_payment_link_reference or (merchant_id and start_date and end_date)"
                ],
                allowed_routes=_PAYMENT_LINK_ALLOWED_ROUTES,
            )
        if route_count > 1:
            return clarification_required_response(
                "Provide exactly one lookup mode: payment_link_id, merchant_payment_link_reference, or a date-range report (merchant_id + start_date + end_date) — not more than one.",
                allowed_routes=_PAYMENT_LINK_ALLOWED_ROUTES,
            )
        if is_provided(payment_link_id):
            return await _fetch_payment_link_by_id(client, payment_link_id)
        if is_provided(merchant_payment_link_reference):
            return await _fetch_payment_link_by_merchant_reference(
                client, merchant_payment_link_reference
            )
        if not (
            is_provided(merchant_id)
            and is_provided(start_date)
            and is_provided(end_date)
        ):
            return clarification_required_response(
                "A date-range report requires merchant_id, start_date, and end_date together.",
                missing_fields=[
                    f
                    for (f, v) in (
                        ("merchant_id", merchant_id),
                        ("start_date", start_date),
                        ("end_date", end_date),
                    )
                    if not is_provided(v)
                ],
                allowed_routes=_PAYMENT_LINK_ALLOWED_ROUTES,
            )
        return await fetch_date_range_report(
            client,
            routes.MCP_PAYMENT_LINK_DETAILS,
            merchant_id=merchant_id,
            start_date=start_date,
            end_date=end_date,
            page=page,
            per_page=per_page,
            log_label="payment link details",
            error_context="fetching payment link details",
        )

    registry.group = "orders"

    @registry.tool(name="get_order_details", description="Current public MCP tool.")
    async def get_order_details(
        order_id: Optional[str] = None,
        payments_only: Optional[bool] = None,
        merchant_order_reference: Optional[str] = None,
        merchant_id: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        record_type: Optional[str] = None,
        page: Optional[int] = None,
        per_page: Optional[int] = None,
    ) -> str:
        is_report = any(
            (is_provided(v) for v in (merchant_id, start_date, end_date, record_type))
        )
        route_count = count_provided(order_id, merchant_order_reference) + (
            1 if is_report else 0
        )
        if payments_only and (not is_provided(order_id)):
            return clarification_required_response(
                "payments_only can only be used together with order_id.",
                missing_fields=["order_id"],
                allowed_routes=_ORDER_DETAILS_ALLOWED_ROUTES,
            )
        if route_count == 0:
            return clarification_required_response(
                "Specify order_id, merchant_order_reference, or a merchant_id + start_date + end_date + record_type date range to look up orders or refunds.",
                missing_fields=[
                    "order_id or merchant_order_reference or (merchant_id and start_date and end_date and record_type)"
                ],
                allowed_routes=_ORDER_DETAILS_ALLOWED_ROUTES,
            )
        if route_count > 1:
            return clarification_required_response(
                "Provide exactly one lookup mode: order_id, merchant_order_reference, or a date-range report (merchant_id + start_date + end_date + record_type) — not more than one.",
                allowed_routes=_ORDER_DETAILS_ALLOWED_ROUTES,
            )
        if is_provided(order_id):
            return await _fetch_order(
                client, order_id, payments_only=bool(payments_only)
            )
        if is_provided(merchant_order_reference):
            return await _fetch_order_by_merchant_reference(
                client, merchant_order_reference
            )
        if not (
            is_provided(merchant_id)
            and is_provided(start_date)
            and is_provided(end_date)
            and is_provided(record_type)
        ):
            return clarification_required_response(
                'A date-range report requires merchant_id, start_date, end_date, and record_type ("orders" or "refunds") together.',
                missing_fields=[
                    f
                    for (f, v) in (
                        ("merchant_id", merchant_id),
                        ("start_date", start_date),
                        ("end_date", end_date),
                        ("record_type", record_type),
                    )
                    if not is_provided(v)
                ],
                allowed_routes=_ORDER_DETAILS_ALLOWED_ROUTES,
            )
        if record_type not in _VALID_ORDER_RECORD_TYPES:
            return clarification_required_response(
                f"record_type must be one of {sorted(_VALID_ORDER_RECORD_TYPES)}, got {record_type!r}.",
                allowed_routes=_ORDER_DETAILS_ALLOWED_ROUTES,
            )
        report_path = (
            routes.MCP_ORDER_DETAILS
            if record_type == "orders"
            else routes.MCP_REFUND_ORDER_DETAILS
        )
        return await fetch_date_range_report(
            client,
            report_path,
            merchant_id=merchant_id,
            start_date=start_date,
            end_date=end_date,
            page=page,
            per_page=per_page,
            log_label=f"{record_type} report",
            error_context=f"fetching {record_type} report",
        )

    registry.group = "subscriptions"

    @registry.tool(name="get_plans", description="Current public MCP tool.")
    async def get_plans(
        plan_id: Optional[str] = None,
        lookup_plan_id: Optional[str] = None,
        merchant_plan_reference: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        amount_range: Optional[str] = None,
        frequency: Optional[str] = None,
        size: Optional[int] = None,
        page: Optional[int] = None,
        sort: Optional[str] = None,
    ) -> str:
        lookup_count = count_provided(lookup_plan_id, merchant_plan_reference)
        if lookup_count > 1:
            return clarification_required_response(
                "Provide exactly one of lookup_plan_id or merchant_plan_reference — not both.",
                allowed_routes=_PLANS_ALLOWED_ROUTES,
            )
        has_list_filters = any(
            (
                is_provided(v)
                for v in (
                    plan_id,
                    start_date,
                    end_date,
                    amount_range,
                    frequency,
                    size,
                    page,
                    sort,
                )
            )
        )
        if lookup_count == 1 and has_list_filters:
            return clarification_required_response(
                "lookup_plan_id/merchant_plan_reference cannot be combined with list filters (plan_id, start_date, end_date, amount_range, frequency, size, page, sort). Choose either an exact lookup or a filtered list.",
                allowed_routes=_PLANS_ALLOWED_ROUTES,
            )
        if is_provided(lookup_plan_id):
            return await _get_plan_by_id(lookup_plan_id)
        if is_provided(merchant_plan_reference):
            return await _get_plan_by_merchant_reference(merchant_plan_reference)
        return await _list_plans(
            plan_id=plan_id,
            start_date=start_date,
            end_date=end_date,
            amount_range=amount_range,
            frequency=frequency,
            size=size,
            page=page,
            sort=sort,
        )

    registry.group = "subscriptions"

    @registry.tool(name="get_subscriptions", description="Current public MCP tool.")
    async def get_subscriptions(
        subscription_id: Optional[str] = None,
        merchant_subscription_reference: Optional[str] = None,
        plan_id: Optional[str] = None,
        status: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        amount_range: Optional[str] = None,
        frequency: Optional[str] = None,
        size: Optional[int] = None,
        page: Optional[int] = None,
        sort: Optional[str] = None,
    ) -> str:
        lookup_count = count_provided(subscription_id, merchant_subscription_reference)
        if lookup_count > 1:
            return clarification_required_response(
                "Provide exactly one of subscription_id or merchant_subscription_reference — not both.",
                allowed_routes=_SUBSCRIPTIONS_ALLOWED_ROUTES,
            )
        has_list_filters = any(
            (
                is_provided(v)
                for v in (
                    plan_id,
                    status,
                    start_date,
                    end_date,
                    amount_range,
                    frequency,
                    size,
                    page,
                    sort,
                )
            )
        )
        if lookup_count == 1 and has_list_filters:
            return clarification_required_response(
                "subscription_id/merchant_subscription_reference cannot be combined with list filters (plan_id, status, start_date, end_date, amount_range, frequency, size, page, sort). Choose either an exact lookup or a filtered list.",
                allowed_routes=_SUBSCRIPTIONS_ALLOWED_ROUTES,
            )
        if is_provided(subscription_id):
            return await _get_subscription_by_id(subscription_id)
        if is_provided(merchant_subscription_reference):
            return await _get_subscription_by_merchant_reference(
                merchant_subscription_reference
            )
        return await _list_subscriptions(
            plan_id=plan_id,
            status=status,
            start_date=start_date,
            end_date=end_date,
            amount_range=amount_range,
            frequency=frequency,
            size=size,
            page=page,
            sort=sort,
        )

    registry.group = "subscriptions"

    @registry.tool(name="get_presentation", description="Current public MCP tool.")
    async def get_presentation(
        presentation_id: Optional[str] = None,
        subscription_id: Optional[str] = None,
        merchant_presentation_reference: Optional[str] = None,
        size: Optional[int] = None,
        page: Optional[int] = None,
        sort: Optional[str] = None,
    ) -> str:
        route_count = count_provided(
            presentation_id, subscription_id, merchant_presentation_reference
        )
        if route_count == 0:
            return clarification_required_response(
                "Specify presentation_id, subscription_id, or merchant_presentation_reference.",
                missing_fields=[
                    "presentation_id or subscription_id or merchant_presentation_reference"
                ],
                allowed_routes=_PRESENTATION_ALLOWED_ROUTES,
            )
        if route_count > 1:
            return clarification_required_response(
                "Provide exactly one of presentation_id, subscription_id, or merchant_presentation_reference — not more than one.",
                allowed_routes=_PRESENTATION_ALLOWED_ROUTES,
            )
        has_pagination = any((is_provided(v) for v in (size, page, sort)))
        if has_pagination and (not is_provided(subscription_id)):
            return clarification_required_response(
                "size/page/sort are only valid together with subscription_id.",
                missing_fields=["subscription_id"],
                allowed_routes=_PRESENTATION_ALLOWED_ROUTES,
            )
        if is_provided(presentation_id):
            return await _get_presentation_by_id(presentation_id)
        if is_provided(subscription_id):
            return await _get_presentations_by_subscription_id(
                subscription_id, size, page, sort
            )
        return await _get_presentation_by_merchant_reference(
            merchant_presentation_reference
        )

    registry.group = "settlements"

    @registry.tool(name="get_settlement", description="Current public MCP tool.")
    async def get_settlement(
        utr: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        page: Optional[str] = None,
        per_page: Optional[str] = None,
    ) -> str:
        has_utr = is_provided(utr)
        has_date_range = is_provided(start_date) or is_provided(end_date)
        if has_utr and has_date_range:
            return clarification_required_response(
                "Provide either utr or a start_date + end_date date range — not both.",
                allowed_routes=_SETTLEMENT_ALLOWED_ROUTES,
            )
        if not has_utr and (not has_date_range):
            return clarification_required_response(
                "Specify utr for a single settlement, or start_date + end_date to list settlements in a date range.",
                missing_fields=["utr or (start_date and end_date)"],
                allowed_routes=_SETTLEMENT_ALLOWED_ROUTES,
            )
        if has_utr:
            return await _get_settlement_by_utr(utr, page, per_page)
        if not (is_provided(start_date) and is_provided(end_date)):
            return clarification_required_response(
                "A date-range settlement list requires both start_date and end_date.",
                missing_fields=[
                    f
                    for (f, v) in (("start_date", start_date), ("end_date", end_date))
                    if not is_provided(v)
                ],
                allowed_routes=_SETTLEMENT_ALLOWED_ROUTES,
            )
        return await _get_all_settlements(start_date, end_date, page, per_page)

    registry.group = "orders"

    @registry.tool(name="capture_order", description="Current public MCP tool.")
    async def capture_order(
        order_id: str,
        merchant_capture_reference: str,
        capture_amount_value: Optional[int] = None,
        capture_amount_currency: Optional[str] = "INR",
    ) -> str:
        return await legacy["capture_order"](
            order_id=order_id,
            merchant_capture_reference=merchant_capture_reference,
            capture_amount_value=capture_amount_value,
            capture_amount_currency=capture_amount_currency,
        )

    registry.group = "payouts"

    @registry.tool(name="update_payout", description="Current public MCP tool.")
    async def update_payout(payment_reference_id: str, schedule_at: str) -> str:
        return await legacy["update_payout"](
            payment_reference_id=payment_reference_id, schedule_at=schedule_at
        )

    registry.group = "subscriptions"

    @registry.tool(name="create_subscription", description="Current public MCP tool.")
    async def create_subscription(
        merchant_subscription_reference: str,
        plan_id: str,
        start_date: str,
        end_date: str,
        customer_id: str,
        redirect_url: Optional[str] = None,
        failure_callback_url: Optional[str] = None,
        callback_url: Optional[str] = None,
        enable_notification: Optional[bool] = None,
        merchant_metadata: Optional[dict[str, str]] = None,
    ) -> str:
        return await legacy["create_subscription"](
            merchant_subscription_reference=merchant_subscription_reference,
            plan_id=plan_id,
            start_date=start_date,
            end_date=end_date,
            customer_id=customer_id,
            redirect_url=redirect_url,
            failure_callback_url=failure_callback_url,
            callback_url=callback_url,
            enable_notification=enable_notification,
            merchant_metadata=merchant_metadata,
            integration_mode="REDIRECT",
            payment_mode="UPI",
            allowed_payment_methods=["UPI"],
        )
