# Dragoman

A translator for the [Omarchy](https://omarchy.org) shell, in three ways:

| Hotkey (default) | What it does |
|---|---|
| `Super + D` | Translate the selected text |
| `Super + Shift + D` | Select a screen area; its text is recognised (OCR) and translated |
| `Super + Alt + D` | Open the translator and type; it translates when you stop typing |

The popup is a native Omarchy shell overlay: it follows your theme, animation
setting and Omarchy language, and it shows above fullscreen games without
knocking them out of fullscreen. `Esc` always closes it.

## Languages

Dragoman is not tied to any language pair. In settings you pick **your
language** and a **second language**. With the target set to *Auto*, text in
your language is translated into the second one and everything else into
yours. Any of 40 languages can also be picked directly in the popup.

## Services

| Service | Key | Notes |
|---|---|---|
| DuckDuckGo via [Mozhi](https://codeberg.org/aryak/mozhi) | none | default, works right after install; public instances, editable list |
| DeepL | required (the free key ends in `:fx`) | add a key and pick it as the default for the best quality |
| Google | none | unofficial endpoint; may answer 429 on shared IPs |
| Any OpenAI-compatible LLM | optional | OpenAI, OpenRouter, or a local Ollama / LM Studio |

When a service fails (rate limit, network, rejected key, unsupported
language), Dragoman tries the next one in your fallback order and says so in
the status line, e.g. `Google: rate limited (429) · translated by DuckDuckGo`.
Fallback can be turned off. You can also switch service from the popup to
translate the same text again.

## Install

```bash
omarchy plugin add https://github.com/bevzaanton/omarchy-dragoman --enable
```

Then open the translator settings (the gear in the popup, or
`omarchy-shell shell summon io.github.bevzaanton.dragoman '{"mode":"settings"}'`)
and press **Connect to Hyprland**. That adds one line to
`~/.config/hypr/hyprland.lua` (a backup is saved next to it) which loads the
generated `~/.config/hypr/dragoman.lua`. Hotkeys are changed in settings; if a
key is already taken you see by what and can choose to replace it.

### Dependencies

- `wl-clipboard` — reading the selection, copying the translation
- `slurp`, `grim`, `tesseract` and `tesseract-data-<lang>` for each language
  you want to recognise — screen-area translation
- `hyprpicker` (optional) — freezes the screen while you select an area

All are in the Arch repositories; Omarchy ships most of them.

## Where things are kept

- `~/.config/dragoman/config.json` — settings
- `~/.config/dragoman/keys.json` — API keys, created readable only by you
  (`$DEEPL_AUTH_KEY` is used when no DeepL key is saved)
- `~/.config/hypr/dragoman.lua` — generated hotkeys

## Privacy

Text you translate is sent to the service you use, and only there. An LLM key
is sent only to the base URL it was saved for. Nothing is sent in the
background. Translations are shown as plain text, never as rich text.

## Remove

```bash
omarchy plugin remove io.github.bevzaanton.dragoman
sed -i '/hypr\.dragoman/d' ~/.config/hypr/hyprland.lua
rm -f ~/.config/hypr/dragoman.lua
rm -rf ~/.config/dragoman        # settings and API keys
hyprctl reload
```

## Development

```bash
node tests/run.mjs          # unit tests, no Quickshell needed
node tests/live.mjs mozhi   # smoke test against a real service
tools/dev-reload            # load this checkout into the running shell
```

The translation logic lives in plain JavaScript (`logic/`, `providers/`) so it
can be tested outside the shell; the QML files only draw and wire it.

## License

MIT
