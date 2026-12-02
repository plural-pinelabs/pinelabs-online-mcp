"use strict";

const { it } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { createInterface } = require("node:readline");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");

for (const profile of ["standard", "developer"]) {
  it(`proxies MCP discovery with the ${profile} profile and keeps the secret out of logs`, { timeout: 15000 }, async (t) => {
    const requests = [];
    const server = http.createServer(async (req, res) => {
      if (req.method !== "POST") {
        res.writeHead(404).end();
        return;
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      let message;
      try {
        message = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        res.writeHead(400).end();
        return;
      }
      requests.push({ headers: req.headers, message });
      if (message.id === undefined) {
        res.writeHead(202).end();
        return;
      }
      const result = message.method === "initialize"
        ? { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "test-fixture", version: "1" } }
        : { tools: [{ name: "fixture_read", description: "Test tool", inputSchema: { type: "object", properties: {} } }] };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: message.id, result }));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => { server.closeAllConnections(); server.close(); });
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pinelabs-proxy-"));
    t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
    const secret = "dummy-proxy-secret-for-test";
    const child = spawn(process.execPath, [path.join(__dirname, "../bin/cli.js"), "start"], {
      env: {
        ...process.env,
        PINELABS_MCP_CONFIG_DIR: tempDir,
        MCP_REMOTE_CONFIG_DIR: tempDir,
        PINELABS_CLIENT_ID: "dummy-proxy-id",
        PINELABS_CLIENT_SECRET: secret,
        PINELABS_ENV: "prod",
        PINELABS_MCP_ENDPOINT: `http://127.0.0.1:${server.address().port}/mcp`,
        PINELABS_TOOL_ACCESS: profile,
        DEBUG: "true",
        NO_PROXY: "127.0.0.1,localhost",
      },
      stdio: ["pipe", "pipe", "pipe"],
    });
    t.after(() => child.kill("SIGTERM"));
    let stderr = "";
    child.stderr.on("data", (data) => { stderr += data.toString(); });
    const lines = createInterface({ input: child.stdout });
    const iterator = lines[Symbol.asyncIterator]();
    t.after(() => lines.close());
    const send = (message) => child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
    send({ id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
    const initialized = await iterator.next();
    assert.equal(initialized.done, false, stderr);
    assert.equal(JSON.parse(initialized.value).id, 1);
    send({ method: "notifications/initialized" });
    send({ id: 2, method: "tools/list", params: {} });
    const listed = await iterator.next();
    assert.equal(listed.done, false, stderr);
    assert.deepEqual(JSON.parse(listed.value).result.tools.map((tool) => tool.name), ["fixture_read"]);
    const discovery = requests.find(({ message }) => message.method === "tools/list");
    assert.ok(discovery);
    assert.equal(discovery.headers["x-client-id"], "dummy-proxy-id");
    assert.equal(discovery.headers["x-client-secret"], secret);
    assert.equal(discovery.headers["x-pinelabs-tool-access"], profile === "developer" ? "developer" : undefined);
    assert.ok(stderr.includes("Pine Labs MCP Client"));
    assert.ok(stderr.includes("dumm***"));
    assert.ok(!stderr.includes(secret));
    assert.ok(!stderr.includes("inputSchema"), "Transport debug must not dump MCP payloads");
  });
}
