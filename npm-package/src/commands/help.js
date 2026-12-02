"use strict";

function showHelp() {
  const text = `
  pinelabs-mcp - Pine Labs MCP CLI Tool

  Usage:
    pinelabs-mcp start                             Start MCP server (stdio mode)
    pinelabs-mcp configure                         Interactive credential setup
    pinelabs-mcp test                              Check MCP connection and discover tools
    pinelabs-mcp setup <client>                    Auto-configure an AI client
    pinelabs-mcp setup <client> --local            Use local path (pre-publish)
    pinelabs-mcp setup <client> --print            Preview config without writing
    pinelabs-mcp status                            Show current configuration
    pinelabs-mcp help                              Show this help message
    pinelabs-mcp --version                         Show version

  Supported AI Clients (for setup command):
    claude-desktop    Claude Desktop
    cursor            Cursor
    vscode            VS Code
    windsurf          Windsurf
    opencode          OpenCode
    copilot           GitHub Copilot CLI
    codex             OpenAI Codex CLI

  Configuration:
    Credentials are stored in ~/.pinelabs-mcp/config.json
    Environment variables (PINELABS_CLIENT_ID, etc.) take precedence over stored config.

  Examples:
    $ pinelabs-mcp configure
    $ pinelabs-mcp test
    $ pinelabs-mcp setup cursor
    $ pinelabs-mcp setup codex --local
    $ pinelabs-mcp setup copilot --print

  Documentation: https://www.pinelabs.com/docs/online-payments/ai/mcp-server
`;

  process.stderr.write(text);
}

module.exports = { showHelp };
