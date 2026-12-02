"use strict";

/**
 * Persistent configuration store for pinelabs-mcp.
 *
 * Stores credentials and settings in ~/.pinelabs-mcp/config.json.
 * Provides read/write with automatic directory creation and
 * file permission hardening on Unix systems.
 */

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const CONFIG_DIR_NAME = ".pinelabs-mcp";
const CONFIG_FILE_NAME = "config.json";

let _configDirOverride = null;

function _setConfigDir(dir) {
  _configDirOverride = dir;
}

function getConfigDir() {
  if (_configDirOverride) return _configDirOverride;
  if (process.env.PINELABS_MCP_CONFIG_DIR) return process.env.PINELABS_MCP_CONFIG_DIR;
  return path.join(os.homedir(), CONFIG_DIR_NAME);
}

function getConfigPath() {
  return path.join(getConfigDir(), CONFIG_FILE_NAME);
}

function loadStoredConfig() {
  const configPath = getConfigPath();
  try {
    const raw = fs.readFileSync(configPath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveConfig(data) {
  const dir = getConfigDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

  const configPath = getConfigPath();
  const content = JSON.stringify(data, null, 2) + "\n";
  if (fs.existsSync(configPath)) fs.chmodSync(configPath, 0o600);
  fs.writeFileSync(configPath, content, { mode: 0o600 });
}

module.exports = { loadStoredConfig, saveConfig, getConfigDir, getConfigPath, _setConfigDir };
