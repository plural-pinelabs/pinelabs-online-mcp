"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { _setConfigDir, loadStoredConfig } = require("../src/config-store.js");

const { configure } = require("../src/commands/configure.js");

describe("configure command (flag mode)", () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pinelabs-mcp-test-"));
    _setConfigDir(tmpDir);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    _setConfigDir(null);
  });

  it("saves config from flags", async () => {
    await configure({
      "client-id": "test-id",
      "client-secret": "test-secret",
      env: "uat",
    });

    const config = loadStoredConfig();
    assert.equal(config.client_id, "test-id");
    assert.equal(config.client_secret, "test-secret");
    assert.equal(config.environment, "uat");
  });

  it("defaults environment to uat", async () => {
    await configure({
      "client-id": "test-id",
      "client-secret": "test-secret",
    });

    const config = loadStoredConfig();
    assert.equal(config.environment, "uat");
  });

  it("exits with error when client-id is missing in flag mode", async () => {
    let exitCode = null;
    const origExit = process.exit;
    process.exit = (code) => { exitCode = code; };

    await configure({ "client-secret": "test-secret" });

    process.exit = origExit;
    assert.equal(exitCode, 1);
  });

  it("exits with error when client-secret is missing in flag mode", async () => {
    let exitCode = null;
    const origExit = process.exit;
    process.exit = (code) => { exitCode = code; };

    await configure({ "client-id": "test-id" });

    process.exit = origExit;
    assert.equal(exitCode, 1);
  });

  it("validates environment value", async () => {
    let exitCode = null;
    const origExit = process.exit;
    process.exit = (code) => { exitCode = code; };

    await configure({
      "client-id": "test-id",
      "client-secret": "test-secret",
      env: "staging",
    });

    process.exit = origExit;
    assert.equal(exitCode, 1);
  });
});
