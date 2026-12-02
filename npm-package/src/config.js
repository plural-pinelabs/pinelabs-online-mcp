"use strict";

/**
 * Configuration module for pinelabs-mcp.
 *
 * Reads credentials and endpoint configuration from environment variables.
 * Validates that required credentials are present and resolves the correct
 * MCP server endpoint based on the environment (prod/uat).
 */

const ENDPOINTS = {
  prod: "https://mcp.pinelabs.com/mcp",
  uat: "https://pluralai.v2.pinepg.in/mcp",
};

const LOCALHOST_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
]);

/**
 * Validate that an endpoint URL is safe to send credentials to.
 *
 * Enforces HTTPS for any non-localhost host so that the X-Client-Id /
 * X-Client-Secret headers are never transmitted in cleartext.
 *
 * @param {string} rawUrl - The endpoint URL to validate.
 * @throws {Error} If the URL is malformed or uses http:// for a non-local host.
 */
function validateEndpointUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(
      "Invalid PINELABS_MCP_ENDPOINT: expected a valid URL.",
    );
  }

  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Invalid PINELABS_MCP_ENDPOINT: credentials, query strings and fragments are not allowed.");
  }

  if (parsed.protocol === "https:") {
    return;
  }

  if (parsed.protocol === "http:" && LOCALHOST_HOSTNAMES.has(parsed.hostname)) {
    return;
  }

  throw new Error(
    "Insecure PINELABS_MCP_ENDPOINT. " +
      "Endpoint must use https:// (http:// is only allowed for localhost). " +
      "Sending credentials over plain HTTP would expose your client secret.",
  );
}

/**
 * Parse and validate configuration from environment variables.
 *
 * @returns {{ clientId: string, clientSecret: string, endpoint: string, debug: boolean }}
 * @throws {Error} If required credentials are missing.
 */
function loadConfig() {
  let clientId = process.env.PINELABS_CLIENT_ID || "";
  let clientSecret = process.env.PINELABS_CLIENT_SECRET || "";
  let env = (process.env.PINELABS_ENV || "").toLowerCase();
  const endpointOverride = process.env.PINELABS_MCP_ENDPOINT || "";
  const toolAccess = process.env.PINELABS_TOOL_ACCESS || "standard";
  if (!["standard", "developer"].includes(toolAccess)) {
    throw new Error("PINELABS_TOOL_ACCESS must be standard or developer.");
  }
  const debug =
    process.env.DEBUG === "true" || process.env.DEBUG === "1" || false;

  // Fall back to stored config file if env vars not set
  if (!clientId || !clientSecret) {
    try {
      const { loadStoredConfig } = require("./config-store.js");
      const stored = loadStoredConfig();
      if (stored) {
        if (!clientId) clientId = stored.client_id || "";
        if (!clientSecret) clientSecret = stored.client_secret || "";
        if (!env) env = (stored.environment || "uat").toLowerCase();
      }
    } catch {
      // config-store not available, skip
    }
  }

  if (!env) env = "uat";

  const errors = [];

  if (!clientId) {
    errors.push("PINELABS_CLIENT_ID environment variable is required.");
  }

  if (!clientSecret) {
    errors.push("PINELABS_CLIENT_SECRET environment variable is required.");
  }

  if (errors.length > 0) {
    const message = [
      "Error: Missing required credentials.\n",
      ...errors.map((e) => `  - ${e}`),
      "",
      "Configure your MCP client with:",
      '  "env": {',
      '    "PINELABS_CLIENT_ID": "your_client_id",',
      '    "PINELABS_CLIENT_SECRET": "your_client_secret"',
      "  }",
      "",
      "Or run: pinelabs-mcp configure",
      "",
      "Get your credentials from the Pine Labs developer portal.",
    ].join("\n");

    throw new Error(message);
  }

  if (!["uat", "prod"].includes(env)) {
    throw new Error("PINELABS_ENV must be uat or prod.");
  }
  if ([clientId, clientSecret].some((value) => typeof value !== "string" || /[\x00-\x1f\x7f]/.test(value))) {
    throw new Error("Client credentials must be strings without control characters.");
  }

  let endpoint;
  if (endpointOverride) {
    endpoint = endpointOverride;
  } else if (env === "prod") {
    endpoint = ENDPOINTS.prod;
  } else if (env === "uat") {
    endpoint = ENDPOINTS.uat;
  } else {
    endpoint = ENDPOINTS.uat;
  }

  validateEndpointUrl(endpoint);

  return { clientId, clientSecret, endpoint, debug, toolAccess };
}

module.exports = { loadConfig, ENDPOINTS, validateEndpointUrl };
