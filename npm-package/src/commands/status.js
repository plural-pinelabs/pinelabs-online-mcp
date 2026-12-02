"use strict";

const { loadStoredConfig, getConfigPath } = require("../config-store.js");
const { ENDPOINTS } = require("../config.js");

function log(message) {
  process.stderr.write(`${message}\n`);
}

function maskId(id) {
  if (!id) return "(not set)";
  if (id.length > 4) return id.substring(0, 4) + "***";
  return id.substring(0, 1) + "***";
}

function maskSecret(secret) {
  if (!secret) return "(not set)";
  return "••••••••••••••••";
}

function resolveEndpoint(config) {
  if (config.endpoint) return config.endpoint;
  const env = config.environment || "uat";
  return ENDPOINTS[env] || ENDPOINTS.uat;
}

function showStatus() {
  const configPath = getConfigPath();
  const config = loadStoredConfig();

  log("\n  Pine Labs MCP Configuration");
  log("  ───────────────────────────");

  if (!config) {
    log(`  Config file:      ${configPath} (not found)`);
    log("\n  No configuration found. Run `pinelabs-mcp configure` to set up.\n");
    return;
  }

  const endpoint = resolveEndpoint(config);

  log(`  Config file:      ${configPath}`);
  log(`  Client ID:        ${maskId(config.client_id)}`);
  log(`  Client Secret:    ${maskSecret(config.client_secret)}`);
  log(`  Environment:      ${config.environment || "uat"}`);
  log(`  Endpoint:         ${endpoint}`);

  try {
    const version = require("../../package.json").version;
    log(`  Package version:  ${version}`);
  } catch {
    // ignore
  }

  log("");
}

module.exports = { showStatus };
