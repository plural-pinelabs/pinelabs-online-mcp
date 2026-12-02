"use strict";

const { it } = require("node:test");
const assert = require("node:assert/strict");
const readline = require("node:readline");
const { askQuestion } = require("../src/utils/prompt.js");

it("does not echo a secret through readline's output stream", async (t) => {
  let output = "";
  t.mock.method(process.stderr, "write", (chunk) => { output += chunk; return true; });
  t.mock.method(readline, "createInterface", (options) => ({
    question(_prompt, answer) {
      options.output.write("dummy-hidden-secret");
      answer("dummy-hidden-secret");
    },
    close() {},
  }));
  assert.equal(await askQuestion("Client Secret", { secret: true }), "dummy-hidden-secret");
  assert.ok(output.includes("Client Secret"));
  assert.ok(!output.includes("dummy-hidden-secret"));
});
