"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const { loadStoredConfig, saveConfig, getConfigDir, getConfigPath, _setConfigDir } = require("../src/config-store.js");

describe("config-store", () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pinelabs-mcp-test-"));
    _setConfigDir(tmpDir);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    _setConfigDir(null);
  });

  it("returns null when config file does not exist", () => {
    const config = loadStoredConfig();
    assert.equal(config, null);
  });

  it("saves and loads config", () => {
    const data = {
      client_id: "test-id",
      client_secret: "test-secret",
      environment: "uat",
    };
    saveConfig(data);

    const loaded = loadStoredConfig();
    assert.deepEqual(loaded, data);
  });

  it("creates config directory if it does not exist", () => {
    const nestedDir = path.join(tmpDir, "nested", "dir");
    _setConfigDir(nestedDir);

    saveConfig({ client_id: "test", client_secret: "test", environment: "prod" });

    assert.ok(fs.existsSync(nestedDir));
    assert.ok(fs.existsSync(path.join(nestedDir, "config.json")));
  });

  it("overwrites existing config", () => {
    saveConfig({ client_id: "old", client_secret: "old", environment: "prod" });
    saveConfig({ client_id: "new", client_secret: "new", environment: "uat" });

    const loaded = loadStoredConfig();
    assert.equal(loaded.client_id, "new");
    assert.equal(loaded.environment, "uat");
  });

  it("returns null for invalid JSON in config file", () => {
    fs.writeFileSync(path.join(tmpDir, "config.json"), "not json");
    const config = loadStoredConfig();
    assert.equal(config, null);
  });

  it("getConfigDir returns the expected directory", () => {
    _setConfigDir(null);
    const dir = getConfigDir();
    assert.ok(dir.endsWith(".pinelabs-mcp"));
  });

  it("getConfigPath returns path ending in config.json", () => {
    const configPath = getConfigPath();
    assert.ok(configPath.endsWith("config.json"));
  });

  it("restricts an existing credential file before overwriting it", { skip: process.platform === "win32" }, () => {
    fs.writeFileSync(getConfigPath(), "{}", { mode: 0o644 });
    saveConfig({ client_id: "dummy-id", client_secret: "dummy-secret" });
    assert.equal(fs.statSync(getConfigPath()).mode & 0o777, 0o600);
  });
});
