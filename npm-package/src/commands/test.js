"use strict";

const { loadConfig } = require("../config.js");

const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

function log(message) {
  process.stderr.write(`${message}\n`);
}

function failure(kind, status) {
  return Object.assign(new Error(kind), { kind, status });
}

function parseResult(text, id, allowServerMessages = false) {
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    throw failure("protocol");
  }
  if (!message || message.jsonrpc !== "2.0") throw failure("protocol");
  if (allowServerMessages && message.id === undefined && typeof message.method === "string") return;
  if (allowServerMessages && message.method === "ping" && !("result" in message) && !("error" in message)) {
    if (typeof message.id !== "string" && !Number.isInteger(message.id)) throw failure("protocol");
    return { pingId: message.id };
  }
  if (message.id !== id || ("result" in message) === ("error" in message)) throw failure("protocol");
  if (message.error) throw failure("protocol");
  return { result: message.result };
}

async function readResult(response, id, replyToPing) {
  const contentType = response.headers.get("content-type") || "";
  const sse = contentType.split(";")[0].trim() === "text/event-stream";
  if (!sse && contentType.split(";")[0].trim() !== "application/json") throw failure("protocol");
  if (!response.body) throw failure("protocol");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let data = [];
  let size = 0;
  try {
    while (true) {
      let chunk;
      try {
        chunk = await reader.read();
      } catch {
        throw failure("connection");
      }
      size += chunk.value?.byteLength || 0;
      if (size > 1024 * 1024) throw failure("protocol");
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      if (!sse) {
        if (chunk.done) return parseResult(buffer, id).result;
        continue;
      }
      if (chunk.done && buffer.endsWith("\r")) buffer += "\n";
      let newline;
      while ((newline = /\r\n|\n|\r(?!$)/.exec(buffer))) {
        const line = buffer.slice(0, newline.index);
        buffer = buffer.slice(newline.index + newline[0].length);
        if (!line && data.length) {
          const event = data.join("\n");
          data = [];
          if (!event) continue;
          const message = parseResult(event, id, true);
          if (message && "pingId" in message) {
            await replyToPing(message.pingId);
            continue;
          }
          if (message) return message.result;
        } else if (line.startsWith("data:")) {
          data.push(line.slice(5).replace(/^ /, ""));
        }
      }
      if (chunk.done) throw failure("protocol");
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function discoverTools({ endpoint, clientId, clientSecret, toolAccess }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "X-Client-Id": clientId,
    "X-Client-Secret": clientSecret,
  };
  if (toolAccess === "developer") headers["X-PineLabs-Tool-Access"] = "developer";

  async function request(message) {
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", ...message }),
        signal: controller.signal, redirect: "error",
      });
    } catch {
      throw failure("connection");
    }
    if (!response.ok || message.id === undefined || "result" in message) {
      await response.body?.cancel();
      if (!response.ok) throw failure("http", response.status);
      return;
    }
    const session = response.headers.get("mcp-session-id");
    if (session) headers["Mcp-Session-Id"] = session;
    return readResult(response, message.id, (pingId) => request({ id: pingId, result: {} }));
  }

  try {
    const initialized = await request({
      id: 1, method: "initialize",
      params: {
        protocolVersion: PROTOCOL_VERSIONS[0], capabilities: {},
        clientInfo: { name: "pinelabs-mcp-test", version: require("../../package.json").version },
      },
    });
    if (!initialized || !PROTOCOL_VERSIONS.includes(initialized.protocolVersion) ||
        !initialized.capabilities || typeof initialized.capabilities !== "object" || Array.isArray(initialized.capabilities) ||
        typeof initialized.serverInfo?.name !== "string" || typeof initialized.serverInfo?.version !== "string") {
      throw failure("protocol");
    }
    headers["MCP-Protocol-Version"] = initialized.protocolVersion;
    await request({ method: "notifications/initialized" });

    let count = 0;
    let cursor;
    let id = 2;
    const cursors = new Set();
    do {
      const result = await request({ id: id++, method: "tools/list", params: cursor ? { cursor } : {} });
      if (!result || !Array.isArray(result.tools) || result.tools.some((tool) =>
        !tool || typeof tool.name !== "string" || !tool.name || tool.inputSchema?.type !== "object")) {
        throw failure("protocol");
      }
      count += result.tools.length;
      cursor = result.nextCursor;
      if (cursor !== undefined && (typeof cursor !== "string" || !cursor || cursors.has(cursor))) throw failure("protocol");
      cursors.add(cursor);
    } while (cursor !== undefined);
    return count;
  } catch (err) {
    if (controller.signal.aborted) throw failure("timeout");
    throw err;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

async function testConnection() {
  log("\n  Pine Labs MCP Connection Test");
  log("  ─────────────────────────────");
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    log(`\n  Configuration error: ${err.message}\n`);
    process.exit(1);
    return;
  }
  log(`  Endpoint:     ${config.endpoint}`);
  log(`  Tool access:  ${config.toolAccess}`);
  log("\n  Initializing MCP and discovering tools...");
  try {
    const count = await discoverTools(config);
    log(`\n  MCP connection successful. Discovered ${count} tools.`);
    log("  Discovery does not verify individual payment API permissions. No payment tools were called.\n");
  } catch (err) {
    if (err.kind === "timeout") {
      log("\n  MCP connection timed out after 10 seconds. Check the network and server availability.\n");
    } else if (err.kind === "http" && [401, 403].includes(err.status)) {
      log(`\n  MCP access denied (HTTP ${err.status}). Check the configured credentials, environment and server access policy.\n`);
    } else if (err.kind === "http") {
      log(`\n  MCP server returned HTTP ${err.status}. Check the endpoint and server availability.\n`);
    } else if (err.kind === "protocol") {
      log("\n  MCP protocol error: invalid response or rejected discovery request. Check the endpoint and server compatibility.\n");
    } else {
      log("\n  MCP connection failed. Check the endpoint, network connection and TLS configuration.\n");
    }
    process.exit(1);
  }
}

module.exports = { testConnection };
