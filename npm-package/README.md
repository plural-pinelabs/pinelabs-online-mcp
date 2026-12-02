# pinelabs-mcp

Proxy client for the Pine Labs hosted MCP service. The remote server supplies the tools; they are not bundled in this package. The default environment is **UAT**. Select **Production** explicitly with `PINELABS_ENV=prod`.

Version **1.0.7** is prepared here for publication. The matching hosted server release is also required for developer access.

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

## VS Code with npx

Requires Node.js 20.18.1+ and merchant credentials for the selected environment. The npm client defaults to **UAT**; set `PINELABS_ENV` explicitly for Production.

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

## Configuration

| Variable | Default | Purpose |
|:---------|:--------|:--------|
| `PINELABS_CLIENT_ID` | Required | Merchant Client ID for the chosen environment. |
| `PINELABS_CLIENT_SECRET` | Required | Merchant Client Secret for the chosen environment. |
| `PINELABS_ENV` | `uat` | `uat` or `prod`. |
| `PINELABS_TOOL_ACCESS` | `standard` | `standard` or `developer`. |
| `PINELABS_MCP_ENDPOINT` | Environment endpoint | Trusted explicit override; HTTPS required except on loopback. Credentials are sent here. |

Endpoints: Production `https://mcp.pinelabs.com/mcp`; UAT `https://pluralai.v2.pinepg.in/mcp`.

Use your client's secret storage or process environment. Do not place secrets in command arguments or source control. Environment variables override locally saved credentials. `configure` saves credentials in local plaintext with restricted Unix file permissions; `setup` writes credential-bearing client configuration. `test` checks reachability, not successful MCP authentication or tool access.

## CLI

```text
pinelabs-mcp start             Start the stdio proxy (also the default command)
pinelabs-mcp configure         Interactive local credential setup
pinelabs-mcp setup <client>    Configure claude-desktop, cursor, vscode, windsurf, opencode, copilot, or codex
pinelabs-mcp status            Show saved configuration with the secret masked
pinelabs-mcp test              Check server reachability
pinelabs-mcp help              Show command help
```

For manual configurations outside VS Code, use `mcpServers` instead of `servers` where required by the client, and provide credentials through that client's secure configuration.

## Development and release

From `npm-package/`:

```bash
npm ci
npm test
npm audit
npm pack --dry-run
```

Publish this package from `npm-package/` only after review. Publish Official MCP Registry metadata after this npm version exists. README edits alone do not update the npm release or registry listings.

[Full repository documentation and release steps](https://github.com/plural-pinelabs/pinelabs-online-mcp#readme).

## License

Apache 2.0. See [LICENSE](https://github.com/plural-pinelabs/pinelabs-online-mcp/blob/main/LICENSE).
