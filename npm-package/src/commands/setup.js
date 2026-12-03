"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { loadStoredConfig } = require("../config-store.js");

const SUPPORTED_CLIENTS = [
  "claude-desktop",
  "cursor",
  "vscode",
  "windsurf",
  "opencode",
  "copilot",
  "codex",
];

function log(message) {
  process.stderr.write(`${message}\n`);
}

function _getClientConfigPath(client) {
  const home = os.homedir();
  const platform = os.platform();

  switch (client) {
    case "claude-desktop":
      if (platform === "darwin") {
        return path.join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json");
      }
      if (platform === "win32") {
        return path.join(process.env.APPDATA || path.join(home, "AppData", "Roaming"), "Claude", "claude_desktop_config.json");
      }
      return path.join(home, ".config", "claude", "claude_desktop_config.json");

    case "cursor":
      return path.join(home, ".cursor", "mcp.json");

    case "vscode":
      return path.join(process.cwd(), ".vscode", "mcp.json");

    case "windsurf":
      return path.join(home, ".codeium", "windsurf", "mcp_config.json");

    case "opencode":
      return path.join(process.cwd(), ".opencode", "config.json");

    case "copilot":
      return path.join(home, ".copilot", "mcp-config.json");

    case "codex":
      return path.join(home, ".codex", "config.toml");

    default:
      return "";
  }
}

/**
 * Resolve the absolute path to bin/cli.js using forward slashes.
 */
function _getLocalCliPath() {
  return path.resolve(__dirname, "..", "..", "bin", "cli.js").replace(/\\/g, "/");
}

function _buildMcpConfig(client, config, options = {}) {
  let serverEntry;

  if (options.local) {
    serverEntry = {
      command: "node",
      args: [_getLocalCliPath()],
      env: {
        PINELABS_CLIENT_ID: config.client_id,
        PINELABS_CLIENT_SECRET: config.client_secret,
      },
    };
  } else {
    serverEntry = {
      command: "npx",
      args: ["-y", "pinelabs-mcp"],
      env: {
        PINELABS_CLIENT_ID: config.client_id,
        PINELABS_CLIENT_SECRET: config.client_secret,
      },
    };
  }

  if (config.environment && config.environment !== "uat") {
    serverEntry.env.PINELABS_ENV = config.environment;
  }

  if (client === "vscode") {
    return { servers: { pinelabs: serverEntry } };
  }

  return { mcpServers: { pinelabs: serverEntry } };
}

/**
 * Build TOML string for Codex CLI config.
 * Codex uses ~/.codex/config.toml with [mcp_servers.<name>] tables.
 */
function _buildCodexToml(config, options = {}) {
  const lines = [];
  lines.push("[mcp_servers.pinelabs]");
  if (options.local) {
    lines.push('command = "node"');
    lines.push(`args = [${JSON.stringify(_getLocalCliPath())}]`);
  } else {
    lines.push('command = "npx"');
    lines.push('args = ["-y", "pinelabs-mcp"]');
  }
  lines.push("");
  lines.push("[mcp_servers.pinelabs.env]");
  lines.push(`PINELABS_CLIENT_ID = ${JSON.stringify(config.client_id)}`);
  lines.push(`PINELABS_CLIENT_SECRET = ${JSON.stringify(config.client_secret)}`);
  if (config.environment && config.environment !== "uat") {
    lines.push(`PINELABS_ENV = "${config.environment}"`);
  }
  lines.push("");
  return lines.join("\n");
}

/**
 * Merge pinelabs MCP server into existing Codex TOML content.
 * If [mcp_servers.pinelabs] already exists, replace the entire section.
 * Otherwise, append the new section at the end.
 */
