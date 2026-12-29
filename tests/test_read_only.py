"""Read-only enforcement through the real private stdio and HTTP transports.

Only the upstream API is simulated. The CLI, tool handlers, and PineLabsClient
are unmodified, and the test API accepts only synthetic credentials.
"""

from contextlib import asynccontextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import threading

import httpx
import pytest
from fastmcp import Client
from fastmcp.client.transports import StdioTransport, StreamableHttpTransport

from pkg.pinelabs.config import Settings
from pkg.pinelabs.server import new_pinelabs_mcp_server


CLIENT_ID = "00000000-0000-4000-8000-000000000000"
CLIENT_SECRET = "test-only-readonly-secret"
TOKEN = "test-only-readonly-bearer"
ORDER_ID = "test-order"
ORDER_PATH = f"/api/pay/v1/orders/{ORDER_ID}"

# Actions are listed independently of the implementation's read allowlist.
ACTION_TOOLS = {
    "create_payment_link",
    "cancel_payment_link",
    "resend_payment_link_notification",
    "logout",
    "cancel_order",
    "capture_order",
    "create_order",
    "create_upi_intent_payment_with_qr",
    "create_refund",
    "generate_otp",
    "resend_otp",
    "create_plan",
    "update_plan",
    "delete_plan",
    "create_subscription",
    "pause_subscription",
    "resume_subscription",
    "cancel_subscription",
    "update_subscription",
    "create_presentation",
    "delete_presentation",
    "send_subscription_notification",
    "create_debit",
    "create_merchant_retry",
    "update_payout",
    "cancel_payout",
}


@pytest.fixture
def merchant_api(monkeypatch):
    monkeypatch.setenv("NO_PROXY", "127.0.0.1,localhost")
    monkeypatch.setenv("no_proxy", "127.0.0.1,localhost")
    requests = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def respond(self, status, payload):
            body = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self):
            requests.append((self.command, self.path))
            length = int(self.headers.get("Content-Length", "0"))
            if self.path != "/api/auth/v1/token" or not 0 < length <= 4096:
                self.respond(400, {"error": "invalid_test_request"})
                return
            try:
                payload = json.loads(self.rfile.read(length))
            except ValueError:
                self.respond(400, {"error": "invalid_json"})
                return
            valid = (
                payload.get("client_id") == CLIENT_ID
                and payload.get("client_secret") == CLIENT_SECRET
                and payload.get("grant_type") == "client_credentials"
            )
            self.respond(
                200 if valid else 401,
                {"access_token": TOKEN} if valid else {"error": "invalid_client"},
            )

        def do_GET(self):
            requests.append((self.command, self.path))
            if (
                self.path == ORDER_PATH
                and self.headers.get("Authorization") == f"Bearer {TOKEN}"
            ):
                self.respond(200, {"order_id": ORDER_ID, "status": "AUTHORIZED"})
            else:
                self.respond(403, {"error": "forbidden_test_request"})

        def do_PUT(self):
            requests.append((self.command, self.path))
            if (
                self.path == f"{ORDER_PATH}/cancel"
                and self.headers.get("Authorization") == f"Bearer {TOKEN}"
            ):
                self.respond(200, {"order_id": ORDER_ID, "status": "CANCELLED"})
            else:
                self.respond(403, {"error": "forbidden_test_request"})

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    worker = threading.Thread(target=server.serve_forever, daemon=True)
    worker.start()
    try:
        yield {"url": f"http://127.0.0.1:{server.server_port}", "requests": requests}
    finally:
        server.shutdown()
        server.server_close()
        worker.join(timeout=5)


