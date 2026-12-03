"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { _setConfigDir, saveConfig } = require("../src/config-store.js");

const { setup, _buildMcpConfig, _buildCodexToml, _mergeCodexToml, _getClientConfigPath, _getLocalCliPath, SUPPORTED_CLIENTS } = require("../src/commands/setup.js");

describe("setup command", () => {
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

  it("exits with error for unknown client", async () => {
    saveConfig({ client_id: "test", client_secret: "test", environment: "uat" });
    await setup("unknown-client", {});
    assert.equal(exitCode, 1);
  });

  it("exits with error when no config exists", async () => {
    await setup("cursor", {});
    assert.equal(exitCode, 1);
  });

  it("builds correct MCP config for claude-desktop", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "uat" };
    const result = _buildMcpConfig("claude-desktop", config);

    assert.ok(result.mcpServers);
    assert.ok(result.mcpServers.pinelabs);
    assert.equal(result.mcpServers.pinelabs.command, "npx");
    assert.deepEqual(result.mcpServers.pinelabs.args, ["-y", "pinelabs-mcp"]);
    assert.equal(result.mcpServers.pinelabs.env.PINELABS_CLIENT_ID, "abc");
    assert.equal(result.mcpServers.pinelabs.env.PINELABS_CLIENT_SECRET, "xyz");
    assert.equal(result.mcpServers.pinelabs.env.PINELABS_ENV, undefined);
  });

  it("builds correct MCP config for vscode (uses 'servers' key)", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "uat" };
    const result = _buildMcpConfig("vscode", config);

    assert.ok(result.servers);
    assert.ok(result.servers.pinelabs);
    assert.equal(result.servers.pinelabs.command, "npx");
  });

  it("does not include PINELABS_ENV for uat environment", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "uat" };
    const result = _buildMcpConfig("cursor", config);

    assert.equal(result.mcpServers.pinelabs.env.PINELABS_ENV, undefined);
  });

  it("SUPPORTED_CLIENTS contains expected clients", () => {
    assert.ok(SUPPORTED_CLIENTS.includes("claude-desktop"));
    assert.ok(SUPPORTED_CLIENTS.includes("cursor"));
    assert.ok(SUPPORTED_CLIENTS.includes("vscode"));
    assert.ok(SUPPORTED_CLIENTS.includes("windsurf"));
    assert.ok(SUPPORTED_CLIENTS.includes("opencode"));
    assert.ok(SUPPORTED_CLIENTS.includes("copilot"));
    assert.ok(SUPPORTED_CLIENTS.includes("codex"));
  });

  it("builds correct MCP config for copilot (uses mcpServers key)", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "prod" };
    const result = _buildMcpConfig("copilot", config);

    assert.ok(result.mcpServers);
    assert.ok(result.mcpServers.pinelabs);
    assert.equal(result.mcpServers.pinelabs.command, "npx");
    assert.deepEqual(result.mcpServers.pinelabs.args, ["-y", "pinelabs-mcp"]);
    assert.equal(result.mcpServers.pinelabs.env.PINELABS_CLIENT_ID, "abc");
    assert.equal(result.mcpServers.pinelabs.env.PINELABS_ENV, "prod");
  });

  it("returns correct config path for copilot", () => {
    const configPath = _getClientConfigPath("copilot");
    assert.ok(configPath.endsWith(path.join(".copilot", "mcp-config.json")));
  });

  it("returns correct config path for codex", () => {
    const configPath = _getClientConfigPath("codex");
    assert.ok(configPath.endsWith(path.join(".codex", "config.toml")));
  });

  for (const client of ["vscode", "codex"]) {
    it(`preserves other servers and restricts ${client} files before copying backups`, { skip: process.platform === "win32" }, async (t) => {
      const previousCwd = process.cwd();
      try {
        process.chdir(tmpDir);
        t.mock.method(os, "homedir", () => tmpDir);
        saveConfig({ client_id: "dummy-id", client_secret: "dummy-secret", environment: "prod" });
        const configPath = _getClientConfigPath(client);
        fs.mkdirSync(path.dirname(configPath), { recursive: true });
        const existing = client === "vscode"
          ? JSON.stringify({ servers: { other: { command: "other" } } })
          : '[mcp_servers.other]\ncommand = "other"\n';
        const copyFile = fs.copyFileSync;
        t.mock.method(fs, "copyFileSync", (source, destination) => {
          assert.equal(fs.statSync(source).mode & 0o777, 0o600);
          if (fs.existsSync(destination)) assert.equal(fs.statSync(destination).mode & 0o777, 0o600);
          copyFile(source, destination);
          assert.equal(fs.statSync(destination).mode & 0o777, 0o600);
        });
        for (const existingBackup of [false, true]) {
          fs.writeFileSync(configPath, existing);
          fs.chmodSync(configPath, 0o644);
          if (existingBackup) fs.chmodSync(configPath + ".bak", 0o644);
          await setup(client, {});
          const written = fs.readFileSync(configPath, "utf8");
          if (client === "vscode") assert.equal(JSON.parse(written).servers.other.command, "other");
          else assert.ok(written.includes(existing));
          assert.ok(written.includes("dummy-secret"));
          assert.equal(fs.statSync(configPath).mode & 0o777, 0o600);
        }
      } finally {
        process.chdir(previousCwd);
      }
    });
  }

  it("leaves invalid existing configuration untouched", async () => {
    const previousCwd = process.cwd();
    try {
      process.chdir(tmpDir);
      saveConfig({ client_id: "dummy-id", client_secret: "dummy-secret", environment: "prod" });
      const configPath = _getClientConfigPath("vscode");
      fs.mkdirSync(path.dirname(configPath), { recursive: true });
      fs.writeFileSync(configPath, "invalid existing JSON");
      await assert.rejects(setup("vscode", {}), /no changes written/);
      assert.equal(fs.readFileSync(configPath, "utf8"), "invalid existing JSON");
    } finally {
      process.chdir(previousCwd);
    }
  });
});

