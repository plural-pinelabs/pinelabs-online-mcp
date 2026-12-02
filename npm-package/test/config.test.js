"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const os = require("node:os");
const { loadConfig, ENDPOINTS } = require("../src/config.js");

describe("loadConfig", () => {
  let originalEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    delete process.env.PINELABS_TOOL_ACCESS;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("throws when PINELABS_CLIENT_ID is missing", () => {
    delete process.env.PINELABS_CLIENT_ID;
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.PINELABS_MCP_CONFIG_DIR = path.join(os.tmpdir(), "pinelabs-mcp-nonexistent-" + Date.now());

    assert.throws(() => loadConfig(), /PINELABS_CLIENT_ID/);
  });

  it("throws when PINELABS_CLIENT_SECRET is missing", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    delete process.env.PINELABS_CLIENT_SECRET;
    process.env.PINELABS_MCP_CONFIG_DIR = path.join(os.tmpdir(), "pinelabs-mcp-nonexistent-" + Date.now());

    assert.throws(() => loadConfig(), /PINELABS_CLIENT_SECRET/);
  });

  it("throws when both credentials are missing", () => {
    delete process.env.PINELABS_CLIENT_ID;
    delete process.env.PINELABS_CLIENT_SECRET;
    process.env.PINELABS_MCP_CONFIG_DIR = path.join(os.tmpdir(), "pinelabs-mcp-nonexistent-" + Date.now());

    assert.throws(() => loadConfig(), /PINELABS_CLIENT_ID/);
    assert.throws(() => loadConfig(), /PINELABS_CLIENT_SECRET/);
  });

  it("returns uat endpoint by default", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    delete process.env.PINELABS_ENV;
    delete process.env.PINELABS_MCP_ENDPOINT;

    const config = loadConfig();
    assert.equal(config.endpoint, ENDPOINTS.uat);
    assert.equal(config.clientId, "test-id");
    assert.equal(config.clientSecret, "test-secret");
    assert.equal(config.toolAccess, "standard");
  });

  it("accepts the explicit developer tool profile", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.PINELABS_TOOL_ACCESS = "developer";
    assert.equal(loadConfig().toolAccess, "developer");
  });

  it("rejects unknown tool profiles and header injection", () => {
    for (const value of ["all", "Developer", "developer\r\nAuthorization: injected"]) {
      process.env.PINELABS_TOOL_ACCESS = value;
      assert.throws(() => loadConfig(), /PINELABS_TOOL_ACCESS/);
    }
  });

  it("returns uat endpoint when PINELABS_ENV=uat", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.PINELABS_ENV = "uat";
    delete process.env.PINELABS_MCP_ENDPOINT;

    const config = loadConfig();
    assert.equal(config.endpoint, ENDPOINTS.uat);
  });

  it("uses PINELABS_MCP_ENDPOINT override", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.PINELABS_MCP_ENDPOINT = "https://custom.endpoint/mcp";

    const config = loadConfig();
    assert.equal(config.endpoint, "https://custom.endpoint/mcp");
  });

  it("PINELABS_MCP_ENDPOINT overrides PINELABS_ENV", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.PINELABS_ENV = "uat";
    process.env.PINELABS_MCP_ENDPOINT = "https://custom.endpoint/mcp";

    const config = loadConfig();
    assert.equal(config.endpoint, "https://custom.endpoint/mcp");
  });

  it("rejects unknown environments rather than silently selecting UAT", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.PINELABS_ENV = "staging";
    delete process.env.PINELABS_MCP_ENDPOINT;

    assert.throws(() => loadConfig(), /PINELABS_ENV/);
  });

  it("sets debug=true when DEBUG=true", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.DEBUG = "true";

    const config = loadConfig();
    assert.equal(config.debug, true);
  });

  it("sets debug=false by default", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    delete process.env.DEBUG;

    const config = loadConfig();
    assert.equal(config.debug, false);
  });

  it("rejects http:// endpoint override for non-localhost", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.PINELABS_MCP_ENDPOINT = "http://evil.example.com/mcp";

    assert.throws(() => loadConfig(), /Insecure PINELABS_MCP_ENDPOINT/);
  });

  it("allows http:// endpoint override for localhost", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.PINELABS_MCP_ENDPOINT = "http://localhost:8000/mcp";

    const config = loadConfig();
    assert.equal(config.endpoint, "http://localhost:8000/mcp");
  });

  it("allows http:// endpoint override for 127.0.0.1", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.PINELABS_MCP_ENDPOINT = "http://127.0.0.1:8000/mcp";

    const config = loadConfig();
    assert.equal(config.endpoint, "http://127.0.0.1:8000/mcp");
  });

  it("rejects malformed endpoint URLs", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    process.env.PINELABS_MCP_ENDPOINT = "not-a-url";

    assert.throws(() => loadConfig(), /Invalid PINELABS_MCP_ENDPOINT/);
  });

  it("rejects credential header injection", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "secret\r\nInjected: value";
    assert.throws(() => loadConfig(), /control characters/);
  });

  it("rejects credential-bearing URLs without echoing their contents", () => {
    process.env.PINELABS_CLIENT_ID = "test-id";
    process.env.PINELABS_CLIENT_SECRET = "test-secret";
    for (const endpoint of ["https://user:private-value@example.com/mcp", "https://example.com/mcp?token=private-value", "http://0.0.0.0/mcp"]) {
      process.env.PINELABS_MCP_ENDPOINT = endpoint;
      assert.throws(() => loadConfig(), (err) => !err.message.includes("private-value"));
    }
  });
});
