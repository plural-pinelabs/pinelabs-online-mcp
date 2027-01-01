"""Tests for server creation via new_pinelabs_mcp_server."""

import asyncio

import pytest
from pkg.pinelabs.config import Settings
from pkg.pinelabs.server import new_pinelabs_mcp_server


class TestNewPineLabsMCPServer:
    def test_creates_fastmcp_instance(self):
        settings = Settings(
            tool_access="developer",
            client_id="test-id",
            client_secret="test-secret",
        )
        mcp = new_pinelabs_mcp_server(settings)
        assert mcp is not None
        assert mcp.name == "pinelabs-mcp-server"

    def test_tools_are_registered(self):
        settings = Settings(
            tool_access="developer",
            client_id="test-id",
            client_secret="test-secret",
        )
        mcp = new_pinelabs_mcp_server(settings)
        tools = asyncio.run(mcp.list_tools())
        tool_names = [t.name for t in tools]
        assert len(tool_names) == 55
        expected_tools = [
            "get_payment_link",
            "create_payment_link",
            "get_payment_link_by_id",
            "get_payment_link_by_merchant_reference",
            "cancel_payment_link",
            "resend_payment_link_notification",
            "cancel_order",
            "get_order_by_order_id",
            "create_order",
            "create_upi_intent_payment_with_qr",
            "get_payment_link_details",
            "get_order_details",
            "get_refund_order_details",
            "search_transaction",
        ]
        for name in expected_tools:
            assert name in tool_names, f"Tool '{name}' not registered"

    def test_read_only_mode(self):
        settings = Settings(
            tool_access="developer",
            client_id="test-id",
            client_secret="test-secret",
        )
        mcp = new_pinelabs_mcp_server(settings, read_only=True)
        names = {tool.name for tool in asyncio.run(mcp.list_tools())}
        assert len(names) == 29
        assert {"get_order_by_order_id", "get_plans", "detect_stack"} <= names
        assert not {"cancel_order", "capture_order", "create_order"} & names

    @pytest.mark.parametrize(
        ("toolset", "expected"),
        [
            (
                "payment_links",
                {
                    "get_payment_link",
                    "get_payment_link_by_id",
                    "get_payment_link_by_merchant_reference",
                },
            ),
            (
                "orders",
                {
                    "get_order_details",
                    "get_order_by_order_id",
                    "get_order_by_merchant_order_reference",
                    "fetch_order_payments",
                },
            ),
            (
                "subscriptions",
                {
                    "get_plans",
                    "get_plan_by_id",
                    "get_plan_by_merchant_reference",
                    "get_subscriptions",
                    "get_subscription_by_id",
                    "get_subscription_by_merchant_reference",
                    "get_presentation",
                    "get_presentations_by_subscription_id",
                    "get_presentation_by_merchant_reference",
                },
            ),
            ("payouts", set()),
        ],
    )
    def test_read_only_preserves_reads_in_selected_mixed_toolset(
        self, toolset, expected
    ):
        settings = Settings(
            tool_access="developer", client_id="test-id", client_secret="test-secret"
        )
        mcp = new_pinelabs_mcp_server(
            settings, read_only=True, enabled_toolsets=[toolset]
        )
        names = {tool.name for tool in asyncio.run(mcp.list_tools())}
        assert names == expected

    def test_enabled_toolsets_filter(self):
        settings = Settings(
            tool_access="developer",
            client_id="test-id",
            client_secret="test-secret",
        )
        mcp = new_pinelabs_mcp_server(settings, enabled_toolsets=["payment_links"])
        names = {tool.name for tool in asyncio.run(mcp.list_tools())}
        assert names == {
            "get_payment_link",
            "create_payment_link",
            "get_payment_link_by_id",
            "get_payment_link_by_merchant_reference",
            "cancel_payment_link",
            "resend_payment_link_notification",
        }
