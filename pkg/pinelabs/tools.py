"""
Central tool registration.

Creates toolset groups and registers all tool modules.
Respects read_only mode and enabled_toolsets filtering.
"""

from __future__ import annotations

from fastmcp import FastMCP
from fastmcp.tools.function_tool import FunctionTool

from pkg.pinelabs.client import PineLabsClient

from pkg.pinelabs.payment_links import register_payment_link_tools
from pkg.pinelabs.orders import register_order_tools
from pkg.pinelabs.checkout_orders import (
    register_checkout_order_tools,
)
from pkg.pinelabs.subscriptions import register_subscription_tools
from pkg.pinelabs.upi_intent_qr import (
    register_upi_intent_qr_tools,
)
from pkg.pinelabs.refunds import register_refund_tools
from pkg.pinelabs.card_details import register_card_details_tools
from pkg.pinelabs.card_payments import register_card_payment_tools
from pkg.pinelabs.otp import register_otp_tools
from pkg.pinelabs.settlements import register_settlement_tools
from pkg.pinelabs.payouts import register_payout_tools
from pkg.pinelabs.code_generation import (
    register_code_generation_tools,
)
from pkg.pinelabs.mcp_api import register_mcp_api_tools
from pkg.pinelabs.api_docs import register_api_docs_tools
from pkg.pinelabs.success_rate import register_success_rate_tools

# Toolset definitions: maps toolset name → (registrar, access_type)
# access_type is "read", "write", or "readwrite".
# Read-only mode skips write-only groups, then filters individual tools below.
_TOOLSETS: dict[str, dict] = {
    "payment_links": {
        "registrar": lambda mcp, client: register_payment_link_tools(mcp, client),
        "access": "readwrite",
    },
    "orders": {
        "registrar": lambda mcp, client: register_order_tools(mcp, client),
        "access": "readwrite",
    },
    "checkout_orders": {
        "registrar": lambda mcp, client: register_checkout_order_tools(mcp, client),
        "access": "write",
    },
    "subscriptions": {
        "registrar": lambda mcp, client: register_subscription_tools(mcp, client),
        "access": "readwrite",
    },
    "upi_intent_qr": {
        "registrar": lambda mcp, client: register_upi_intent_qr_tools(mcp, client),
        "access": "write",
    },
    "refunds": {
        "registrar": lambda mcp, client: register_refund_tools(mcp, client),
        "access": "write",
    },
    "card_details": {
        "registrar": lambda mcp, client: register_card_details_tools(mcp, client),
        "access": "read",
    },
    "card_payments": {
        "registrar": lambda mcp, client: register_card_payment_tools(mcp, client),
        "access": "write",
    },
    "otp": {
        "registrar": lambda mcp, client: register_otp_tools(mcp, client),
        "access": "write",
    },
    "settlements": {
        "registrar": lambda mcp, client: register_settlement_tools(mcp, client),
        "access": "read",
    },
    "payouts": {
        "registrar": lambda mcp, client: register_payout_tools(mcp, client),
        "access": "readwrite",
    },
    "code_generation": {
        "registrar": lambda mcp, _client: register_code_generation_tools(mcp),
        "access": "read",
    },
    "mcp_api": {
        "registrar": lambda mcp, client: register_mcp_api_tools(mcp, client),
        "access": "read",
    },
    "api_docs": {
        "registrar": lambda mcp, _client: register_api_docs_tools(mcp),
        "access": "read",
    },
    "success_rate": {
        "registrar": lambda mcp, client: register_success_rate_tools(mcp, client),
        "access": "read",
    },
}


class _ToolDefinitions:
    """Collect implementation handlers before publishing the selected contract."""

    def __init__(self):
        self.group = ""
        self.definitions = {}

    def tool(self, *, name, description, **_kwargs):
        def capture(fn):
            groups = set(self.definitions.get(name, {}).get("groups", ()))
            groups.add(self.group)
            self.definitions[name] = {"fn": fn, "groups": groups}
            return fn

        return capture


def register_all_tools(
    mcp: FastMCP,
    client: PineLabsClient,
    *,
    read_only: bool = False,
    enabled_toolsets: list[str] | None = None,
    settings=None,
    subscription_client=None,
    payout_client=None,
) -> None:
    """Publish the approved contract for the environment and startup profile.

    Toolset selection and read-only mode can only narrow the profile. The
    profile is trusted server configuration, never a tool-call argument.
    """
    from pkg.pinelabs.config import Settings, Environment
    from pkg.pinelabs.tool_contract import (
        TOOL_CONTRACT,
        STANDARD_TOOLS,
        DEVELOPER_TOOLS,
        READ_ONLY_TOOLS,
        describe_schema,
    )
    from pkg.pinelabs.tool_facades import register_current_tools

    settings = settings or Settings()
    registry = _ToolDefinitions()
    for group, definition in _TOOLSETS.items():
        registry.group = group
        product_client = (
            subscription_client
            if group == "subscriptions"
            else payout_client
            if group == "payouts"
            else client
        )
        definition["registrar"](registry, product_client or client)
    register_current_tools(registry, client, settings)

    allowed = set(STANDARD_TOOLS)
    if settings.tool_access == "developer":
        allowed = set(DEVELOPER_TOOLS)
    elif settings.environment == Environment.UAT:
        allowed.update(
            name for name, item in TOOL_CONTRACT.items() if item["operation"] != "read"
        )
        if settings.enable_legacy_read_aliases:
            allowed.update(READ_ONLY_TOOLS)
    if read_only:
        allowed.intersection_update(READ_ONLY_TOOLS)

    selected_groups = set(enabled_toolsets or [*_TOOLSETS, "auth"])
    published = set()
    for name, implementation in registry.definitions.items():
        if name not in allowed or not implementation["groups"] & selected_groups:
            continue
        contract = TOOL_CONTRACT[name]
        operation = contract["operation"]
        annotations = contract.get(
            "annotations",
            {
                "readOnlyHint": operation == "read",
                "destructiveHint": operation == "destructive",
                "idempotentHint": operation == "read",
                "openWorldHint": True,
            },
        )
        tool = FunctionTool.from_function(
            implementation["fn"],
            name=name,
            description=contract["description"],
            annotations=annotations,
        )
        tool.parameters = describe_schema(tool.parameters, contract["parameters"])
        mcp.add_tool(tool)
        published.add(name)
    # Also protect tools added after this initial registration.
    if published:
        mcp.enable(names=published, components={"tool"}, only=True)
    else:
        mcp.disable(components={"tool"})
