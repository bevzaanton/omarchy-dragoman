<p align="center">
  <img src="docs/logo.svg" alt="" width="112">
</p>

<h1 align="center">Dragoman</h1>

<p align="center">
  Translate the selection, a screen area or whatever you type,<br>
  right inside the <a href="https://omarchy.org">Omarchy</a> shell.
</p>

<p align="center">
  <a href="https://omarchy.org"><img src="https://img.shields.io/badge/Omarchy-shell%20plugin-1a1b26?style=flat-square" alt="Omarchy shell plugin"></a>
  <img src="https://img.shields.io/badge/Hyprland-Quickshell-1a1b26?style=flat-square" alt="Hyprland · Quickshell">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1a1b26?style=flat-square" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#why-dragoman">Why Dragoman</a> ·
  <a href="#features">Features</a> ·
  <a href="#install">Install</a> ·
  <a href="#use">Use</a> ·
  <a href="#services">Services</a> ·
  <a href="#settings">Settings</a> ·
  <a href="#privacy-and-safety">Privacy</a> ·
  <a href="#remove">Remove</a>
</p>

Press `Super + D` on any selected text and a translation card opens over your
desktop. It looks like the rest of Omarchy because it *is* part of Omarchy: a
native shell overlay that follows your theme, animation setting and Omarchy
language, and stays on top even over fullscreen games. Works out of the box,
no API key needed.

<p align="center">
  <img src="preview.png" alt="Dragoman translating a German notice into English">
</p>

## Why Dragoman

- **Translate right in the game.** Stuck on a quest line, an item name or a
  subtitle? Press `Super + Shift + D`, drag over the text and the translation
  shows up on top of the game. The game stays in fullscreen, the screen is
  frozen while you select so moving scenes and fading subtitles hold still,
  and `Esc` takes you straight back. While the card is open, your keys go to
  it, not to the game.
- **Reads any language on screen.** Screen text is recognised by Tesseract in
  whatever languages you choose (Japanese, Korean, Polish, Arabic…), not just
  English. Lines broken by the screen layout are joined back into sentences
  before translation.
- **Works the moment it is installed.** The default service needs no account
  and no key. Add DeepL or an LLM later if you want better quality.
- **Never leaves you with an error.** When a service hits its limit or goes
  down, the next one translates instead, and the status line says who failed,
  why, and who stepped in:
  `Google: rate limited (429) · translated by DuckDuckGo · from English`.
- **Knows which way to translate.** Set your language once. Text in it goes
  to your second language, and everything else comes back into yours, with no
  swapping of directions by hand.
- **Part of the shell, not another app.** It opens instantly from Omarchy's
  own shell, with no extra background process, no Python and nothing to
  build. It follows your theme, and its hotkeys are set in its own settings,
  which check for conflicts with your existing bindings.

## Features

- **Three ways in.** Translate the selected text, select a screen area and
  translate the text in it (OCR), or open the card and type: it translates
  when you stop typing.
- **41 languages**, picked directly in the card or left on *Auto*.
- **Several services, one card.** DuckDuckGo (via Mozhi), DeepL, Google, or any
  OpenAI-compatible LLM, including a local Ollama. Switch service right in the
  card to translate the same text again.
- **Hotkeys you record in settings.** Dragoman shows what already uses a key,
  asks before replacing it, and rolls back if Hyprland rejects the change.
- **Keyboard first.** `Esc` always closes, `Ctrl + Enter` translates now,
  `Ctrl + Shift + C` copies the translation.
- **English and Ukrainian UI**, chosen from your Omarchy language.

## Install

```bash
omarchy plugin add https://github.com/bevzaanton/omarchy-dragoman --enable
```

Then connect the hotkeys:

1. Open the settings: the gear in the card, or
   `omarchy-shell shell summon io.github.bevzaanton.dragoman '{"mode":"settings"}'`.
