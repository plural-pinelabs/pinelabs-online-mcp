"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { _setConfigDir, saveConfig } = require("../src/config-store.js");

const { testConnection } = require("../src/commands/test.js");

describe("test command", () => {
  let tmpDir;
  let exitCode;
  const origExit = process.exit;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pinelabs-mcp-test-"));
    _setConfigDir(tmpDir);
    exitCode = null;
    process.exit = (code) => { exitCode = code; };
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    _setConfigDir(null);
    process.exit = origExit;
  });

  it("exits with 1 when no config found", async () => {
    await testConnection();
    assert.equal(exitCode, 1);
  });

  it("exits with 1 when config has no client_id", async () => {
    saveConfig({ client_secret: "test", environment: "uat" });
    await testConnection();
    assert.equal(exitCode, 1);
  });
});
