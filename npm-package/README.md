# pinelabs-mcp

MCP client for Pine Labs payment gateway — connect Claude Desktop, Cursor, VS Code, and other AI assistants to Pine Labs payment APIs using your client credentials.

> **[Full Documentation](https://www.pinelabs.com/docs/online-payments/ai/mcp-server)** · **[Available Tools](https://www.pinelabs.com/docs/online-payments/ai/mcp-server/available-tools)** · **[Use Cases](https://developer.pinelabsonline.com/docs/mcp-server-use-cases)** · **[FAQs](https://developer.pinelabsonline.com/docs/mcp-server-faqs)**

Version **1.0.7** is prepared here for publication. The developer flag and updated MCP discovery test require that npm release; developer access also requires the matching hosted-server deployment. The client defaults to **UAT**; choose Production explicitly with `PINELABS_ENV=prod`. In 1.0.6, `test` probes `/health` and can report a misleading authentication failure.

## Prerequisites

- **Node.js 20.18.1+** — [Download](https://nodejs.org/)
- **Pine Labs Client Credentials** — Get your `Client ID` and `Client Secret` from the [Pine Labs developer portal](https://developer.pinelabsonline.com/)

## Install

```bash
npm install -g pinelabs-mcp
```

> **Why `-g`?** A global install puts `pinelabs-mcp` on your PATH so you can run commands directly. Without `-g`, you must prefix every command with `npx` (e.g. `npx pinelabs-mcp test`).

## Quick Start

```bash
# 1. Install globally
npm install -g pinelabs-mcp

# 2. Configure your credentials (saved to ~/.pinelabs-mcp/config.json)
pinelabs-mcp configure

# 3. Test your connection
pinelabs-mcp test

# 4. Auto-configure your AI client
pinelabs-mcp setup cursor       # or: claude-desktop, vscode, windsurf, opencode, copilot, codex
```

Then restart your AI client and start using Pine Labs tools. In 1.0.7, `test` initializes MCP and reports the discovered tool count; it does not call payment tools or verify each payment API permission.

> **Don't want to install globally?** Use `npx` instead — no installation needed:
> ```bash
> npx pinelabs-mcp configure
> npx pinelabs-mcp test
> npx pinelabs-mcp setup cursor
> ```

## CLI Commands

```
pinelabs-mcp start                             Start MCP server (stdio mode)
pinelabs-mcp configure                         Interactive credential setup
pinelabs-mcp test                              Check MCP connection and discover tools
pinelabs-mcp setup <client>                    Auto-configure an AI client
pinelabs-mcp setup <client> --print            Preview config without writing
pinelabs-mcp status                            Show current configuration
pinelabs-mcp help                              Show help message
pinelabs-mcp --version                         Show version
```

### Supported AI Clients

| Client | Command | Config Path |
|--------|---------|-------------|
| Claude Desktop | `setup claude-desktop` | Platform-specific Claude config |
| Cursor | `setup cursor` | `~/.cursor/mcp.json` |
| VS Code | `setup vscode` | `.vscode/mcp.json` (project) |
| Windsurf | `setup windsurf` | `~/.codeium/windsurf/mcp_config.json` |
| OpenCode | `setup opencode` | `.opencode/config.json` (project) |
| GitHub Copilot | `setup copilot` | `~/.copilot/mcp-config.json` |
| OpenAI Codex | `setup codex` | `.codex/config.toml` |

## Manual Configuration

If you prefer to configure manually, add the following to your AI client's MCP config:

```json
{
  "mcpServers": {
    "pinelabs": {
      "command": "npx",
      "args": ["-y", "pinelabs-mcp"],
      "env": {
        "PINELABS_CLIENT_ID": "your_client_id",
        "PINELABS_CLIENT_SECRET": "your_client_secret"
      }
    }
  }
}
```

> **VS Code** uses `"servers"` instead of `"mcpServers"` as the top-level key.
>
> **Production environment**: Add `"PINELABS_ENV": "prod"` to the `env` block.

### Production developer access in VS Code

Add this to `.vscode/mcp.json` for **Production developer access**:

```json
{
  "inputs": [
    {
      "type": "promptString",
      "id": "pinelabs-prod-client-id",
      "description": "Pine Labs Production Client ID",
      "password": true
    },
    {
      "type": "promptString",
      "id": "pinelabs-prod-client-secret",
      "description": "Pine Labs Production Client Secret",
      "password": true
    }
  ],
  "servers": {
    "pinelabs-prod": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "pinelabs-mcp@1.0.7", "start"],
      "env": {
        "PINELABS_ENV": "prod",
        "PINELABS_TOOL_ACCESS": "developer",
        "PINELABS_CLIENT_ID": "${input:pinelabs-prod-client-id}",
        "PINELABS_CLIENT_SECRET": "${input:pinelabs-prod-client-secret}"
      }
    }
  }
}
```

For the **13 standard Production tools**, remove `PINELABS_TOOL_ACCESS` or set it to `standard`. For UAT, use `PINELABS_ENV=uat` and UAT credentials. Restart the MCP connection after changing a profile.

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PINELABS_CLIENT_ID` | Yes | — | Your Pine Labs client ID |
| `PINELABS_CLIENT_SECRET` | Yes | — | Your Pine Labs client secret |
| `PINELABS_ENV` | No | `uat` | Environment: `uat` or `prod` |
| `PINELABS_MCP_ENDPOINT` | No | — | Trusted endpoint override; credentials are sent here. HTTPS required except on loopback |
| `PINELABS_TOOL_ACCESS` | No | `standard` | `standard` or `developer`; the server enforces access |

Environment variables override saved credentials. `configure` stores credentials locally in plaintext protected by Unix file permissions; `setup` writes credential-bearing client configuration. Keep those files private and use client-managed secret inputs where available.

## Available Tools

The hosted Pine Labs MCP Server provides **13 standard read-only tools in Production** and **55 tools with explicit developer access**. Availability depends on the connection:

| Connection | Production | UAT |
|:-----------|:-----------|:----|
| ChatGPT / Claude using OAuth | 13 read-only tools | 13 read-only tools |
| Direct merchant credentials, standard profile | 13 read-only tools | Server-configured; 55 when legacy read aliases are enabled |
| Direct merchant credentials, developer profile | 55 tools | 55 tools |

The 55-tool profile contains **13 standard tools, 26 additional actions, and 16 compatibility aliases**. Server filters can reduce the inventory, and underlying API permissions still apply. Use credentials issued for the selected environment. Claude Desktop connected through merchant credentials follows the direct-credentials profile.

The npm package proxies the selected hosted endpoint; that server's `tools/list` response supplies the actual tool names and schemas. Hosted developer access requires the matching server deployment and either the `X-PineLabs-Tool-Access: developer` header or the updated npm client's `PINELABS_TOOL_ACCESS=developer` setting.

## Tools

These are the **13 default Production tools**, also available to OAuth connections in UAT. The hosted server's `tools/list` response is authoritative.

| Tool | Description |
|:-----|:------------|
| `get_payment_link` | Retrieve payment-link status and details by ID or merchant reference, or list payment-link records for a merchant and date range. |
| `get_order_details` | Retrieve an order and its payments, look up an order by merchant reference, or retrieve dated order/refund reports. |
| `search_transaction` | Find a merchant transaction by transaction ID and summarize its status, amounts and available product IMEI status. |
| `get_bin_details` | Look up card network, issuer, card type and OTP support using a 9–10 digit BIN/IIN prefix. |
| `get_settlement` | Retrieve settlement details by UTR or list settlement records for a date range. |
| `get_plans` | List and filter subscription plans, or retrieve one plan by its Pine Labs ID or merchant reference. |
| `get_subscriptions` | List and filter subscriptions, or retrieve one subscription by its Pine Labs ID or merchant reference. |
| `get_presentation` | Retrieve a subscription payment presentation by ID or reference, or list presentations for one subscription. |
| `get_merchant_success_rate` | Retrieve the connected merchant’s transaction success rate over a specified time range of up to seven days. |
| `get_api_documentation` | Retrieve reference documentation, available parsed API details and a documentation link for a supported API name. |
| `list_plural_apis` | Search the API documentation catalogue and discover valid names for get_api_documentation. |
| `detect_stack` | Identify a project’s language, backend, frontend and package manager from supplied file names and dependency manifests. |
| `integrate_pinelabs_checkout` | Generate checkout integration templates and setup guidance for a supported project stack. |

### Developer operations

The full hosted profile adds these **26 action tools** to the 13 standard tools above. They are available through developer access and the current full UAT IDE configuration, subject to server filters and merchant API permissions. They are excluded from the 13-tool OAuth and standard Production profiles. Confirm the intended details before financial changes or customer notifications.

| Tool | Description |
|:-----|:-----|
| `create_payment_link` | Create a payment link for an approved amount and customer, using the requested notification settings. |
| `cancel_payment_link` | Cancel a payment link that is still in CREATED status. |
| `resend_payment_link_notification` | Resend an active payment link through its original customer notification channel. |
| `create_order` | Create a checkout order and return the order details and available checkout URL. |
| `capture_order` | Capture all or part of a previously pre-authorized order payment. |
| `cancel_order` | Cancel a pre-authorized payment against an eligible order. |
| `create_upi_intent_payment_with_qr` | Create an order and its UPI intent payment, returning available QR payment information. |
| `create_refund` | Initiate a full or partial refund against an eligible order payment. |
| `generate_otp` | Send a card-payment verification OTP to the customer’s registered mobile number. |
| `resend_otp` | Resend a card-payment verification OTP to the registered mobile number. |
| `update_payout` | Change the scheduled date/time of an existing payout in SCHEDULED status. |
| `cancel_payout` | Cancel an existing payout that remains in SCHEDULED status. |
| `create_plan` | Create a recurring-payment plan with an explicit billing frequency, amount, limit and expiry. |
| `update_plan` | Update supported fields of an existing recurring-payment plan. |
| `delete_plan` | Delete an existing subscription plan when permitted by the API. |
| `create_subscription` | Create a UPI mandate subscription against an existing plan using a hosted customer-approval flow. |
| `pause_subscription` | Pause an active subscription without cancelling it. |
| `resume_subscription` | Resume a paused subscription when its current state permits resumption. |
| `cancel_subscription` | Cancel an active subscription when permitted by its current state. |
| `update_subscription` | Change a subscription’s plan or end date with a recorded reason. |
| `create_presentation` | Create a dated payment request for an existing subscription. |
| `delete_presentation` | Delete an eligible subscription payment presentation. |
| `send_subscription_notification` | Send a pre-debit notification for an intended subscription payment. |
| `create_debit` | Execute a subscription debit against an identified presentation. |
| `create_merchant_retry` | Request a merchant retry for an eligible failed subscription debit. |
| `logout` | End an existing Pine Labs dashboard session using securely supplied session context. |

### Compatibility aliases

These **16 read-only aliases** are included in the full 55-name profile and repeat existing capabilities. Prefer the consolidated tools for new integrations. The parameter shown below belongs to the consolidated tool; for example, `get_plan_by_id(plan_id=...)` maps to `get_plans(lookup_plan_id=...)`.

| Alias | Description | Preferred tool and route |
|:-----|:-----|:-----|
| `get_payment_link_by_id` | Retrieve a payment link by its Pine Labs payment-link ID. | `get_payment_link` with `payment_link_id` |
| `get_payment_link_by_merchant_reference` | Retrieve a payment link by the merchant’s own payment-link reference. | `get_payment_link` with `merchant_payment_link_reference` |
| `get_payment_link_details` | Retrieve payment-link report records for a merchant and date range. | `get_payment_link` with `merchant_id` + `start_date` + `end_date` |
| `get_order_by_order_id` | Retrieve an order by its Pine Labs order ID. | `get_order_details` with `order_id` |
| `get_order_by_merchant_order_reference` | Retrieve an order by the merchant’s own order reference. | `get_order_details` with `merchant_order_reference` |
| `fetch_order_payments` | Retrieve the payments associated with an order. | `get_order_details` with `order_id` + `payments_only=true` |
| `get_refund_order_details` | Retrieve refund report records for a merchant and date range. | `get_order_details` with `merchant_id` + both dates + `record_type="refunds"` |
| `get_card_details` | Look up card BIN/IIN information using a 9–10 digit prefix. | `get_bin_details` with `card_bin` |
| `get_all_settlements` | List settlement records for a date range. | `get_settlement` with `start_date` + `end_date` |
| `get_settlement_by_utr` | Retrieve settlement details and transactions by UTR. | `get_settlement` with `utr` |
| `get_plan_by_id` | Retrieve one subscription plan by its Pine Labs plan ID. | `get_plans` with `lookup_plan_id` |
| `get_plan_by_merchant_reference` | Retrieve one subscription plan by the merchant’s own plan reference. | `get_plans` with `merchant_plan_reference` |
| `get_subscription_by_id` | Retrieve one subscription by its Pine Labs subscription ID. | `get_subscriptions` with `subscription_id` |
| `get_subscription_by_merchant_reference` | Retrieve one subscription by the merchant’s own subscription reference. | `get_subscriptions` with `merchant_subscription_reference` |
| `get_presentations_by_subscription_id` | List the payment presentations associated with a subscription. | `get_presentation` with `subscription_id` |
| `get_presentation_by_merchant_reference` | Retrieve a payment presentation by the merchant’s own presentation reference. | `get_presentation` with `merchant_presentation_reference` |

See the [complete tools reference](https://www.pinelabs.com/docs/online-payments/ai/mcp-server/available-tools) for details.

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Missing credentials | Run `npx pinelabs-mcp configure` or set `PINELABS_CLIENT_ID` / `PINELABS_CLIENT_SECRET` in your MCP client's `env` block |
| Tools not appearing | Restart your AI assistant; verify Node.js 20.18.1+ (`node --version`); reconnect after changing configuration |
| Connection issues | Verify credentials; check network access to `mcp.pinelabs.com`; allow HTTPS if behind a proxy |

## License

Apache 2.0 — see [LICENSE](./LICENSE)
