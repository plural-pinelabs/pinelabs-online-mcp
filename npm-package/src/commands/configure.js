"use strict";

const { saveConfig, getConfigPath } = require("../config-store.js");

const VALID_ENVS = ["prod", "uat"];

function log(message) {
  process.stderr.write(`${message}\n`);
}

async function configure(flags) {
  const hasFlags = flags["client-id"] || flags["client-secret"];

  if (hasFlags) {
    return configureFlagMode(flags);
  }

  return configureInteractive();
}

function configureFlagMode(flags) {
  const clientId = flags["client-id"] || "";
  const clientSecret = flags["client-secret"] || "";
  const env = (flags.env || "uat").toLowerCase();

  if (!clientId) {
    log("\n  Error: --client-id is required.\n");
    log("  Usage: pinelabs-mcp configure --client-id=X --client-secret=Y [--env=uat|prod]\n");
    process.exit(1);
    return;
  }

  if (!clientSecret) {
    log("\n  Error: --client-secret is required.\n");
    log("  Usage: pinelabs-mcp configure --client-id=X --client-secret=Y [--env=uat|prod]\n");
    process.exit(1);
    return;
  }

  if (!VALID_ENVS.includes(env)) {
    log(`\n  Error: Invalid environment '${env}'. Use 'prod' or 'uat'.\n`);
    process.exit(1);
    return;
  }

  saveConfig({
    client_id: clientId,
    client_secret: clientSecret,
    environment: env,
  });

  log(`\n  Configuration saved to ${getConfigPath()}\n`);
  log("  Next: Connect your MCP client to verify authentication and tool access.\n");
}

async function configureInteractive() {
  const { askQuestion } = require("../utils/prompt.js");

  log("\n  Pine Labs MCP - Configuration");
  log("  ─────────────────────────────\n");

  const clientId = await askQuestion("Enter your Pine Labs Client ID");
  if (!clientId) {
    log("\n  Error: Client ID is required.\n");
    process.exit(1);
    return;
  }

  const clientSecret = await askQuestion("Enter your Pine Labs Client Secret", { secret: true });
  if (!clientSecret) {
    log("\n  Error: Client Secret is required.\n");
    process.exit(1);
    return;
  }

  const env = await askQuestion("Environment [uat/prod]", { defaultValue: "uat" });
  const normalizedEnv = env.toLowerCase();

  if (!VALID_ENVS.includes(normalizedEnv)) {
    log(`\n  Error: Invalid environment '${env}'. Use 'prod' or 'uat'.\n`);
    process.exit(1);
    return;
  }

  saveConfig({
    client_id: clientId,
    client_secret: clientSecret,
    environment: normalizedEnv,
  });

  log(`\n  Configuration saved to ${getConfigPath()}\n`);
  log("  Next: Connect your MCP client to verify authentication and tool access.\n");
}

module.exports = { configure };
