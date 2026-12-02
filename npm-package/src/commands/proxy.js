"use strict";

const { spawn } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { loadConfig } = require("../config.js");

function log(message) {
  process.stderr.write(`[pinelabs-mcp] ${message}\n`);
}

function startProxy() {
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    process.stderr.write(err.message + "\n");
    process.exit(1);
    return;
  }

  const { clientId, clientSecret, endpoint, toolAccess } = config;

  const maskedId =
    clientId.length > 4
      ? clientId.substring(0, 4) + "***"
      : clientId.substring(0, 1) + "***";

  log(`Pine Labs MCP Client v${require("../../package.json").version}`);
  log(`Endpoint: ${endpoint}`);
  log(`Client ID: ${maskedId}`);
  log(`Transport: stdio <-> streamable-http`);

  const mcpRemoteBin = require.resolve("mcp-remote/dist/proxy.js");

  // SECURITY: Do NOT place merchant credentials in spawn argv — process arguments are
  // visible to other local users/processes via `ps`, /proc, monitoring agents,
  // and crash dumps. Instead we:
  //   1. Pass the secret to the child via a dedicated env var.
  //   2. Use `node -e <bootstrap>` so the OS-visible command line never
  //      contains the secret.
  //   3. The bootstrap reads the secret from env, deletes it from
  //      `process.env`, rebuilds `process.argv`, then loads mcp-remote
  //      in-process via import() (no further child spawn).
  const proxyArgs = [
    endpoint,
    "--transport",
    "http-first",
  ];

  if (toolAccess === "developer") {
    proxyArgs.push("--header", "X-PineLabs-Tool-Access:developer");
  }

  const SECRET_ENV_VAR = "PINELABS_MCP_CLIENT_SECRET_INTERNAL";
  const ID_ENV_VAR = "PINELABS_MCP_CLIENT_ID_INTERNAL";
  const bootstrap = `
    const secret = process.env[${JSON.stringify(SECRET_ENV_VAR)}];
    const clientId = process.env[${JSON.stringify(ID_ENV_VAR)}];
    if (!secret || !clientId) {
      process.stderr.write("[pinelabs-mcp] Missing credentials in child process environment\\n");
      process.exit(1);
    }
    delete process.env[${JSON.stringify(SECRET_ENV_VAR)}];
    delete process.env[${JSON.stringify(ID_ENV_VAR)}];
    delete process.env.PINELABS_CLIENT_SECRET;
    delete process.env.PINELABS_CLIENT_ID;
    process.argv = [
      process.execPath,
      ${JSON.stringify(mcpRemoteBin)},
      ...${JSON.stringify(proxyArgs)},
      "--header",
      "X-Client-Id:" + clientId,
      "--header",
      "X-Client-Secret:" + secret,
    ];
    import(${JSON.stringify(pathToFileURL(mcpRemoteBin).href)}).catch(() => {
      process.stderr.write("[pinelabs-mcp] Unable to load the MCP transport\\n");
      process.exit(1);
    });
  `;

  const child = spawn(process.execPath, ["-e", bootstrap], {
    stdio: ["pipe", "pipe", "pipe"],
    env: {
      ...process.env,
      [SECRET_ENV_VAR]: clientSecret,
      [ID_ENV_VAR]: clientId,
    },
  });

  process.stdin.pipe(child.stdin);
  child.stdout.pipe(process.stdout);
  child.stderr.pipe(process.stderr);

  child.on("exit", (code, signal) => {
    if (signal) {
      log(`mcp-remote terminated by signal: ${signal}`);
      process.exit(1);
    }
    process.exit(code || 0);
  });

  child.on("error", (err) => {
    log(`Failed to start mcp-remote: ${err.message}`);
    process.exit(1);
  });

  const signals = ["SIGINT", "SIGTERM", "SIGHUP"];
  for (const sig of signals) {
    process.on(sig, () => {
      child.kill(sig);
    });
  }

  process.stdin.on("end", () => {
    child.kill("SIGTERM");
  });
}

module.exports = { startProxy };
