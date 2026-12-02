#!/usr/bin/env node
"use strict";

const { parseArgs } = require("../src/utils/args.js");

async function main() {
  const args = parseArgs(process.argv.slice(2));

  switch (args.command) {
    case "configure": {
      const { configure } = require("../src/commands/configure.js");
      return configure(args.flags);
    }

    case "test": {
      const { testConnection } = require("../src/commands/test.js");
      return testConnection();
    }

    case "setup": {
      const { setup } = require("../src/commands/setup.js");
      const client = args.positional[0] || null;
      return setup(client, args.flags);
    }

    case "start": {
      const { startProxy } = require("../src/commands/proxy.js");
      return startProxy();
    }

    case "status": {
      const { showStatus } = require("../src/commands/status.js");
      return showStatus();
    }

    case "help": {
      const { showHelp } = require("../src/commands/help.js");
      return showHelp();
    }

    case null: {
      if (args.flags.version) {
        const version = require("../package.json").version;
        process.stderr.write(`pinelabs-mcp v${version}\n`);
        return;
      }
      if (args.flags.help) {
        const { showHelp } = require("../src/commands/help.js");
        return showHelp();
      }
      const { startProxy } = require("../src/commands/proxy.js");
      return startProxy();
    }

    default: {
      process.stderr.write(`\n  Unknown command: ${args.command}\n\n`);
      const { showHelp } = require("../src/commands/help.js");
      showHelp();
      process.exit(1);
    }
  }
}

main().catch((err) => {
  process.stderr.write(`[pinelabs-mcp] Fatal error: ${err.message}\n`);
  process.exit(1);
});
