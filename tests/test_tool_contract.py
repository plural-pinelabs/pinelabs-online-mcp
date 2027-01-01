"""The installed Python tool surface must match the approved public contract."""

import pytest
from pkg.pinelabs.config import Settings
from pkg.pinelabs.server import new_pinelabs_mcp_server
from pkg.pinelabs.tool_contract import TOOL_CONTRACT


@pytest.mark.parametrize(
    ("env", "access", "aliases", "readonly", "count"),
    [
        ("prod", "standard", False, False, 13),
        ("prod", "standard", True, False, 13),
        ("uat", "standard", False, False, 39),
        ("uat", "standard", True, False, 55),
        ("prod", "developer", False, False, 55),
        ("uat", "developer", False, False, 55),
        ("prod", "standard", False, True, 13),
        ("uat", "standard", False, True, 13),
        ("uat", "standard", True, True, 29),
        ("prod", "developer", False, True, 29),
    ],
)
async def test_profile_inventory(monkeypatch, env, access, aliases, readonly, count):
    monkeypatch.setenv("ENABLE_LEGACY_READ_ALIASES", str(aliases).lower())
    server = new_pinelabs_mcp_server(
        Settings(environment=env, tool_access=access), read_only=readonly
    )
    tools = await server.list_tools()
    assert len(tools) == count
    names = {tool.name for tool in tools}
    assert names <= TOOL_CONTRACT.keys()
    assert not names & {
        "create_payout",
        "create_card_payment",
        "submit_otp",
        "reset_password",
        "get_payout_details",
        "get_payout_balance",
        "get_payout_payments",
    }
    if readonly:
        assert all(TOOL_CONTRACT[name]["operation"] == "read" for name in names)


async def test_all_published_schemas_and_descriptions_match_reference():
    server = new_pinelabs_mcp_server(Settings(tool_access="developer"))
    tools = await server.list_tools()
    assert {tool.name for tool in tools} == TOOL_CONTRACT.keys()
    for tool in tools:
        expected = TOOL_CONTRACT[tool.name]
        assert tool.parameters == expected["parameters"], tool.name
        assert tool.description == expected["description"], tool.name
        assert (
            tool.annotations.model_dump(by_alias=True, exclude_none=True)
            == expected["annotations"]
        ), tool.name
