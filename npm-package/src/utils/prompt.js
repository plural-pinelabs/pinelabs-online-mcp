"use strict";

/**
 * Interactive readline prompts. Zero dependencies.
 *
 * All output goes to stderr (stdout reserved for MCP protocol).
 */

const readline = require("node:readline");
const { Writable } = require("node:stream");

function askQuestion(question, options = {}) {
  return new Promise((resolve) => {
    if (options.secret) process.stderr.write(`  ${question}: `);
    const rl = readline.createInterface({
      input: process.stdin,
      output: options.secret
        ? new Writable({ write(_chunk, _encoding, done) { done(); } })
        : process.stderr,
      terminal: Boolean(process.stdin.isTTY),
    });

    const suffix = options.defaultValue ? ` (default: ${options.defaultValue})` : "";
    rl.question(options.secret ? "" : `  ${question}${suffix}: `, (answer) => {
      rl.close();
      if (options.secret) process.stderr.write("\n");
      const value = answer.trim();
      resolve(value || options.defaultValue || "");
    });
  });
}

function confirm(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stderr,
    });

    rl.question(`  ${question} [y/N]: `, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase() === "y");
    });
  });
}

module.exports = { askQuestion, confirm };