2. In **Hotkeys**, press **Connect to Hyprland**.

This adds one line to `~/.config/hypr/hyprland.lua` (a backup is saved next to
it) that loads the generated `~/.config/hypr/dragoman.lua`. Dragoman never
touches your Hyprland config without that button.

### Requirements

| Package | Needed for |
|---|---|
| `curl` | talking to the translation services (part of every Arch install) |
| `wl-clipboard` | reading the selection, copying the translation |
| `slurp`, `grim`, `tesseract` | translating a screen area |
| `tesseract-data-<lang>` | each language you want to recognise on screen |
| `hyprpicker` *(optional)* | freezing the screen while you select an area |

All are in the Arch repositories, and Omarchy ships most of them. Missing ones
are named in the card when you need them.

## Use

| Hotkey (default) | What it does |
|---|---|
| `Super + D` | Translate the selected text |
| `Super + Shift + D` | Select a screen area and translate the text in it |
| `Super + Alt + D` | Open the card and type |

The card itself:

| Key | Action |
|---|---|
| `Esc` | Close |
| `Ctrl + Enter` | Translate now |
| `Ctrl + Shift + C` | Copy the translation |

The selection is copied the way Omarchy's universal copy does it
(`Ctrl + Shift + C` in terminals, `Ctrl + C` elsewhere). If you prefer, switch
to the primary selection in settings and nothing gets copied.

## Services

| Service | Key | Notes |
|---|---|---|
| **DuckDuckGo** via [Mozhi](https://codeberg.org/aryak/mozhi) | none | The default. Uses public Mozhi instances; you can edit the list. |
| **DeepL** | required (free keys end in `:fx`) | The best quality. Add a key and make it the default. |
| **Google** | none | Unofficial endpoint, marked unstable: may answer 429 on shared IPs. |
| **LLM** | optional | Any OpenAI-compatible API: OpenAI, OpenRouter, a local Ollama or LM Studio. |

Fallback order is yours to set, and fallback can be turned off. Services
without a key are skipped quietly.

## Settings

Open them from the gear in the card. Changes are saved as you make them;
hotkeys take effect when you press **Apply hotkeys**.

- **Languages:** your language, the second one, and the typing delay.
- **Services:** default service, fallback on/off and order, DeepL key, Mozhi
  instances, LLM base URL, model and key.
- **Hotkeys:** record, clear or restore the defaults; see conflicts; choose
  how the selection is read.
- **Screen text:** which languages to recognise, and whether to freeze the
  screen while selecting.
- **Other:** close the card after copying.

<p align="center">
  <img src="docs/settings.png" alt="Dragoman settings" width="560">
</p>

## Privacy and safety

- Text is sent only to the service that translates it, and only when you ask.
  Nothing runs in the background.
- API keys live in `~/.config/dragoman/keys.json`, readable only by you. They
  never appear in command lines or in Omarchy's `shell.json`.
  (`$DEEPL_AUTH_KEY` is used when no DeepL key is saved.)
- An LLM key is sent only to the base URL it was saved for. Plain `http://` is
  allowed only for `localhost`.
- Requests go through `curl`, which gets the whole request, keys included, on
  stdin, never on its command line. Responses are cut at 512 KB before they
  reach the shell, and every request has a timeout.
- Translations are always shown as plain text, never as rich text.

## Files

| Path | Contents |
|---|---|
| `~/.config/dragoman/config.json` | Settings |
| `~/.config/dragoman/keys.json` | API keys (mode `0600`) |
| `~/.config/hypr/dragoman.lua` | Generated hotkeys; change them in settings |

## Update

```bash
omarchy plugin update io.github.bevzaanton.dragoman
```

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
tools/make-preview          # rebuild preview.png from docs/card.png
```

Translation logic is plain JavaScript (`logic/`, `providers/`), so it is
tested outside the shell; the QML files only draw and wire it.

## License

[MIT](LICENSE)