@pytest.fixture(params=["stdio", "http"])
def connect(request, merchant_api, tmp_path):
    @asynccontextmanager
    async def connection(*, read_only=True, toolsets=None):
        base = merchant_api["url"]
        if request.param == "stdio":
            args = [
                "-m",
                "cli.pinelabs_mcp_server.main",
                "stdio",
                "--env",
                "uat",
                "--tool-access",
                "developer",
            ]
            if read_only:
                args.append("--read-only")
            if toolsets is not None:
                args.extend(["--toolsets", ",".join(toolsets)])
            transport = StdioTransport(
                command=sys.executable,
                args=args,
                cwd=str(tmp_path),
                keep_alive=False,
                log_file=tmp_path / "mcp.log",
                env={
                    "PYTHONPATH": str(Path(__file__).resolve().parents[1]),
                    "PYTHONDONTWRITEBYTECODE": "1",
                    "PINELABS_CLIENT_ID": CLIENT_ID,
                    "PINELABS_CLIENT_SECRET": CLIENT_SECRET,
                    "PINELABS_BASE_URL": f"{base}/api",
                    "PINELABS_TOKEN_URL": f"{base}/api/auth/v1/token",
                    "NO_PROXY": "127.0.0.1,localhost",
                    "no_proxy": "127.0.0.1,localhost",
                },
            )
            async with Client(transport, timeout=30, init_timeout=45) as client:
                yield client
        else:
            settings = Settings(
                tool_access="developer",
                client_id=CLIENT_ID,
                client_secret=CLIENT_SECRET,
                base_url=f"{base}/api",
                token_url=f"{base}/api/auth/v1/token",
            )
            mcp = new_pinelabs_mcp_server(
                settings, read_only=read_only, enabled_toolsets=toolsets
            )
            app = mcp.http_app(json_response=True, stateless_http=True)

            def factory(**kwargs):
                return httpx.AsyncClient(transport=httpx.ASGITransport(app), **kwargs)

            transport = StreamableHttpTransport(
                "http://localhost/mcp", httpx_client_factory=factory
            )
            async with app.router.lifespan_context(app):
                async with Client(transport, timeout=30) as client:
                    yield client

    return connection


async def test_read_only_blocks_actions_and_allows_reads(connect, merchant_api):
    async with connect() as client:
        names = {tool.name for tool in await client.list_tools()}
        assert len(names) == 29
        assert names.isdisjoint(ACTION_TOOLS)
        for name in sorted(ACTION_TOOLS):
            arguments = (
                {"order_id": ORDER_ID}
                if name in {"cancel_order", "capture_order"}
                else {}
            )
            if name == "capture_order":
                arguments["merchant_capture_reference"] = "test-capture"
            result = await client.call_tool(name, arguments, raise_on_error=False)
            assert result.is_error, name
            assert "Unknown tool" in result.content[0].text, name
        # Even token generation must not happen for denied actions.
        assert merchant_api["requests"] == []
        result = await client.call_tool("get_order_by_order_id", {"order_id": ORDER_ID})
        assert not result.is_error
        assert json.loads(result.content[0].text)["status"] == "AUTHORIZED"
        assert merchant_api["requests"] == [
            ("POST", "/api/auth/v1/token"),
            ("GET", ORDER_PATH),
        ]


async def test_read_only_intersects_selected_toolsets(connect, merchant_api):
    async with connect(toolsets=["orders"]) as client:
        names = {tool.name for tool in await client.list_tools()}
        assert names == {
            "get_order_details",
            "get_order_by_order_id",
            "get_order_by_merchant_order_reference",
            "fetch_order_payments",
        }
    assert merchant_api["requests"] == []


async def test_normal_mode_still_allows_actions(connect, merchant_api):
    async with connect(read_only=False) as client:
        names = {tool.name for tool in await client.list_tools()}
        assert len(names) == 55
        assert ACTION_TOOLS <= names
        result = await client.call_tool("cancel_order", {"order_id": ORDER_ID})
        assert not result.is_error
        assert json.loads(result.content[0].text)["status"] == "CANCELLED"
    assert merchant_api["requests"] == [
        ("POST", "/api/auth/v1/token"),
        ("PUT", f"{ORDER_PATH}/cancel"),
    ]


@pytest.mark.parametrize("selected", [None, ["payouts"]])
async def test_new_unreviewed_tool_is_unavailable_in_read_only(selected):
    mcp = new_pinelabs_mcp_server(
        Settings(client_id=CLIENT_ID, client_secret=CLIENT_SECRET),
        read_only=True,
        enabled_toolsets=selected,
    )
    calls = []

    @mcp.tool(name="future_action")
    async def future_action():
        calls.append("executed")
        return "unexpected"

    async with Client(mcp) as client:
        assert "future_action" not in {tool.name for tool in await client.list_tools()}
        result = await client.call_tool("future_action", {}, raise_on_error=False)
        assert result.is_error
        assert "Unknown tool" in result.content[0].text
    assert calls == []
