"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { once } = require("node:events");
const { spawn } = require("node:child_process");
const { _setConfigDir, saveConfig } = require("../src/config-store.js");
const { ENDPOINTS } = require("../src/config.js");
const { testConnection } = require("../src/commands/test.js");

const CLIENT_ID = "dummy-test-client-id";
const CLIENT_SECRET = "dummy-test-client-secret";
const initialized = {
  protocolVersion: "2025-03-26", capabilities: { tools: {} },
  serverInfo: { name: "local-fixture", version: "1" },
};
const tool = { name: "fixture_read", inputSchema: { type: "object", properties: {} } };

async function serve(t, handle = () => false) {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    if (req.url === "/health") {
      requests.push({ path: req.url });
      res.writeHead(403).end();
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
    requests.push({ path: req.url, headers: req.headers, message });
    if (handle(req, res, message, requests)) return;
    if (message.id === undefined) {
      res.writeHead(202).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": "application/json",
      ...(message.method === "initialize" ? { "Mcp-Session-Id": "dummy-session" } : {}),
    });
    res.end(JSON.stringify({
      jsonrpc: "2.0", id: message.id,
      result: message.method === "initialize" ? initialized : { tools: [tool] },
    }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.closeAllConnections(); server.close(); });
  const endpoint = `http://127.0.0.1:${server.address().port}/mcp`;
  process.env.PINELABS_MCP_ENDPOINT = endpoint;
  return { endpoint, requests, server };
}

