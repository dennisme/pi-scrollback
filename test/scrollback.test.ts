import assert from "node:assert/strict";
import { describe, it } from "node:test";
import extension, { installFilter, keepOnReasons } from "../extensions/scrollback.ts";

const ERASE_SCROLLBACK = "\x1b[3J";
const FULL_CLEAR = "\x1b[2J\x1b[H\x1b[3J";

function recordingStream() {
	const written: string[] = [];
	return {
		written,
		write(chunk: string) {
			written.push(chunk);
			return true;
		},
	};
}

type Handler = (event: { reason?: string }) => unknown;

function fakePi(settings: Record<string, unknown> = {}) {
	const handlers = new Map<string, Handler[]>();
	return {
		on(name: string, handler: Handler) {
			handlers.set(name, [...(handlers.get(name) ?? []), handler]);
		},
		getSettings: () => settings,
		async emit(name: string, event: { reason?: string } = {}) {
			for (const handler of handlers.get(name) ?? []) await handler(event);
		},
	};
}

describe("installFilter", () => {
	it("passes writes through unchanged while disarmed", () => {
		const stream = recordingStream();
		installFilter(stream);
		stream.write(FULL_CLEAR);
		assert.deepEqual(stream.written, [FULL_CLEAR]);
	});

	it("removes only the scrollback erase from the next write that has one", () => {
		const stream = recordingStream();
		const filter = installFilter(stream);
		filter.arm();
		stream.write("plain text");
		stream.write(`${FULL_CLEAR}redraw`);
		assert.deepEqual(stream.written, ["plain text", "\x1b[2J\x1b[Hredraw"]);
	});

	it("disarms after removing one scrollback erase", () => {
		const stream = recordingStream();
		const filter = installFilter(stream);
		filter.arm();
		stream.write(FULL_CLEAR);
		stream.write(FULL_CLEAR);
		assert.equal(stream.written[1], FULL_CLEAR);
	});

	it("stops filtering when disarmed", () => {
		const stream = recordingStream();
		const filter = installFilter(stream);
		filter.arm();
		filter.disarm();
		stream.write(ERASE_SCROLLBACK);
		assert.deepEqual(stream.written, [ERASE_SCROLLBACK]);
	});

	it("wraps a stream only once when installed again", () => {
		const stream = recordingStream();
		const first = installFilter(stream);
		const second = installFilter(stream);
		assert.equal(first, second);
		second.arm();
		stream.write(FULL_CLEAR);
		assert.deepEqual(stream.written, ["\x1b[2J\x1b[H"]);
	});
});

describe("keepOnReasons", () => {
	it("defaults to new", () => {
		assert.deepEqual(keepOnReasons({}), ["new"]);
	});

	it("reads scrollback.keepOn from settings", () => {
		assert.deepEqual(keepOnReasons({ scrollback: { keepOn: ["new", "resume"] } }), ["new", "resume"]);
	});

	it("falls back to new when keepOn is not a list of strings", () => {
		assert.deepEqual(keepOnReasons({ scrollback: { keepOn: "resume" } }), ["new"]);
		assert.deepEqual(keepOnReasons({ scrollback: { keepOn: [1] } }), ["new"]);
	});
});

describe("extension", () => {
	it("keeps scrollback on the redraw after a session shutdown with a chosen reason", async () => {
		const stream = recordingStream();
		const pi = fakePi();
		extension(pi as never, stream);
		await pi.emit("session_shutdown", { reason: "new" });
		stream.write(FULL_CLEAR);
		assert.deepEqual(stream.written, ["\x1b[2J\x1b[H"]);
	});

	it("leaves the scrollback erase alone for reasons not chosen", async () => {
		const stream = recordingStream();
		const pi = fakePi();
		extension(pi as never, stream);
		await pi.emit("session_shutdown", { reason: "resume" });
		stream.write(FULL_CLEAR);
		assert.deepEqual(stream.written, [FULL_CLEAR]);
	});

	it("uses reasons from settings", async () => {
		const stream = recordingStream();
		const pi = fakePi({ scrollback: { keepOn: ["resume"] } });
		extension(pi as never, stream);
		await pi.emit("session_shutdown", { reason: "resume" });
		stream.write(FULL_CLEAR);
		assert.deepEqual(stream.written, ["\x1b[2J\x1b[H"]);
	});

	it("stops filtering at the next prompt when no redraw came", async () => {
		const stream = recordingStream();
		const pi = fakePi();
		extension(pi as never, stream);
		await pi.emit("session_shutdown", { reason: "new" });
		await pi.emit("input");
		stream.write(FULL_CLEAR);
		assert.deepEqual(stream.written, [FULL_CLEAR]);
	});
});
