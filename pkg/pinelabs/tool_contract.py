"""Public MCP profiles and reviewed schemas shared by the Python transports."""

import json
from copy import deepcopy
from pathlib import Path

TOOL_CONTRACT = json.loads(Path(__file__).with_name("tool_contract.json").read_text())
STANDARD_TOOLS = {
    name for name, item in TOOL_CONTRACT.items() if item["exposure"] == "canonical"
}
DEVELOPER_TOOLS = set(TOOL_CONTRACT)
READ_ONLY_TOOLS = {
    name for name, item in TOOL_CONTRACT.items() if item["operation"] == "read"
}


def describe_schema(schema, reference):
    """Copy reference documentation, preserving native validation constraints."""
    if isinstance(schema, dict):
        result = {
            key: describe_schema(
                value, reference.get(key, {}) if isinstance(reference, dict) else {}
            )
            for key, value in schema.items()
            if key not in {"description", "title"}
        }
        for key in ("description", "title"):
            if key in reference:
                result[key] = deepcopy(reference[key])
        return result
    if isinstance(schema, list):
        return [
            describe_schema(
                item,
                reference[index]
                if isinstance(reference, list) and index < len(reference)
                else {},
            )
            for index, item in enumerate(schema)
        ]
    return schema
