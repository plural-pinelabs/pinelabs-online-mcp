"use strict";

const https = require("node:https");
const http = require("node:http");
const { loadStoredConfig, getConfigPath } = require("../config-store.js");
const { ENDPOINTS, validateEndpointUrl } = require("../config.js");

function log(message) {
  process.stderr.write(`${message}\n`);
}

function maskId(id) {
  if (!id) return "(not set)";
  if (id.length > 4) return id.substring(0, 4) + "***";
  return id.substring(0, 1) + "***";
}

function resolveEndpoint(config) {
  if (config.endpoint) return config.endpoint;
  const env = config.environment || "uat";
  return ENDPOINTS[env] || ENDPOINTS.uat;
}

function probeEndpoint(endpoint, clientId, clientSecret) {
  validateEndpointUrl(endpoint);
  return new Promise((resolve) => {
    const healthUrl = endpoint.replace(/\/mcp\/?$/, "/health");
    const url = new URL(healthUrl);
    const client = url.protocol === "https:" ? https : http;

    const req = client.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: url.pathname,
        method: "GET",
        headers: {
          "X-Client-Id": clientId,
          "X-Client-Secret": clientSecret,
        },
        timeout: 10000,
      },
      (res) => {
        res.resume();
        resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 400 });
      }
    );

    req.on("error", () => resolve({ status: 0, ok: false }));
    req.on("timeout", () => {
      req.destroy();
      resolve({ status: 0, ok: false });
    });
    req.end();
  });
}

async function testConnection() {
  log("\n  Pine Labs MCP Connection Test");
  log("  ─────────────────────────────");

  const configPath = getConfigPath();
  const config = loadStoredConfig();

  if (!config) {
    log(`  Config file:  ${configPath} (not found)`);
    log("\n  No configuration found. Run `pinelabs-mcp configure` first.\n");
    process.exit(1);
    return;
  }

  log(`  Config file:  ${configPath}`);

  if (!config.client_id) {
    log("  Client ID:    (not set)");
    log("\n  Client ID is missing. Run `pinelabs-mcp configure` to set it.\n");
    process.exit(1);
    return;
  }

  log(`  Client ID:    ${maskId(config.client_id)}`);

  if (!config.client_secret) {
    log("  Client Secret: (not set)");
    log("\n  Client Secret is missing. Run `pinelabs-mcp configure` to set it.\n");
    process.exit(1);
    return;
  }

  const endpoint = resolveEndpoint(config);
  log(`  Environment:  ${config.environment || "uat"}`);
  log(`  Endpoint:     ${endpoint}`);

  log("\n  Testing connectivity...");

  const result = await probeEndpoint(endpoint, config.client_id, config.client_secret);

  if (result.ok) {
    log(`  Server reachable:    (HTTP ${result.status})`);
    log("\n  Server is reachable. Connect your MCP client to verify authentication and tool access.\n");
  } else if (result.status === 401 || result.status === 403) {
    log("  Server reachable:    yes");
    log(`  Authentication:      failed (HTTP ${result.status})`);
    log("\n  Authentication failed. Verify your Client ID and Secret.\n");
    process.exit(1);
  } else if (result.status > 0) {
    log("  Server reachable:    yes");
    log(`  Server response:     HTTP ${result.status}`);
    log("\n  Server is reachable but returned an unexpected status.\n");
    process.exit(1);
  } else {
    log("  Server reachable:    no");
    log(`\n  Cannot reach ${endpoint}`);
    log("  Check your network connection and try again.\n");
    process.exit(1);
  }
}

module.exports = { testConnection };
