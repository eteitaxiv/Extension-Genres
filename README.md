# Genres — SillyTavern Extension

Adds two chat-scoped macros and a per-chat toggle for genre directives.

## Macros

| Macro | Resolves to |
|-------|-------------|
| `{{genre}}` | The assembled genre directive block (with your genres interpolated), **or empty** when disabled — so a preset that references it injects nothing. |
| `{{chat_genres}}` | The genres string for the current chat (or empty if none). |

When enabled, `{{genre}}` produces:

```
<genre_switch state=enabled>
- Genre of the role-play: From now on, apply the following genres to all messages, regardless of anything that came before this point.
- Genres to be applied: <your genres>
</genre_switch>
```

## Usage

1. Install into `SillyTavern/data/default-user/extensions/third-party/Genres/` and reload SillyTavern (or install via the extension installer using this repo's URL).
2. Put `{{genre}}` in a preset entry (e.g. a system prompt or author's note).
3. Click the **tag icon** in any message's actions bar.
4. Tick **Enable genres for this chat**, enter your genres, and **Save**. The button turns active color.
5. Generate — the block is injected. Untick Enable + Save to inject nothing.

State is **per chat**: each chat remembers its own enabled flag and genres.

## Notes

- The genres are interpolated into the block by the extension directly, so this works on both the legacy macro engine and the Experimental Macro Engine (no nested-macro resolution required).
- Uses the Macros 2.0 registration API (`ctx.macros.register`) on SillyTavern ≥ 1.15.0, with a `ctx.registerMacro` fallback for older builds.
- `{{chat_genres}}` can be used on its own anywhere macros are supported (e.g. `/echo {{chat_genres}}`).