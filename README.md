# pi-scrollback

Keep your terminal scrollback when you start a new session in [pi](https://pi.dev).

After `/new`, pi redraws the whole screen and sends `\x1b[3J`, which erases the terminal's scrollback. You lose the old chat, even though it is still useful to read. This extension drops that one erase, so you can scroll up and see the previous session.

```bash
pi install npm:pi-scrollback
```

## Needs regular TUI mode

This only helps in regular mode:

```json
{ "tuiMode": "regular" }
```

pi's default mode is `fullscreen`, which uses the terminal's alternate screen. The alternate screen has no terminal scrollback at all, so there is nothing to keep.

## Choose which session changes keep scrollback

By default only `/new` keeps scrollback. Add other session changes in `settings.json`:

```json
{ "scrollback": { "keepOn": ["new", "resume", "fork"] } }
```

| reason | commands |
|---|---|
| `new` | `/new`, and extension commands that start a new session |
| `resume` | `/resume` |
| `fork` | `/fork`, `/clone` |
| `reload` | `/reload` |

## How it works

When a session ends for a reason in `keepOn`, the extension arms a filter on stdout. The filter removes `\x1b[3J` from the next redraw and then turns itself off. If no redraw comes (a short session fits on screen and does not need one), the filter turns off at your next prompt.

Screen resizes and `ctrl+o` also erase scrollback. They are not session changes, so this extension leaves them alone.

## Development

```bash
npm test
pi --tui-mode regular -e ./extensions/scrollback.ts
```

`test/pi-tui.test.ts` checks that the installed `@earendil-works/pi-tui` still erases scrollback with `\x1b[3J`. After a pi release, run `npm update && npm test` to catch a change.

## License

MIT