describe("codex TOML generation", () => {
  it("preserves literal replacement characters in credentials when updating Codex", () => {
    const toml = _buildCodexToml({ client_id: "dummy", client_secret: "dummy-$&-$`-$$-$'", environment: "prod" });
    assert.equal(_mergeCodexToml('[mcp_servers.pinelabs]\ncommand = "old"\n', toml), toml);
  });
  it("escapes credentials so they cannot inject TOML settings", () => {
    const toml = _buildCodexToml({ client_id: "dummy", client_secret: 'dummy"\n[injected]', environment: "prod" });
    assert.ok(!toml.includes("\n[injected]"));
    assert.ok(toml.includes('dummy\\"\\n[injected]'));
  });
  it("builds correct TOML with prod environment", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "prod" };
    const toml = _buildCodexToml(config);

    assert.ok(toml.includes("[mcp_servers.pinelabs]"));
    assert.ok(toml.includes('command = "npx"'));
    assert.ok(toml.includes('args = ["-y", "pinelabs-mcp"]'));
    assert.ok(toml.includes("[mcp_servers.pinelabs.env]"));
    assert.ok(toml.includes('PINELABS_CLIENT_ID = "abc"'));
    assert.ok(toml.includes('PINELABS_CLIENT_SECRET = "xyz"'));
    assert.ok(toml.includes('PINELABS_ENV = "prod"'));
  });

  it("builds TOML without PINELABS_ENV for uat", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "uat" };
    const toml = _buildCodexToml(config);

    assert.ok(toml.includes("[mcp_servers.pinelabs]"));
    assert.ok(!toml.includes("PINELABS_ENV"));
  });

  it("merges into empty/new file by appending", () => {
    const existing = 'model = "o3"\n';
    const newToml = _buildCodexToml({ client_id: "abc", client_secret: "xyz", environment: "uat" });
    const merged = _mergeCodexToml(existing, newToml);

    assert.ok(merged.includes('model = "o3"'));
    assert.ok(merged.includes("[mcp_servers.pinelabs]"));
    assert.ok(merged.includes('PINELABS_CLIENT_ID = "abc"'));
  });

  it("preserves commented Pine Labs examples when adding a server", () => {
    const existing = [
      'model = "o3"',
      "",
      "# [mcp_servers.pinelabs]",
      '# command = "npx"',
      "",
      '[projects."/example"]',
      'trust_level = "trusted"',
      "",
    ].join("\n");
    const newToml = _buildCodexToml({ client_id: "dummy-id", client_secret: "dummy-secret", environment: "uat" });

    assert.equal(_mergeCodexToml(existing, newToml), existing + "\n" + newToml);
  });

  for (const indent of ["", "  "]) {
    it(`replaces an active Pine Labs section after a comment (${indent ? "indented" : "unindented"})`, () => {
      const comments = '# [mcp_servers.pinelabs]\n# command = "example"\n';
      const otherServer = `${indent}[mcp_servers.other]\ncommand = "other"\n`;
      const existing = comments + "\n" + [
        `${indent}[mcp_servers.pinelabs]`,
        'command = "old"',
        `${indent}[mcp_servers.pinelabs.env]`,
        'PINELABS_CLIENT_ID = "old-id"',
        "",
        otherServer,
      ].join("\n");
      const newToml = _buildCodexToml({ client_id: "dummy-id", client_secret: "dummy-secret", environment: "uat" });
      const merged = _mergeCodexToml(existing, newToml);

      assert.ok(merged.startsWith(comments + "\n"));
      assert.ok(merged.includes('\n[mcp_servers.pinelabs]\ncommand = "npx"\n'));
      assert.ok(merged.includes('PINELABS_CLIENT_ID = "dummy-id"'));
      assert.ok(!merged.includes('command = "old"'));
      assert.ok(!merged.includes("old-id"));
      assert.ok(merged.endsWith(otherServer));
    });
  }

  it("replaces existing pinelabs section in TOML", () => {
    const existing = [
      'model = "o3"',
      "",
      "[mcp_servers.pinelabs]",
      'command = "npx"',
      'args = ["-y", "pinelabs-mcp"]',
      "",
      "[mcp_servers.pinelabs.env]",
      'PINELABS_CLIENT_ID = "old-id"',
      'PINELABS_CLIENT_SECRET = "old-secret"',
      "",
    ].join("\n");
    const newToml = _buildCodexToml({ client_id: "new-id", client_secret: "new-secret", environment: "uat" });
    const merged = _mergeCodexToml(existing, newToml);

    assert.ok(merged.includes('model = "o3"'));
    assert.ok(merged.includes('PINELABS_CLIENT_ID = "new-id"'));
    assert.ok(merged.includes('PINELABS_CLIENT_SECRET = "new-secret"'));
    assert.ok(!merged.includes("old-id"));
    assert.ok(!merged.includes("old-secret"));
  });

  it("preserves other MCP server sections when replacing pinelabs", () => {
    const existing = [
      'model = "o3"',
      "",
      "[mcp_servers.other-tool]",
      'command = "other"',
      'args = ["--flag"]',
      "",
      "[mcp_servers.pinelabs]",
      'command = "npx"',
      'args = ["-y", "pinelabs-mcp"]',
      "",
      "[mcp_servers.pinelabs.env]",
      'PINELABS_CLIENT_ID = "old-id"',
      "",
      "[mcp_servers.another]",
      'command = "another"',
      "",
    ].join("\n");
    const newToml = _buildCodexToml({ client_id: "new-id", client_secret: "new-secret", environment: "uat" });
    const merged = _mergeCodexToml(existing, newToml);

    assert.ok(merged.includes("[mcp_servers.other-tool]"));
    assert.ok(merged.includes('command = "other"'));
    assert.ok(merged.includes("[mcp_servers.another]"));
    assert.ok(merged.includes('command = "another"'));
    assert.ok(merged.includes('PINELABS_CLIENT_ID = "new-id"'));
    assert.ok(!merged.includes("old-id"));
  });
});

