"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { parseArgs } = require("../src/utils/args.js");

describe("parseArgs", () => {
  it("returns null command when no args", () => {
    const result = parseArgs([]);
    assert.equal(result.command, null);
    assert.deepEqual(result.positional, []);
    assert.deepEqual(result.flags, {});
  });

  it("parses a single subcommand", () => {
    const result = parseArgs(["configure"]);
    assert.equal(result.command, "configure");
    assert.deepEqual(result.positional, []);
  });

  it("parses subcommand with positional args", () => {
    const result = parseArgs(["setup", "cursor"]);
    assert.equal(result.command, "setup");
    assert.deepEqual(result.positional, ["cursor"]);
  });

  it("parses --key=value flags", () => {
    const result = parseArgs(["configure", "--client-id=abc123", "--client-secret=xyz"]);
    assert.equal(result.command, "configure");
    assert.equal(result.flags["client-id"], "abc123");
    assert.equal(result.flags["client-secret"], "xyz");
  });

  it("parses boolean flags (no value)", () => {
    const result = parseArgs(["setup", "cursor", "--print"]);
    assert.equal(result.command, "setup");
    assert.equal(result.flags.print, true);
  });

  it("parses --version as flag with no command", () => {
    const result = parseArgs(["--version"]);
    assert.equal(result.command, null);
    assert.equal(result.flags.version, true);
  });

  it("parses --help as flag with no command", () => {
    const result = parseArgs(["--help"]);
    assert.equal(result.command, null);
    assert.equal(result.flags.help, true);
  });

  it("handles multiple positional args", () => {
    const result = parseArgs(["setup", "claude-desktop", "extra"]);
    assert.equal(result.command, "setup");
    assert.deepEqual(result.positional, ["claude-desktop", "extra"]);
  });

  it("handles mixed flags and positional args", () => {
    const result = parseArgs(["configure", "--env=uat", "--client-id=abc"]);
    assert.equal(result.command, "configure");
    assert.equal(result.flags.env, "uat");
    assert.equal(result.flags["client-id"], "abc");
  });
});
