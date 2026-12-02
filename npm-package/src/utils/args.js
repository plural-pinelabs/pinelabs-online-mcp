"use strict";

/**
 * Minimal argument parser. Zero dependencies.
 *
 * Parses process.argv.slice(2) style arrays into:
 *   { command, positional, flags }
 */

function parseArgs(argv) {
  const result = { command: null, positional: [], flags: {} };

  let commandParsed = false;

  for (const arg of argv) {
    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx !== -1) {
        const key = arg.substring(2, eqIdx);
        const value = arg.substring(eqIdx + 1);
        result.flags[key] = value;
      } else {
        const key = arg.substring(2);
        result.flags[key] = true;
      }
    } else if (!commandParsed) {
      result.command = arg;
      commandParsed = true;
    } else {
      result.positional.push(arg);
    }
  }

  return result;
}

module.exports = { parseArgs };
