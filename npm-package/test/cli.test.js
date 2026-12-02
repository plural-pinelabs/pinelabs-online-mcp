"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const os = require("node:os");

const CLI_PATH = path.join(__dirname, "..", "bin", "cli.js");

describe("CLI", () => {
  it("exits with error when credentials are missing", (t, done) => {
    const child = spawn(process.execPath, [CLI_PATH], {
      env: {
        ...process.env,
        PINELABS_CLIENT_ID: "",
        PINELABS_CLIENT_SECRET: "",
        PINELABS_MCP_CONFIG_DIR: path.join(os.tmpdir(), "pinelabs-mcp-nonexistent-" + Date.now()),
      },
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stderr = "";
    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("exit", (code) => {
      assert.equal(code, 1);
      assert.ok(stderr.includes("PINELABS_CLIENT_ID"));
      assert.ok(stderr.includes("PINELABS_CLIENT_SECRET"));
      done();
    });
  });

  it("shows help for 'help' subcommand", (t, done) => {
    const child = spawn(process.execPath, [CLI_PATH, "help"], {
      env: { ...process.env },
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stderr = "";
    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("exit", (code) => {
      assert.equal(code, 0);
      assert.ok(stderr.includes("pinelabs-mcp"));
      assert.ok(stderr.includes("configure"));
      assert.ok(stderr.includes("setup"));
      done();
    });
  });

  it("shows version for --version flag", (t, done) => {
    const child = spawn(process.execPath, [CLI_PATH, "--version"], {
      env: { ...process.env },
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stderr = "";
    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("exit", (code) => {
      assert.equal(code, 0);
      assert.ok(stderr.includes("pinelabs-mcp v"));
      done();
    });
  });

  it("exits with error for unknown subcommand", (t, done) => {
    const child = spawn(process.execPath, [CLI_PATH, "foobar"], {
      env: { ...process.env },
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stderr = "";
    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("exit", (code) => {
      assert.equal(code, 1);
      assert.ok(stderr.includes("Unknown command"));
      done();
    });
  });
});
