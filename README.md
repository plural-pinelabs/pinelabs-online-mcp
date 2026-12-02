# Pine Labs Payment Gateway MCP Server (Official)

<!-- mcp-name: io.github.plural-pinelabs/pinelabs-online-mcp -->

[![npm package](https://img.shields.io/npm/v/pinelabs-mcp.svg)](https://www.npmjs.com/package/pinelabs-mcp)

Connect AI assistants and developer tools to Pine Labs payment APIs. The hosted service offers **13 read-only tools by default in Production** and **55 tools with explicit developer access**, subject to valid merchant credentials and API permissions. ChatGPT and Claude connections authenticated through OAuth receive the 13 read-only tools in both environments.

[Documentation](https://www.pinelabs.com/docs/online-payments/ai/mcp-server) | [Tools](#tools) | [VS Code configuration](#vs-code-with-npx) | [Standalone server](#standalone-python-server)

## Connection profiles

| Connection | Production | UAT |
|:-----------|:-----------|:----|
| ChatGPT / Claude using OAuth | 13 read-only tools | 13 read-only tools |
| Direct merchant credentials, standard profile | 13 read-only tools | 39 tools; 55 when legacy read aliases are enabled on the server |
| Direct merchant credentials, developer profile | 55 tools | 55 tools |

The 55-tool profile includes 16 compatibility aliases, so it does not represent 55 distinct payment operations. Counts describe the hosted server's full configured catalog; server tier or tool filters can reduce them. UAT and Production credentials are separate: use credentials issued for the selected environment.

Developer access requires the `X-PineLabs-Tool-Access: developer` HTTP header, or `PINELABS_TOOL_ACCESS=developer` with the npm client. It does not grant API permissions or expand an OAuth session. It enables supported write operations for an authenticated merchant; obtain user confirmation before refunds, cancellations, debits, or other financial changes.

## Tools

These are the **13 default Production tools**, also available to OAuth connections in UAT. The hosted server's `tools/list` response is authoritative.

| Tool | Description |
|:-----|:------------|
| `get_payment_link` | Retrieve payment-link details by a supported identifier or query. |
| `get_order_details` | Retrieve order, payment, or refund details using the supported lookup or report options. |
| `search_transaction` | Look up a transaction. |
| `get_bin_details` | Retrieve BIN information. |
| `get_settlement` | Retrieve settlement details or search settlements. |
| `get_plans` | Retrieve subscription plans. |
| `get_subscriptions` | Retrieve subscriptions. |
| `get_presentation` | Retrieve subscription presentation details. |
| `get_merchant_success_rate` | Retrieve merchant payment success-rate analytics. |
| `get_api_documentation` | Retrieve documentation for a Pine Labs API. |
| `list_plural_apis` | List supported Pine Labs APIs and descriptions. |
| `detect_stack` | Identify a project's technology stack for integration guidance. |
| `integrate_pinelabs_checkout` | Generate checkout integration guidance and code examples. |

## Developer tools

The developer profile adds supported payment-link, order, subscription, UPI, refund, and notification operations and compatibility aliases. Discover the exact names and input schemas through `tools/list` after authentication. Sensitive card-payment, OTP-submission, password-reset, payout-creation, and payout-read tools are excluded from the hosted profiles.

Use the standard profile for reporting, transaction lookup, settlement reconciliation, and integration guidance. Use the developer profile for merchant-authorized integration and payment operations. The npm package is a **proxy**: the selected remote server supplies and enforces the tool inventory.

## Hosted endpoints

| Environment | MCP endpoint |
|:------------|:-------------|
| Production | `https://mcp.pinelabs.com/mcp` |
| UAT | `https://pluralai.v2.pinepg.in/mcp` |

ChatGPT and Claude OAuth connectors use the hosted endpoint and interactive sign-in. A Claude Desktop stdio configuration using merchant credentials follows the direct-credentials profiles instead.

## VS Code with npx

Requires Node.js 22+ and merchant credentials for the selected environment. The npm client defaults to **UAT**; set `PINELABS_ENV` explicitly for Production.

The examples below target **`pinelabs-mcp@1.0.7`**, prepared in this repository. Publish that npm release and deploy the matching hosted-server changes before using them. Version 1.0.6 does not forward the developer-access flag.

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

### Native HTTP alternative

VS Code can connect directly without npm. Reuse the `inputs` above and replace the server entry with:

```json
{
  "type": "http",
  "url": "https://mcp.pinelabs.com/mcp",
  "headers": {
    "X-Client-Id": "${input:pinelabs-prod-client-id}",
    "X-Client-Secret": "${input:pinelabs-prod-client-secret}",
    "X-PineLabs-Tool-Access": "developer"
  }
}
```

Omit the developer header for the standard profile. [VS Code MCP configuration reference](https://code.visualstudio.com/docs/copilot/customization/mcp-servers).

## Other stdio clients

For clients using `mcpServers`, including Cursor and Claude Desktop, supply credentials through the client's secret storage or process environment. If the client inherits those environment variables, the configuration is:

```json
{
  "mcpServers": {
    "pinelabs-prod": {
      "command": "npx",
      "args": ["-y", "pinelabs-mcp@1.0.7", "start"],
      "env": {
        "PINELABS_ENV": "prod",
        "PINELABS_TOOL_ACCESS": "standard"
      }
    }
  }
}
```

Set `PINELABS_CLIENT_ID` and `PINELABS_CLIENT_SECRET` in the launched process's environment. GUI applications may need their own environment configuration. Do not put secrets in command arguments or commit them to source control.

## npm configuration

| Variable | Default | Purpose |
|:---------|:--------|:--------|
| `PINELABS_CLIENT_ID` | Required | Merchant Client ID for the selected environment. |
| `PINELABS_CLIENT_SECRET` | Required | Merchant Client Secret for the selected environment. |
| `PINELABS_ENV` | `uat` | `uat` or `prod`. |
| `PINELABS_TOOL_ACCESS` | `standard` | `standard` or `developer`; the server enforces access. |
| `PINELABS_MCP_ENDPOINT` | Selected environment's endpoint | Explicit override for a trusted server; HTTPS required except on loopback. Credentials are sent to this endpoint. |

Environment variables take precedence over credentials saved by `configure`. Saved credentials are local plaintext protected by file permissions on Unix; use client-managed secret inputs where available.

The CLI also supports `configure`, `setup <client>`, `status`, and `test`. `setup` writes credential-bearing client configuration; keep it private. `test` checks server reachability and does not establish successful MCP authentication or tool access. See the [npm client source and development instructions](https://github.com/plural-pinelabs/pinelabs-online-mcp/tree/main/npm-package).

## Standalone Python server

The Python code, PyPI package `pinelabs-mcp-server`, Chocolatey wrapper, and Docker image in this repository run a **separate local server**. They call payment APIs directly and have their own tool names and registration rules. They do not inherit the hosted service's OAuth or 13/55 tool profiles, and `PINELABS_TOOL_ACCESS` does not configure them. Use the hosted service or npm proxy for the profiles documented above.

For local development, with Python 3.10+:

```bash
git clone https://github.com/plural-pinelabs/pinelabs-online-mcp.git
cd pinelabs-online-mcp
python -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[dev]'
python -m cli.pinelabs_mcp_server.main stdio --env uat
```

Supply `PINELABS_CLIENT_ID` and `PINELABS_CLIENT_SECRET` securely through the process environment. Use `--toolsets payment_links,orders` to select local tool groups. The existing local `--read-only` option only skips write-only groups; mixed groups still contain writes, so it must not be used as an authorization boundary. `READ_ONLY` and `TOOLSETS` environment variables are not supported by this local CLI.

For the local inventory, see [tool registration](https://github.com/plural-pinelabs/pinelabs-online-mcp/blob/main/pkg/pinelabs/tools.py), or inspect that server's `tools/list` response. Development checks:

```bash
python -m pytest tests/
python -m ruff check .
cd npm-package
npm ci
npm test
```

## FAQ

**Can an onboarded developer use Production credentials for all developer tools?**

Yes, with direct merchant authentication and the developer profile, once the matching server release is deployed. Credentials must be valid for Production, and underlying product/API permissions still apply. An OAuth connection stays at 13 tools.

**Why did a direct VS Code UAT connection show 55 tools without the flag?**

Direct UAT connections can expose legacy read aliases when enabled on the server. The developer flag makes the broader profile explicit and is required for it in Production.

**Does npm load tools from this GitHub README?**

No. `npx` downloads the published npm package, which proxies the selected hosted endpoint. GitHub README changes alone do not update the npm package README or publish a release. Some discovery sites use repository documentation; the Official MCP Registry uses separately published `server.json` metadata.

**Are payment amounts always in rupees?**

Follow each tool's schema. Fields such as `amount_value` use integer paise: `50000` represents INR 500. Do not assume `500` means INR 500.

## Release and registry updates

This repository prepares npm version **1.0.7** and Official MCP Registry metadata version **0.1.4**. Neither is published by editing these files. Before publication:

1. Confirm the hosted release is deployed to the target environment and verify authenticated `tools/list` for the standard, developer, and OAuth profiles.
2. Run the npm tests, dependency audit, and package dry run in `npm-package/`; publish `pinelabs-mcp@1.0.7` from that directory after review.
3. Verify the published package, its README, and `mcpName`, then validate and publish `server.json`. Its npm reference must exist before registry publication. The older standalone PyPI and mutable Docker entries are omitted from this hosted-service listing.
4. Request a refresh of MCP.so and other README-based listings. Update the Pine Labs blogs and DevX reference with the same connection profiles and the 13-tool default inventory.

## License

Apache 2.0. See [LICENSE](https://github.com/plural-pinelabs/pinelabs-online-mcp/blob/main/LICENSE).
