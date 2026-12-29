import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, it } from "node:test";

// The extension only works while pi's regular-mode renderer erases scrollback
// with this exact escape. Fail here when an installed pi-tui stops sending it.
const require = createRequire(import.meta.url);
const rendererPath = require.resolve("@earendil-works/pi-tui/dist/tui-main-screen.js");

describe("installed pi-tui", () => {
	it("erases scrollback with \\x1b[3J in the regular-mode renderer", () => {
		const source = readFileSync(rendererPath, "utf8");
		assert.match(source, /\\(x1b|u001b)\[3J/);
	});
});
