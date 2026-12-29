# Pine Labs Payment Gateway MCP Server (Official)

<!-- mcp-name: io.github.plural-pinelabs/pinelabs-online-mcp -->

[![npm package](https://img.shields.io/npm/v/pinelabs-mcp.svg)](https://www.npmjs.com/package/pinelabs-mcp)

MCP client for Pine Labs payment gateway -- connect Claude Desktop, Cursor, VS Code, and other AI assistants to Pine Labs payment APIs using your client credentials.

[Full Documentation](https://www.pinelabs.com/docs/online-payments/ai/mcp-server) | [Available Tools](#available-tools) | [Use Cases](#use-cases) | [FAQs](#faq)

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [CLI Commands](#cli-commands)
- [Supported AI Clients](#supported-ai-clients)
- [Manual Configuration](#manual-configuration)
- [Available Tools](#available-tools)
- [Tools](#tools)
- [Standalone Tool Inventory](#standalone-tool-inventory)
- [Use Cases](#use-cases)
- [Remote MCP Server](#remote-mcp-server)
- [Authentication](#authentication)
- [Local MCP Server](#local-mcp-server)
- [Configuration](#configuration)
- [Debugging](#debugging-the-server)
- [FAQ](#faq)
- [Keywords](#keywords)
- [License](#license)

---

## Prerequisites

- **Node.js 20.18.1+** (for the prepared `pinelabs-mcp@1.0.7` client) -- [Download](https://nodejs.org/) or install npm i pinelabs-mcp
- **Pine Labs Client Credentials** -- Get your Client ID and Client Secret from the [Pine Labs developer portal](https://developer.pinelabsonline.com/docs/mcp-server-overview)

---

## Quick Start

### Getting Your Credentials

1. Sign up or log in to the Pine Labs <a href="https://dashboardv2.pluralonline.com/signup" target="_blank">merchant dashboard</a> provided with your account.
2. Navigate to your account settings to locate your **Client ID** and **Client Secret**.
3. Use these credentials in the MCP server configuration as shown in the setup instructions above.

### Configure and Connect

```bash
# 1. Configure your credentials
npx pinelabs-mcp configure

# 2. Check the MCP connection and discover available tools
npx pinelabs-mcp test

# 3. Auto-configure your AI client
npx pinelabs-mcp setup cursor       # or: claude-desktop, vscode, windsurf, opencode, copilot, codex
```

Then restart your AI client and start using Pine Labs tools. In the prepared `1.0.7` client, `test` initializes MCP and reports the number of discovered tools. Discovery does not verify individual payment API permissions or call payment tools.

---

## CLI Commands

If you followed the `npx` setup above, prefix these commands with `npx`, for example `npx pinelabs-mcp test`. Bare `pinelabs-mcp` commands require the executable to be installed on your `PATH` (for example, with `npm install -g pinelabs-mcp`).

```
pinelabs-mcp start                             Start MCP server (stdio mode)
pinelabs-mcp configure                         Interactive credential setup
pinelabs-mcp test                              Check MCP connection and discover tools
pinelabs-mcp setup <client>                    Auto-configure an AI client
pinelabs-mcp setup <client> --local            Use local path (dev mode)
pinelabs-mcp setup <client> --print            Preview config without writing
pinelabs-mcp status                            Show current configuration
pinelabs-mcp help                              Show help message
pinelabs-mcp --version                         Show version
```

---

## Supported AI Clients

| Client | Command | Config Path |
|:-------|:--------|:------------|
| Claude Desktop | `setup claude-desktop` | Platform-specific Claude config |
| Cursor | `setup cursor` | `~/.cursor/mcp.json` |
| VS Code | `setup vscode` | `.vscode/mcp.json` (project) |
| Windsurf | `setup windsurf` | `~/.codeium/windsurf/mcp_config.json` |
| OpenCode | `setup opencode` | `.opencode/config.json` (project) |
| GitHub Copilot | `setup copilot` | `~/.copilot/mcp-config.json` |
| OpenAI Codex | `setup codex` | `.codex/config.toml` |

---

## Manual Configuration

If you prefer to configure manually instead of using `npx pinelabs-mcp setup`, add the following to your AI client's MCP config:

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

> **Note:** VS Code uses `"servers"` instead of `"mcpServers"` as the top-level key. For production environment, add `"PINELABS_ENV": "prod"` to the `env` block.

For **55 hosted developer tools**, also add `"PINELABS_TOOL_ACCESS": "developer"` to `env`, using valid credentials for the selected environment. For the **13 standard Production tools**, omit that variable or set it to `standard`. OAuth connections remain at 13 tools.

The npm developer flag requires the prepared `pinelabs-mcp@1.0.7` release to be published, plus the matching hosted-server deployment. Version 1.0.6 does not forward this flag. The npm client defaults to UAT; choose Production explicitly with `PINELABS_ENV=prod`. Keep real credentials out of source control and use client-managed secret inputs where supported.

---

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

## Standalone Tool Inventory

The existing category tables below describe the **standalone Python server** in this repository. Published packages can have different tool inventories and entry points. These local tool names and registration rules are separate from the hosted 13/55 profiles above. The hosted developer profile excludes sensitive card-payment, OTP-submission, password-reset, payout-creation, and payout-read tools.

### Tool Type Legend

Each tool below is tagged with a **Type** indicating its access pattern and operational risk. This helps you reason about which tools are safe in read-only deployments and which require explicit user confirmation in autonomous (agentic) flows.

| Type | Meaning | Examples |
|:-----|:--------|:---------|
| **Read** | Fetches or queries data only. | `get_order_by_order_id`, `get_all_settlements`, `list_plural_apis` |
| **Write** | Creates or modifies resources and mutates server state. | `create_payment_link`, `create_order`, `update_plan` |
| **Destructive** | Cancels, deletes, refunds, or moves money. Irreversible or financially impactful. **Should require explicit user confirmation in agent flows.** | `cancel_order`, `create_refund`, `create_payout`, `delete_plan` |

> **Read-only mode:** The hosted standard Production and OAuth profiles enforce the 13-tool read-only inventory above. The standalone Python `--read-only` option exposes only its 29 approved read tools and rejects direct calls to action tools before any API request. With `--toolsets`, only approved reads from the selected groups remain available. This applies to both stdio and HTTP transports.

### Payment Links


| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `create_payment_link` | Write | Create a new payment link for collecting payments | [Payment Link - Create](https://developer.pinelabsonline.com/reference/payment-link-create) |
| `get_payment_link_by_id` | Read | Fetch a payment link by its payment link ID | [Payment Link - Get by ID](https://developer.pinelabsonline.com/reference/payment-link-get-by-payment-link-id) |
| `get_payment_link_by_merchant_reference` | Read | Fetch a payment link by its merchant payment link reference | [Payment Link - Get by Reference](https://developer.pinelabsonline.com/reference/payment-link-get-by-merchant-payment-link-reference) |
| `cancel_payment_link` | Destructive | Cancel an active payment link | [Payment Link - Cancel](https://developer.pinelabsonline.com/reference/payment-link-cancel) |
| `resend_payment_link_notification` | Write | Resend a payment link notification to the customer | [Payment Link - Resend](https://developer.pinelabsonline.com/reference/payment-link-resend) |

### Orders

| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `get_order_by_order_id` | Read | Retrieve order details by order ID | [Order - Get by ID](https://developer.pinelabsonline.com/reference/orders-get-by-order-id) |
| `get_order_by_merchant_order_reference` | Read | Retrieve order details by merchant order reference | [Order - Get by Merchant Reference](https://developer.pinelabsonline.com/reference/orders-get-by-merchant-order-reference) |
| `capture_order` | Write | Capture a previously authorized payment against an order | [Order - Capture](https://developer.pinelabsonline.com/reference/orders-capture) |
| `cancel_order` | Destructive | Cancel a pre-authorized payment against an order | [Order - Cancel](https://developer.pinelabsonline.com/reference/orders-cancel) |
| `fetch_order_payments` | Read | Fetch all payment attempts associated with an order | [Order - Get Payments](https://developer.pinelabsonline.com/reference/orders-get-payments) |

### Checkout Orders

| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `create_order` | Write | Create a new checkout order and generate a checkout link | [Order - Create](https://developer.pinelabsonline.com/reference/orders-create) |

### Card Payments

| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `create_card_payment` | Write | Create a server-to-server card payment against an order | [Card Payment - Create](https://developer.pinelabsonline.com/reference/payments-create-card-payment) |
| `get_card_details` | Read | Retrieve card details (BIN, network, type) for a card number | [Card Details - Get](https://developer.pinelabsonline.com/reference/get-card-details) |

### OTP

| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `generate_otp` | Write | Generate an OTP for a card payment authentication flow | [OTP - Generate](https://developer.pinelabsonline.com/reference/generate-otp) |
| `submit_otp` | Write | Submit an OTP to complete a card payment authentication | [OTP - Submit](https://developer.pinelabsonline.com/reference/submit-otp) |
| `resend_otp` | Write | Resend an OTP for a card payment authentication | [OTP - Resend](https://developer.pinelabsonline.com/reference/resend-otp) |

### Refunds

| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `create_refund` | Destructive | Initiate a full or partial refund against a captured payment | [Refund - Create](https://developer.pinelabsonline.com/reference/refund-create) |

### Settlements

| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `get_all_settlements` | Read | Retrieve all settlements for the merchant within a date range | [Settlements - Get All](https://developer.pinelabsonline.com/reference/get-all-settlements) |
| `get_settlement_by_utr` | Read | Retrieve a specific settlement by its UTR (Unique Transaction Reference) | [Settlement - Get by UTR](https://developer.pinelabsonline.com/reference/get-settlement-by-utr) |

### Payouts

| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `create_payout` | Destructive | Create a payout to disburse funds to a beneficiary (moves money) | [Payout - Create](https://developer.pinelabsonline.com/reference/create-payout) |
| `get_payout_details` | Read | Retrieve details of a payout by payout ID | [Payout - Get](https://developer.pinelabsonline.com/reference/get-payout) |
| `get_payout_payments` | Read | List payments associated with a payout | [Payout - Get Payments](https://developer.pinelabsonline.com/reference/get-payout-payments) |
| `get_payout_balance` | Read | Retrieve the available payout balance for the merchant | [Payout - Get Balance](https://developer.pinelabsonline.com/reference/get-payout-balance) |
| `update_payout` | Write | Update an existing payout request | [Payout - Update](https://developer.pinelabsonline.com/reference/update-payout) |
| `cancel_payout` | Destructive | Cancel a pending payout request | [Payout - Cancel](https://developer.pinelabsonline.com/reference/cancel-payout) |

### Subscriptions

| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `create_plan` | Write | Create a new subscription plan | [Plan - Create](https://developer.pinelabsonline.com/reference/create-plan) |
| `get_plans` | Read | Retrieve subscription plans | [Plan - Get All](https://developer.pinelabsonline.com/reference/get-all-plans) |
| `get_plan_by_id` | Read | Retrieve a subscription plan by plan ID | [Plan - Get Specific](https://developer.pinelabsonline.com/reference/get-specific-plan) |
| `get_plan_by_merchant_reference` | Read | Retrieve a plan by merchant plan reference | [Plan - Get Specific](https://developer.pinelabsonline.com/reference/get-specific-plan) |
| `update_plan` | Write | Update an existing subscription plan | [Plan - Update](https://developer.pinelabsonline.com/reference/update-plan) |
| `delete_plan` | Destructive | Delete a subscription plan | [Plan - Delete](https://developer.pinelabsonline.com/reference/delete-plan) |
| `create_subscription` | Write | Create a new subscription against a plan | [Subscription - Create](https://developer.pinelabsonline.com/reference/create-subscription) |
| `get_subscriptions` | Read | Retrieve subscriptions | [Subscription - Get All](https://developer.pinelabsonline.com/reference/get-all-subscriptions) |
| `get_subscription_by_id` | Read | Retrieve a subscription by subscription ID | [Subscription - Get Specific](https://developer.pinelabsonline.com/reference/get-specific-subscription) |
| `get_subscription_by_merchant_reference` | Read | Retrieve a subscription by merchant reference | [Subscription - Get Specific](https://developer.pinelabsonline.com/reference/get-specific-subscription) |
| `pause_subscription` | Write | Pause an active subscription | [Subscription - Pause](https://developer.pinelabsonline.com/reference/pause-subscription) |
| `resume_subscription` | Write | Resume a paused subscription | [Subscription - Resume](https://developer.pinelabsonline.com/reference/resume-subscription) |
| `cancel_subscription` | Destructive | Cancel an active subscription | [Subscription - Cancel](https://developer.pinelabsonline.com/reference/cancel-subscription) |
| `update_subscription` | Write | Update an existing subscription | [Subscription - Update](https://developer.pinelabsonline.com/reference/update-subscription) |
| `create_presentation` | Write | Create a presentation (payment request) for a subscription | [Presentation - Create](https://developer.pinelabsonline.com/reference/create-presentation) |
| `get_presentation` | Read | Retrieve a presentation by presentation ID | [Presentation - Get](https://developer.pinelabsonline.com/reference/get-presentation) |
| `delete_presentation` | Destructive | Delete a presentation | [Presentation - Delete](https://developer.pinelabsonline.com/reference/delete-presentation) |
| `get_presentations_by_subscription_id` | Read | Retrieve all presentations for a subscription | [Presentation - Get by Subscription](https://developer.pinelabsonline.com/reference/get-presentation-by-subscription-id) |
| `get_presentation_by_merchant_reference` | Read | Retrieve a presentation by merchant reference | [Presentation - Get](https://developer.pinelabsonline.com/reference/get-presentation) |
| `send_subscription_notification` | Write | Send a pre-debit notification for a subscription | [Presentation - Create](https://developer.pinelabsonline.com/reference/create-presentation) |
| `create_debit` | Destructive | Execute a debit (payment collection) against a subscription | [Presentation - Create](https://developer.pinelabsonline.com/reference/create-presentation) |
| `create_merchant_retry` | Write | Retry mandate execution for a failed debit (max 3 retries) | [Merchant Retry](https://developer.pinelabsonline.com/reference/create-merchant-retry) |

### UPI Payments

| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `create_upi_intent_payment_with_qr` | Write | Create a UPI intent payment with QR code for instant collection | [UPI Intent QR](https://developer.pinelabsonline.com/reference/create-intent-payment-with-qr-image) |

### Reports and Transaction Search

| Tool | Type | Description | API Reference |
|:-----|:-----|:------------|:--------------|
| `get_payment_link_details` | Read | Fetch payment link details within a date range | [API Docs](https://developer.pinelabsonline.com/docs/mcp-server-overview) |
| `get_order_details` | Read | Fetch order details within a date range | [API Docs](https://developer.pinelabsonline.com/docs/mcp-server-overview) |
| `get_refund_order_details` | Read | Fetch refund order details within a date range | [API Docs](https://developer.pinelabsonline.com/docs/mcp-server-overview) |
| `search_transaction` | Read | Search for a transaction by transaction ID | [API Docs](https://developer.pinelabsonline.com/docs/mcp-server-overview) |

### Developer Tools

| Tool | Type | Description |
|:-----|:-----|:------------|
| `get_api_documentation` | Read | Fetch Pine Labs API documentation for a specific API |
| `list_plural_apis` | Read | List all available Pine Labs (Plural) APIs with descriptions |
| `detect_stack` | Read | Detect the technology stack of the current project to tailor integration guidance |
| `integrate_pinelabs_checkout` | Read | Generate stack-aware code snippets and integration guidance for Pine Labs Checkout |

### Merchant Analytics

| Tool | Type | Description |
|:-----|:-----|:------------|
| `get_merchant_success_rate` | Read | Fetch transaction success rate for the merchant over a date range |

---

## Use Cases

Hosted read-only connections support lookup, reporting, and integration guidance. The creation and modification examples below require developer access and the corresponding merchant API permissions. Obtain user confirmation before financial changes.

- **Payment Gateway Integration**: Connect your AI application to the Pine Labs payment gateway to create checkout orders, generate payment links, and process transactions programmatically.
- **AI-Powered Checkout Flows**: Build conversational checkout experiences where AI assistants create orders, generate payment links, and track payment status in real time.
- **UPI Payment Automation**: Generate UPI intent QR codes and process UPI payments through AI-driven interfaces for in-app or point-of-sale collection.
- **Subscription Lifecycle Management**: Automate recurring payment plan creation, subscription activation, pause/resume cycles, debit presentations, and pre-debit notifications.
- **Agentic Payment Workflows**: Build autonomous AI agents that manage end-to-end payment operations -- from order creation through reconciliation -- with explicit user confirmation for financial changes.
- **Order Tracking and Reconciliation**: Query order details, search transactions by ID, and reconcile payments to verify statuses and resolve disputes.
- **Payment Analytics and Reporting**: Retrieve payment link reports, order summaries, refund details, and merchant success rates over custom date ranges.
- **Customer Support Automation**: Enable support agents or chatbots to look up transactions, check payment statuses, cancel orders, and resend payment notifications.

---

## Remote MCP Server

The Remote MCP Server is hosted and maintained by Pine Labs. Use this approach if you prefer to configure your AI client manually with the remote endpoint instead of using the [npm CLI](#quick-start).

Production uses `https://mcp.pinelabs.com/mcp`; UAT uses `https://pluralai.v2.pinepg.in/mcp`. The examples below use Production. To request the 55-tool developer profile, add `"--header", "X-PineLabs-Tool-Access:developer"` to the proxy's `args` array, alongside valid merchant credentials. Omit that header for the standard Production profile. OAuth connections stay at 13 tools.

### Benefits

- **Zero Setup**: No Python, Docker, or local infrastructure to manage
- **Always Updated**: Automatic updates with the latest payment API features and security patches
- **High Availability**: Hosted on Pine Labs production infrastructure
- **Secure Authentication**: Client credential authentication over HTTPS

If you are connecting to a self-hosted remote deployment instead of the
Pine Labs hosted service, replace the remote URL below with
`<your-mcp-server-url>`.

### Prerequisites

`npx` is required for the stdio proxy examples below. Clients with native HTTP support can connect directly to the endpoint.
Install Node.js (which includes `npm` and `npx`):

#### macOS
```bash
brew install node
```

#### Windows
```bash
choco install nodejs
```

Alternatively, download from [https://nodejs.org/](https://nodejs.org/).

#### Verify Installation
```bash
npx --version
```

### Usage with Cursor

Add the following to your Cursor MCP settings:

```json
{
  "mcpServers": {
    "pinelabs": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://mcp.pinelabs.com/mcp",
        "--header",
        "X-Client-Id:${PINELABS_CLIENT_ID}",
        "--header",
        "X-Client-Secret:${PINELABS_CLIENT_SECRET}"
      ],
      "env": {
        "PINELABS_CLIENT_ID": "<your-client-id>",
        "PINELABS_CLIENT_SECRET": "<your-client-secret>"
      }
    }
  }
}
```

Replace `<your-client-id>` and `<your-client-secret>` with your Pine Labs credentials. See [Authentication](#authentication) for details.

### Usage with Claude Desktop

Add the following to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "pinelabs": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://mcp.pinelabs.com/mcp",
        "--header",
        "X-Client-Id:${PINELABS_CLIENT_ID}",
        "--header",
        "X-Client-Secret:${PINELABS_CLIENT_SECRET}"
      ],
      "env": {
        "PINELABS_CLIENT_ID": "<your-client-id>",
        "PINELABS_CLIENT_SECRET": "<your-client-secret>"
      }
    }
  }
}
```

Replace `<your-client-id>` and `<your-client-secret>` with your Pine Labs credentials.

- Configure MCP servers in Claude Desktop: [MCP Quickstart Guide](https://modelcontextprotocol.io/quickstart/user)
- Install Claude Desktop: [Download](https://claude.ai/download)

### Usage with VS Code

Add the following to your VS Code settings (JSON):

```json
{
  "mcp": {
    "inputs": [
      {
        "type": "promptString",
        "id": "pinelabs_client_id",
        "description": "Pine Labs Client ID"
      },
      {
        "type": "promptString",
        "id": "pinelabs_client_secret",
        "description": "Pine Labs Client Secret",
        "password": true
      }
    ],
    "servers": {
      "pinelabs": {
        "command": "npx",
        "args": [
          "mcp-remote",
          "https://mcp.pinelabs.com/mcp",
          "--header",
          "X-Client-Id:${PINELABS_CLIENT_ID}",
          "--header",
          "X-Client-Secret:${PINELABS_CLIENT_SECRET}"
        ],
        "env": {
          "PINELABS_CLIENT_ID": "${input:pinelabs_client_id}",
          "PINELABS_CLIENT_SECRET": "${input:pinelabs_client_secret}"
        }
      }
    }
  }
}
```

Learn more about MCP servers in VS Code's [agent mode documentation](https://code.visualstudio.com/docs/copilot/chat/mcp-servers).

---

## Authentication

The MCP server authenticates using **Client ID** and **Client Secret** credentials issued by Pine Labs.

> **Note:** Supply local credentials through environment variables so secrets stay out of command arguments and shell history. The remote server receives credentials as HTTP headers. The `configure` and `setup` commands save credential-bearing local files; keep those files private.

---

## Local MCP Server

Deploy the MCP server on your own infrastructure for full control over the runtime environment. This standalone Python server has its own tool inventory (see [Standalone Tool Inventory](#standalone-tool-inventory)); it does not inherit the hosted 13/55 profiles or use `PINELABS_TOOL_ACCESS`.

### Prerequisites

- Python 3.12+
- Docker (optional, for containerized deployment)
- Git

### Install on Windows (Chocolatey)

> **Compatibility:** The stdio examples below require a matching standalone CLI release. PyPI `0.1.2`, installed by this wrapper, runs HTTP instead; use the [hosted npm client](#quick-start) or [Docker](#using-public-docker-image-recommended) for stdio until the Python package is aligned.

The fastest way to get the MCP server on a Windows machine is via [Chocolatey](https://chocolatey.org/). The package is a thin wrapper that installs Python 3.10+ as a dependency and then installs `pinelabs-mcp-server` from PyPI, registering a `pinelabs-mcp` shim on `PATH`.

```powershell
choco install pinelabs-mcp
```

Verify the install:

```powershell
pinelabs-mcp --help
```

Run the server over stdio:

```powershell
# Supply PINELABS_CLIENT_ID and PINELABS_CLIENT_SECRET through your process environment.
pinelabs-mcp stdio --env uat
```

#### MCP client configuration (Claude Desktop / Cursor / VS Code)

After `choco install`, point your MCP client at the `pinelabs-mcp` shim:

```json
{
  "mcpServers": {
    "pinelabs": {
      "command": "pinelabs-mcp",
      "args": ["stdio", "--env", "uat"],
      "env": {
        "PINELABS_CLIENT_ID": "<your-client-id>",
        "PINELABS_CLIENT_SECRET": "<your-client-secret>"
      }
    }
  }
}
```

To uninstall:

```powershell
choco uninstall pinelabs-mcp
```

### Using Public Docker Image (Recommended)

Use the official Pine Labs Docker image directly. No build step required.

> **Note:** To pin a specific version, replace `pinelabs/mcp:latest` with `pinelabs/mcp:<version-tag>` (e.g., `pinelabs/mcp:v1.0.0`) in the configurations below.

#### Usage with Claude Desktop

Add the following to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "pinelabs": {
      "command": "docker",
      "args": [
        "run",
        "--rm",
        "-i",
        "-e",
        "PINELABS_CLIENT_ID",
        "-e",
        "PINELABS_CLIENT_SECRET",
        "-e",
        "PINELABS_ENV",
        "pinelabs/mcp:latest"
      ],
      "env": {
        "PINELABS_CLIENT_ID": "<your-client-id>",
        "PINELABS_CLIENT_SECRET": "<your-client-secret>",
        "PINELABS_ENV": "prod"
      }
    }
  }
}
```

Replace `<your-client-id>` and `<your-client-secret>` with your Pine Labs credentials.

- Configure MCP servers in Claude Desktop: [MCP Quickstart Guide](https://modelcontextprotocol.io/quickstart/user)
- Install Claude Desktop: [Download](https://claude.ai/download)

#### Usage with VS Code

Add the following to your VS Code settings (JSON):

```json
{
  "mcp": {
    "inputs": [
      {
        "type": "promptString",
        "id": "pinelabs_client_id",
        "description": "Pine Labs Client ID"
      },
      {
        "type": "promptString",
        "id": "pinelabs_client_secret",
        "description": "Pine Labs Client Secret",
        "password": true
      }
    ],
    "servers": {
      "pinelabs": {
        "command": "docker",
        "args": [
          "run",
          "--rm",
          "-i",
          "-e",
          "PINELABS_CLIENT_ID",
          "-e",
          "PINELABS_CLIENT_SECRET",
          "-e",
          "PINELABS_ENV=prod",
          "pinelabs/mcp:latest"
        ],
        "env": {
          "PINELABS_CLIENT_ID": "${input:pinelabs_client_id}",
          "PINELABS_CLIENT_SECRET": "${input:pinelabs_client_secret}"
        }
      }
    }
  }
}
```

Learn more about MCP servers in VS Code's [agent mode documentation](https://code.visualstudio.com/docs/copilot/chat/mcp-servers).

#### Usage with Cursor

```json
{
  "mcpServers": {
    "pinelabs": {
      "command": "docker",
      "args": [
        "run",
        "--rm",
        "-i",
        "-e",
        "PINELABS_CLIENT_ID",
        "-e",
        "PINELABS_CLIENT_SECRET",
        "-e",
        "PINELABS_ENV=prod",
        "pinelabs/mcp:latest"
      ],
      "env": {
        "PINELABS_CLIENT_ID": "<your-client-id>",
        "PINELABS_CLIENT_SECRET": "<your-client-secret>"
      }
    }
  }
}
```

Replace `<your-client-id>` and `<your-client-secret>` with your Pine Labs credentials.

### Build from Docker (Alternative)

Clone the repository and build the Docker image locally:

```bash
git clone https://github.com/plural-pinelabs/pinelabs-online-mcp.git
cd pinelabs-online-mcp
docker build -t pinelabs-mcp-server:latest .
```

Once built, replace `pinelabs/mcp:latest` with `pinelabs-mcp-server:latest` in the configurations above.

### Build from Source

Run the server directly from source without Docker:

```bash
# Clone the repository
git clone https://github.com/plural-pinelabs/pinelabs-online-mcp.git
cd pinelabs-online-mcp

# Create and activate a virtual environment
python -m venv .venv
source .venv/bin/activate      # macOS/Linux
# .venv\Scripts\activate       # Windows

# Install dependencies
pip install -r requirements.txt

# Supply PINELABS_CLIENT_ID and PINELABS_CLIENT_SECRET through your process environment.
# Run the server (stdio mode)
python -m cli.pinelabs_mcp_server.main stdio --env prod
```

Once running, configure your MCP client to connect to the local process. Example for VS Code:

```json
{
  "mcp": {
    "servers": {
      "pinelabs": {
        "command": "python",
        "args": [
          "-m",
          "cli.pinelabs_mcp_server.main",
          "stdio"
        ],
        "env": {
          "PINELABS_CLIENT_ID": "<your-client-id>",
          "PINELABS_CLIENT_SECRET": "<your-client-secret>",
          "PINELABS_ENV": "prod"
        }
      }
    }
  }
}
```

---

## Configuration

### Environment Variables

| Variable | Required | Default | Description |
|:---------|:---------|:--------|:------------|
| `PINELABS_CLIENT_ID` | Yes | -- | Pine Labs client ID for API authentication |
| `PINELABS_CLIENT_SECRET` | Yes | -- | Pine Labs client secret for API authentication |
| `PINELABS_ENV` | No | `uat` | Target environment: `uat` or `prod` |
| `LOG_LEVEL` | No | `INFO` | Log verbosity: `DEBUG`, `INFO`, `WARNING`, `ERROR` |
| `LOG_FILE` | No | stderr | Path to log output file |
| `PINELABS_TOOL_ACCESS` | No | `standard` | npm proxy only: `standard` or `developer`; requires the updated npm release and hosted server |

`LOG_LEVEL` and `LOG_FILE` apply to the standalone Python server. Its toolset options are CLI flags; it does not read `READ_ONLY` or `TOOLSETS` environment variables.

### Command Line Flags

```
python -m cli.pinelabs_mcp_server.main <transport> [options]

Transports:
  stdio                 Standard I/O transport (for MCP clients)
  http                  HTTP transport (for web-based access)

Options:
  --client-id           Pine Labs client ID
  --client-secret       Pine Labs client secret
  --env                 Environment: uat, prod (default: uat)
  --log-file            Path to log file
  --log-level           Log level: DEBUG, INFO, WARNING, ERROR
  --read-only           Expose only approved read tools; reject action tool calls
  --toolsets            Comma-separated list of toolsets to enable

HTTP-only options:
  --host                Host to bind to (default: 0.0.0.0)
  --port                Port to listen on (default: 8000)
```

---

## Debugging the Server

Use the `--log-level DEBUG` flag and optionally `--log-file` to write detailed logs for troubleshooting:

```bash
# Supply credentials through your process environment.
python -m cli.pinelabs_mcp_server.main stdio \
  --log-level DEBUG --log-file ./debug.log
```

---

## FAQ

**Q: Do I need to provide amounts in paisa?**
A: Follow each tool's schema. Fields such as `amount_value` use integer paise: `50000` represents INR 500. Do not assume `500` means INR 500.

**Q: What environments are supported?**
A: The server supports `uat` (default) and `prod` environments. Set via `PINELABS_ENV` or `--env`.

**Q: Can I restrict which tools are available?**
A: Hosted standard Production and OAuth connections receive 13 read-only tools; direct merchant connections can explicitly request the 55-tool developer profile. For the standalone Python server, use `--toolsets` to select groups (e.g., `--toolsets payment_links,orders`). Add `--read-only` to expose only approved read tools within those groups and reject action tool calls. Without `--toolsets`, read-only mode exposes all 29 approved standalone read tools; this is separate from the hosted 13-tool profile. Newly added tools remain unavailable in read-only mode until explicitly approved in `READ_ONLY_TOOLS` in `pkg/pinelabs/tools.py`.

**Q: Where can I find the full API reference?**
A: Visit the [Pine Labs Developer Documentation](https://developer.pinelabsonline.com/docs/mcp-server-overview) for the complete API reference.

---

## Keywords

Pine Labs, Pine Labs Online, Plural, Plural Online, payment gateway, online payment gateway, checkout gateway, payment checkout, online checkout, hosted checkout, payment page, payments, online payments, digital payments, payment processing, accept payments, collect payments, payment integration, gateway integration, payments API, payment API, checkout API, gateway API, UPI, cards, credit card, debit card, netbanking, wallet, EMI, cardless EMI, subscriptions, recurring payments, orders, order payments, create payment, initiate payment, process payment, payment links, MCP server, Model Context Protocol, AI payment automation, agentic payments, QR code payments, payment orchestration, merchant API, transaction reporting, fintech, SDK

---

## License

This project is licensed under the Apache 2.0 license. See [LICENSE](./LICENSE) for the full terms.