function _mergeCodexToml(existingToml, newToml) {
  // Match the pinelabs section: from [mcp_servers.pinelabs] to the next
  // top-level section header or end of file
  const sectionPattern = /(^|\n)[ \t]*\[mcp_servers\.pinelabs\][\s\S]*?(?=\n[ \t]*\[(?!mcp_servers\.pinelabs\.)|$)/;
  if (sectionPattern.test(existingToml)) {
    // Replace existing pinelabs section
    return existingToml.replace(sectionPattern, (_match, prefix) => prefix + newToml.trimEnd()).trimEnd() + "\n";
  }
  // Append new section
  const separator = existingToml.endsWith("\n") ? "\n" : "\n\n";
  return existingToml + separator + newToml;
}

function mergeConfig(existing, newConfig, client) {
  const key = client === "vscode" ? "servers" : "mcpServers";
  const merged = { ...existing };
  merged[key] = { ...(existing[key] || {}), ...(newConfig[key] || {}) };
  return merged;
}

async function setup(client, flags) {
  if (!client || !SUPPORTED_CLIENTS.includes(client)) {
    log(`\n  Error: Unknown client '${client || "(none)"}'.`);
    log(`  Supported clients: ${SUPPORTED_CLIENTS.join(", ")}\n`);
    process.exit(1);
    return;
  }

  const storedConfig = loadStoredConfig();
  if (!storedConfig || !storedConfig.client_id || !storedConfig.client_secret) {
    log("\n  Error: No credentials configured.");
    log("  Run `pinelabs-mcp configure` first.\n");
    process.exit(1);
    return;
  }

  // Codex uses TOML format — handle separately
  if (client === "codex") {
    const tomlContent = _buildCodexToml(storedConfig, { local: !!flags.local });

    if (flags.print) {
      process.stdout.write(tomlContent);
      return;
    }

    const configPath = _getClientConfigPath(client);

    let finalContent = tomlContent;
    if (fs.existsSync(configPath)) {
      try {
        const existing = fs.readFileSync(configPath, "utf-8");
        finalContent = _mergeCodexToml(existing, tomlContent);

        const backupPath = configPath + ".bak";
        fs.chmodSync(configPath, 0o600);
        if (fs.existsSync(backupPath)) fs.chmodSync(backupPath, 0o600);
        fs.copyFileSync(configPath, backupPath);
        log(`\n  Backup created: ${backupPath}`);
      } catch {
        throw new Error("Cannot read or back up the existing client configuration; no changes written.");
      }
    }

    const dir = path.dirname(configPath);
    fs.mkdirSync(dir, { recursive: true });

    fs.writeFileSync(configPath, finalContent, { mode: 0o600 });

    log(`\n  Pine Labs MCP configured for ${client}`);
    log(`  Config written to: ${configPath}`);
    log(`\n  Restart ${client} to start using Pine Labs tools.\n`);
    return;
  }

  // All other clients use JSON format
  const mcpConfig = _buildMcpConfig(client, storedConfig, { local: !!flags.local });

  if (flags.print) {
    process.stdout.write(JSON.stringify(mcpConfig, null, 2) + "\n");
    return;
  }

  const configPath = _getClientConfigPath(client);
  if (!configPath) {
    log(`\n  Error: Cannot determine config path for '${client}'.\n`);
    process.exit(1);
    return;
  }

  let finalConfig = mcpConfig;
  if (fs.existsSync(configPath)) {
    try {
      const existing = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      finalConfig = mergeConfig(existing, mcpConfig, client);

      const backupPath = configPath + ".bak";
      fs.chmodSync(configPath, 0o600);
      if (fs.existsSync(backupPath)) fs.chmodSync(backupPath, 0o600);
      fs.copyFileSync(configPath, backupPath);
      log(`\n  Backup created: ${backupPath}`);
    } catch {
      throw new Error("Cannot read or back up the existing client configuration; no changes written.");
    }
  }

  const dir = path.dirname(configPath);
  fs.mkdirSync(dir, { recursive: true });

  fs.writeFileSync(configPath, JSON.stringify(finalConfig, null, 2) + "\n", { mode: 0o600 });

  log(`\n  Pine Labs MCP configured for ${client}`);
  log(`  Config written to: ${configPath}`);
  log(`\n  Restart ${client} to start using Pine Labs tools.\n`);
}

module.exports = { setup, _buildMcpConfig, _buildCodexToml, _mergeCodexToml, _getClientConfigPath, _getLocalCliPath, mergeConfig, SUPPORTED_CLIENTS };
