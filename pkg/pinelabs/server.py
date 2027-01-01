"""
MCP server factory.

Creates a FastMCP server, registers all tools, returns it.
"""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

from fastmcp import FastMCP

from pkg.pinelabs.client import PineLabsClient
from pkg.pinelabs.config import Settings
from pkg.pinelabs.tools import register_all_tools


def new_pinelabs_mcp_server(
    settings: Settings,
    *,
    read_only: bool = False,
    enabled_toolsets: list[str] | None = None,
) -> FastMCP:
    """Create and configure the Pine Labs MCP server.

    Args:
        settings: Application settings.
        read_only: If True, only register read tools.
        enabled_toolsets: If set, only register these toolsets.

    Returns:
        Configured FastMCP server ready to run.
    """
    client = PineLabsClient(
        client_id=settings.client_id,
        client_secret=settings.client_secret,
        base_url=settings.base_url,
        token_url=settings.token_url,
        timeout=settings.http_timeout,
    )

    product_root = settings.base_url.rstrip("/").rsplit("/api", 1)[0]
    subscription_client = PineLabsClient(
        client_id=settings.client_id,
        client_secret=settings.client_secret,
        base_url=product_root + "/ps/api",
        token_url=settings.token_url,
        timeout=settings.http_timeout,
    )
    payout_client = PineLabsClient(
        client_id=settings.client_id,
        client_secret=settings.client_secret,
        base_url=product_root,
        token_url=settings.token_url,
        timeout=settings.http_timeout,
    )

    @asynccontextmanager
    async def lifespan(_server):
        try:
            yield
        finally:
            await asyncio.gather(
                client.close(), subscription_client.close(), payout_client.close()
            )

    mcp = FastMCP("pinelabs-mcp-server", lifespan=lifespan)

    register_all_tools(
        mcp,
        client,
        read_only=read_only,
        enabled_toolsets=enabled_toolsets,
        settings=settings,
        subscription_client=subscription_client,
        payout_client=payout_client,
    )

    return mcp