describe("--local flag", () => {
  it("escapes quotes in the local CLI path", (t) => {
    const localPath = '/tmp/review "local"/bin/cli.js';
    t.mock.method(path, "resolve", () => localPath);
    const toml = _buildCodexToml({ client_id: "dummy", client_secret: "dummy" }, { local: true });
    const args = toml.split("\n").find((line) => line.startsWith("args = ")).slice(7);
    assert.deepEqual(JSON.parse(args), [localPath]);
  });
  it("_getLocalCliPath returns path ending in bin/cli.js", () => {
    const localPath = _getLocalCliPath();
    assert.ok(localPath.endsWith("bin/cli.js"), `Expected path ending in bin/cli.js, got: ${localPath}`);
    assert.ok(!localPath.includes("\\"), "Path should use forward slashes");
  });

  it("_buildMcpConfig with local flag uses node + absolute path", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "prod" };
    const result = _buildMcpConfig("cursor", config, { local: true });

    assert.equal(result.mcpServers.pinelabs.command, "node");
    assert.equal(result.mcpServers.pinelabs.args.length, 1);
    assert.ok(result.mcpServers.pinelabs.args[0].endsWith("bin/cli.js"));
    assert.ok(!result.mcpServers.pinelabs.args[0].includes("\\"));
    assert.equal(result.mcpServers.pinelabs.env.PINELABS_CLIENT_ID, "abc");
    assert.equal(result.mcpServers.pinelabs.env.PINELABS_ENV, "prod");
  });

  it("_buildMcpConfig without local flag uses npx (default)", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "uat" };
    const result = _buildMcpConfig("cursor", config);

    assert.equal(result.mcpServers.pinelabs.command, "npx");
    assert.deepEqual(result.mcpServers.pinelabs.args, ["-y", "pinelabs-mcp"]);
  });

  it("_buildCodexToml with local flag uses node + absolute path", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "prod" };
    const toml = _buildCodexToml(config, { local: true });

    assert.ok(toml.includes('command = "node"'));
    assert.ok(toml.includes("bin/cli.js"));
    assert.ok(!toml.includes("npx"));
    assert.ok(toml.includes('PINELABS_CLIENT_ID = "abc"'));
    assert.ok(toml.includes('PINELABS_ENV = "prod"'));
  });

  it("_buildCodexToml without local flag uses npx (default)", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "uat" };
    const toml = _buildCodexToml(config);

    assert.ok(toml.includes('command = "npx"'));
    assert.ok(toml.includes('args = ["-y", "pinelabs-mcp"]'));
  });

  it("_buildMcpConfig local flag works with vscode (servers key)", () => {
    const config = { client_id: "abc", client_secret: "xyz", environment: "uat" };
    const result = _buildMcpConfig("vscode", config, { local: true });

    assert.ok(result.servers);
    assert.equal(result.servers.pinelabs.command, "node");
    assert.ok(result.servers.pinelabs.args[0].endsWith("bin/cli.js"));
  });
});