describe("test command", () => {
  let tmpDir;
  let exitCode;
  let output;
  let originalEnv;

  beforeEach((t) => {
    originalEnv = { ...process.env };
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("PINELABS_") || name === "DEBUG") delete process.env[name];
    }
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pinelabs-mcp-test-"));
    _setConfigDir(tmpDir);
    saveConfig({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, environment: "uat" });
    exitCode = null;
    output = "";
    t.mock.method(process, "exit", (code) => { exitCode = code; });
    t.mock.method(process.stderr, "write", (text) => { output += text; return true; });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    _setConfigDir(null);
    process.env = originalEnv;
    assert.ok(!output.includes(CLIENT_ID));
    assert.ok(!output.includes(CLIENT_SECRET));
  });

  it("exits with 1 when no configuration is available", async () => {
    fs.rmSync(path.join(tmpDir, "config.json"));
    await testConnection();
    assert.equal(exitCode, 1);
    assert.match(output, /Configuration error.*Missing required credentials/);
  });

  for (const missing of ["client_id", "client_secret"]) {
    it(`exits with 1 when configuration has no ${missing}`, async () => {
      const config = { client_id: CLIENT_ID, client_secret: CLIENT_SECRET };
      delete config[missing];
      saveConfig(config);
      await testConnection();
      assert.equal(exitCode, 1);
      assert.match(output, /Configuration error/);
    });
  }

  it("succeeds with MCP discovery even when health returns 403", async (t) => {
    const { endpoint, requests } = await serve(t);
    const health = await fetch(endpoint.replace("/mcp", "/health"));
    assert.equal(health.status, 403);
    await health.body.cancel();
    await testConnection();
    assert.equal(exitCode, null);
    assert.match(output, /MCP connection successful\. Discovered 1 tools/);
    assert.match(output, /does not verify individual payment API permissions/);
    assert.equal(requests.filter(({ path }) => path === "/health").length, 1);
    assert.deepEqual(requests.filter(({ message }) => message).map(({ message }) => message.method),
      ["initialize", "notifications/initialized", "tools/list"]);
    for (const { headers, message } of requests.filter(({ message }) => message)) {
      assert.equal(headers["x-client-id"], CLIENT_ID);
      assert.equal(headers["x-client-secret"], CLIENT_SECRET);
      assert.equal(headers["x-pinelabs-tool-access"], undefined);
      if (message.method !== "initialize") {
        assert.equal(headers["mcp-session-id"], "dummy-session");
        assert.equal(headers["mcp-protocol-version"], initialized.protocolVersion);
      }
    }
  });

  it("runs the CLI with a successful exit and secret-safe output", async (t) => {
    await serve(t);
    const child = spawn(process.execPath, [path.join(__dirname, "../bin/cli.js"), "test"], {
      env: { ...process.env, PINELABS_MCP_CONFIG_DIR: tmpDir, DEBUG: "true" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    t.after(() => child.kill("SIGTERM"));
    let childOut = "";
    let childErr = "";
    child.stdout.on("data", (data) => { childOut += data; });
    child.stderr.on("data", (data) => { childErr += data; });
    const [code] = await once(child, "close");
    assert.equal(code, 0);
    assert.equal(childOut, "");
    assert.match(childErr, /MCP connection successful\. Discovered 1 tools/);
    assert.ok(!childErr.includes(CLIENT_ID));
    assert.ok(!childErr.includes(CLIENT_SECRET));
  });

  for (const count of [0, 3, 55]) {
    it(`reports the actual discovered count of ${count}`, async (t) => {
      await serve(t, (req, res, message) => {
        if (message.method !== "tools/list") return false;
        res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
          jsonrpc: "2.0", id: message.id,
          result: { tools: Array.from({ length: count }, (_, i) => ({ ...tool, name: `fixture_${i}` })) },
        }));
        return true;
      });
      await testConnection();
      assert.equal(exitCode, null);
      assert.ok(output.includes(`Discovered ${count} tools`));
    });
  }

  it("follows discovery pagination", async (t) => {
    const { requests } = await serve(t, (req, res, message) => {
      if (message.method !== "tools/list") return false;
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        jsonrpc: "2.0", id: message.id,
        result: message.params.cursor ? { tools: [{ ...tool, name: "fixture_second" }] } : { tools: [tool], nextCursor: "page-2" },
      }));
      return true;
    });
    await testConnection();
    assert.equal(exitCode, null);
    assert.match(output, /Discovered 2 tools/);
    assert.deepEqual(requests.filter(({ message }) => message.method === "tools/list").map(({ message }) => message.params),
      [{}, { cursor: "page-2" }]);
  });

  it("rejects an oversized discovery response", async (t) => {
    await serve(t, (req, res, message) => {
      if (message.method !== "tools/list") return false;
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        jsonrpc: "2.0", id: message.id,
        result: { tools: [{ ...tool, description: "x".repeat(1024 * 1024) }] },
      }));
      return true;
    });
    await testConnection();
    assert.equal(exitCode, 1);
    assert.match(output, /MCP protocol error/);
    assert.doesNotMatch(output, /connection successful/);
  });

  it("reads chunked SSE responses and ignores notifications", async (t) => {
    await serve(t, (req, res, message) => {
      if (message.id === undefined) return false;
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write(': keepalive\r\nevent: message\r\ndata: {"jsonrpc":"2.0","method":"notifications/tools/list_changed"}\r\n\r\n');
      res.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: message.id }).slice(0, -1)},\r`);
      const result = message.method === "initialize" ? initialized : { tools: [tool] };
      setImmediate(() => res.write(`\ndata: "result":${JSON.stringify(result)}}\r\n\r\n`));
      return true;
    });
    await testConnection();
    assert.equal(exitCode, null);
    assert.match(output, /Discovered 1 tools/);
  });

  it("ignores empty SSE priming events before discovery responses", async (t) => {
    await serve(t, (req, res, message) => {
      if (message.id === undefined) return false;
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write("id: fixture-event\ndata: \n\n");
      const result = message.method === "initialize" ? initialized : { tools: [tool] };
      setImmediate(() => res.end(`data: ${JSON.stringify({ jsonrpc: "2.0", id: message.id, result })}\n\n`));
      return true;
    });
    await testConnection();
    assert.equal(exitCode, null);
    assert.match(output, /MCP connection successful\. Discovered 1 tools/);
  });

  it("answers a server ping before completing discovery", async (t) => {
    process.env.PINELABS_TOOL_ACCESS = "developer";
    let discovery;
    let discoveryId;
    const { requests } = await serve(t, (req, res, message) => {
      if (message.method === "tools/list") {
        discovery = res;
        discoveryId = message.id;
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write('data: {"jsonrpc":"2.0","id":0,"method":"ping"}\n\n');
        return true;
      }
      if (message.id === 0 && "result" in message) {
        res.writeHead(202).end();
        discovery.end(`data: ${JSON.stringify({ jsonrpc: "2.0", id: discoveryId, result: { tools: [tool] } })}\n\n`);
        return true;
      }
      return false;
    });
    await testConnection();
    assert.equal(exitCode, null);
    assert.match(output, /MCP connection successful\. Discovered 1 tools/);
    const reply = requests.find(({ message }) => message.id === 0 && "result" in message);
    assert.ok(reply);
    assert.deepEqual(reply.message, { jsonrpc: "2.0", id: 0, result: {} });
    assert.equal(reply.headers["mcp-session-id"], "dummy-session");
    assert.equal(reply.headers["mcp-protocol-version"], initialized.protocolVersion);
    assert.equal(reply.headers["x-client-id"], CLIENT_ID);
    assert.equal(reply.headers["x-client-secret"], CLIENT_SECRET);
    assert.equal(reply.headers["x-pinelabs-tool-access"], "developer");
  });

  for (const status of [401, 403]) {
    for (const stage of ["initialize", "tools/list"]) {
      it(`reports denied MCP access at ${stage} (HTTP ${status}) without leaking response bodies`, async (t) => {
        process.env.DEBUG = "true";
        await serve(t, (req, res, message) => {
          if (message.method !== stage) return false;
          res.writeHead(status).end(`Rejected ${CLIENT_ID} ${CLIENT_SECRET}`);
          return true;
        });
        await testConnection();
        assert.equal(exitCode, 1);
        assert.ok(output.includes(`MCP access denied (HTTP ${status})`));
        assert.doesNotMatch(output, /Client Secret|Authentication failed|connection successful/);
      });
    }
  }

  it("reports server failures separately", async (t) => {
    await serve(t, (req, res) => { res.writeHead(503).end(CLIENT_SECRET); return true; });
    await testConnection();
    assert.equal(exitCode, 1);
    assert.match(output, /MCP server returned HTTP 503/);
  });

  it("reports connection failures separately", async (t) => {
    const { server } = await serve(t);
    await new Promise((resolve) => server.close(resolve));
    await testConnection();
    assert.equal(exitCode, 1);
    assert.match(output, /MCP connection failed/);
    assert.doesNotMatch(output, /access denied|protocol error|timed out/);
  });

  for (const stage of ["initialize", "notifications/initialized", "tools/list", "stream body"]) {
    it(`times out and cancels a stalled ${stage}`, async (t) => {
      const setTimer = global.setTimeout;
      t.mock.method(global, "setTimeout", (callback, delay, ...args) => setTimer(callback, delay === 10000 ? 100 : delay, ...args));
      await serve(t, (req, res, message) => {
        if (stage === "stream body" && message.method === "tools/list") {
          res.writeHead(200, { "Content-Type": "text/event-stream" });
          res.write(": keepalive\n\n");
          return true;
        }
        return message.method === stage;
      });
      await testConnection();
      assert.equal(exitCode, 1);
      assert.match(output, /MCP connection timed out after 10 seconds/);
    });
  }

  const malformed = [
    ["invalid JSON", "initialize", `not-json ${CLIENT_SECRET}`],
    ["invalid initialization", "initialize", { result: {} }],
    ["unsupported protocol", "initialize", { result: { ...initialized, protocolVersion: "invalid" } }],
    ["wrong response ID", "tools/list", { id: 99, result: { tools: [tool] } }],
    ["missing tools", "tools/list", { result: {} }],
    ["invalid tool", "tools/list", { result: { tools: [{}] } }],
    ["invalid cursor", "tools/list", { result: { tools: [], nextCursor: 123 } }],
    ["repeated cursor", "tools/list", { result: { tools: [], nextCursor: "same-page" } }],
    ["JSON-RPC error", "tools/list", { error: { code: -32601, message: CLIENT_SECRET } }],
  ];
  for (const [name, stage, payload] of malformed) {
    it(`rejects ${name} without reporting discovery success`, async (t) => {
      await serve(t, (req, res, message) => {
        if (message.method !== stage) return false;
        res.writeHead(200, { "Content-Type": "application/json" }).end(typeof payload === "string" ? payload :
          JSON.stringify({ jsonrpc: "2.0", id: message.id, ...payload }));
        return true;
      });
      await testConnection();
      assert.equal(exitCode, 1);
      assert.match(output, /MCP protocol error/);
      assert.doesNotMatch(output, /connection successful/);
    });
  }

  it("uses environment credentials and the explicit developer profile without a saved file", async (t) => {
    fs.rmSync(path.join(tmpDir, "config.json"));
    process.env.PINELABS_CLIENT_ID = CLIENT_ID;
    process.env.PINELABS_CLIENT_SECRET = CLIENT_SECRET;
    process.env.PINELABS_TOOL_ACCESS = "developer";
    const { requests } = await serve(t);
    await testConnection();
    assert.equal(exitCode, null);
    for (const { headers } of requests) assert.equal(headers["x-pinelabs-tool-access"], "developer");
  });

  it("honors environment credential overrides with saved fallback", async (t) => {
    process.env.PINELABS_CLIENT_ID = "dummy-override-id";
    const { requests } = await serve(t);
    await testConnection();
    assert.equal(exitCode, null);
    assert.equal(requests[0].headers["x-client-id"], "dummy-override-id");
    assert.equal(requests[0].headers["x-client-secret"], CLIENT_SECRET);
    assert.ok(!output.includes("dummy-override-id"));
  });

  for (const override of [undefined, "uat"]) {
    it(`uses the ${override ? "environment override" : "saved environment"} through the shared loader`, async (t) => {
      saveConfig({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, environment: "prod" });
      const { endpoint } = await serve(t);
      delete process.env.PINELABS_MCP_ENDPOINT;
      if (override) process.env.PINELABS_ENV = override;
      const originalFetch = global.fetch;
      const endpoints = [];
      t.mock.method(global, "fetch", (url, options) => {
        endpoints.push(url);
        return originalFetch(endpoint, options);
      });
      await testConnection();
      assert.equal(exitCode, null);
      assert.deepEqual(endpoints, Array(3).fill(ENDPOINTS[override || "prod"]));
    });
  }

  for (const [name, value] of [
    ["PINELABS_TOOL_ACCESS", "invalid"], ["PINELABS_ENV", "staging"],
    ["PINELABS_CLIENT_SECRET", "dummy\r\nheader-injection"],
    ["PINELABS_MCP_ENDPOINT", "http://example.com/mcp"],
    ["PINELABS_MCP_ENDPOINT", `https://example.com/mcp?secret=${CLIENT_SECRET}`],
  ]) {
    it(`validates ${name} before connecting`, async (t) => {
      process.env[name] = value;
      const fetchMock = t.mock.method(global, "fetch", () => { throw new Error("Unexpected network access"); });
      await testConnection();
      assert.equal(exitCode, 1);
      assert.match(output, /Configuration error/);
      assert.equal(fetchMock.mock.callCount(), 0);
      assert.ok(!output.includes("dummy\r\nheader-injection"));
    });
  }

  it("does not forward credentials through redirects", async (t) => {
    const destination = await serve(t);
    await serve(t, (req, res) => {
      res.writeHead(307, { Location: destination.endpoint }).end();
      return true;
    });
    await testConnection();
    assert.equal(exitCode, 1);
    assert.equal(destination.requests.length, 0);
  });
});
