import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// Escape sequence that erases the terminal's scrollback. Pi's regular-mode TUI
// sends it with every full redraw, including the one after /new.
const ERASE_SCROLLBACK = "\x1b[3J";
const DEFAULT_KEEP_ON = ["new"];

// Stored on the stream itself, because pi reloads extensions on every session
// change and the filter must stay armed across that reload.
const FILTER = Symbol.for("pi-scrollback.filter");

type Writable = { write: (chunk: string, ...rest: never[]) => boolean };

export type Filter = { arm(): void; disarm(): void };

export function installFilter(stream: Writable): Filter {
	const holder = stream as Writable & { [FILTER]?: Filter };
	const installed = holder[FILTER];
	if (installed) return installed;

	let armed = false;
	const write = stream.write.bind(stream);
	stream.write = (chunk, ...rest) => {
		if (armed && typeof chunk === "string" && chunk.includes(ERASE_SCROLLBACK)) {
			armed = false;
			return write(chunk.replace(ERASE_SCROLLBACK, ""), ...rest);
		}
		return write(chunk, ...rest);
	};

	const filter: Filter = {
		arm: () => {
			armed = true;
		},
		disarm: () => {
			armed = false;
		},
	};
	holder[FILTER] = filter;
	return filter;
}

// Session-change reasons (as sent with session_shutdown) that keep scrollback.
// Configured in settings.json as { "scrollback": { "keepOn": ["new", "resume"] } }.
export function keepOnReasons(settings: Record<string, unknown>): string[] {
	const keepOn = (settings.scrollback as { keepOn?: unknown } | undefined)?.keepOn;
	const valid = Array.isArray(keepOn) && keepOn.every((reason) => typeof reason === "string");
	return valid ? keepOn : DEFAULT_KEEP_ON;
}

export default function (pi: ExtensionAPI, stream: Writable = process.stdout as unknown as Writable) {
	const filter = installFilter(stream);

	pi.on("session_shutdown", async (event) => {
		const settings = pi.getSettings() as unknown as Record<string, unknown>;
		if (keepOnReasons(settings).includes(event.reason)) filter.arm();
	});

	// A short session needs no full redraw, so no erase may come. Stop waiting
	// at the next prompt so a later redraw (resize, ctrl+o) behaves as usual.
	pi.on("input", async () => {
		filter.disarm();
	});
}
