.pragma library

// Hotkeys: canonical "SUPER + SHIFT + D" strings, conversion from Qt key
// events, conflict checks against `hyprctl binds -j`, and the generated
// ~/.config/hypr/dragoman.lua.

var MOD_ORDER = ["SUPER", "CTRL", "ALT", "SHIFT"]
var MOD_ALIASES = { SUPER: "SUPER", WIN: "SUPER", LOGO: "SUPER", META: "SUPER", MOD4: "SUPER",
                    CTRL: "CTRL", CONTROL: "CTRL", ALT: "ALT", MOD1: "ALT", SHIFT: "SHIFT" }
var MODMASK = { SHIFT: 1, CTRL: 4, ALT: 8, SUPER: 64 }
var ACTIONS = ["selection", "ocr", "input", "settings"]
var DESCRIPTIONS = {
  selection: "Dragoman: translate selection",
  ocr: "Dragoman: translate screen area",
  input: "Dragoman: translator",
  settings: "Dragoman: settings"
}

// Named keys a hotkey may use besides letters and digits (Hyprland names).
var NAMED = ["SPACE", "RETURN", "TAB", "PRINT", "INSERT", "DELETE", "HOME", "END", "PAGE_UP", "PAGE_DOWN",
             "UP", "DOWN", "LEFT", "RIGHT", "COMMA", "PERIOD", "SLASH", "SEMICOLON", "APOSTROPHE",
             "BRACKETLEFT", "BRACKETRIGHT", "MINUS", "EQUAL", "GRAVE", "BACKSLASH"]

function isFunctionKey(k) { return /^F([1-9]|1[0-9]|2[0-4])$/.test(k) }

function validKey(k) {
  return /^[A-Z0-9]$/.test(k) || isFunctionKey(k) || NAMED.indexOf(k) >= 0 || /^code:\d{1,3}$/.test(k)
}

// "super+shift + d" -> { mods: ["SUPER","SHIFT"], key: "D" }, or null.
function parse(str) {
  var s = String(str || "").trim()
  if (!s) return null
  var parts = s.split("+").map(function(p) { return p.trim() }).filter(function(p) { return p !== "" })
  if (parts.length === 0) return null
  var mods = []
  for (var i = 0; i < parts.length - 1; i++) {
    var m = MOD_ALIASES[parts[i].toUpperCase()]
    if (!m) return null
    if (mods.indexOf(m) < 0) mods.push(m)
  }
  var last = parts[parts.length - 1]
  var key = /^code:/i.test(last) ? last.toLowerCase() : last.toUpperCase()
  if (!validKey(key)) return null
  mods.sort(function(a, b) { return MOD_ORDER.indexOf(a) - MOD_ORDER.indexOf(b) })
  return { mods: mods, key: key }
}

function format(p) {
  return p ? p.mods.concat([p.key]).join(" + ") : ""
}

function normalize(str) { return format(parse(str)) }

// A hotkey must not steal ordinary typing: letters, digits and named keys
// need SUPER, CTRL or ALT. Function keys and Print may stand alone.
function isAcceptable(str) {
  var p = parse(str)
  if (!p) return false
  if (isFunctionKey(p.key) || p.key === "PRINT") return true
  return p.mods.some(function(m) { return m !== "SHIFT" })
}

function modmask(p) {
  var n = 0
  for (var i = 0; i < p.mods.length; i++) n |= MODMASK[p.mods[i]]
  return n
}

// Qt key event -> canonical string, or "" for a bare modifier / unknown key.
// Numeric Qt constants keep this testable outside QML.
var QT = {
  Shift: 0x02000000, Control: 0x04000000, Alt: 0x08000000, Meta: 0x10000000,
  Key_Space: 0x20, Key_Tab: 0x01000001, Key_Return: 0x01000004, Key_Enter: 0x01000005,
  Key_Insert: 0x01000006, Key_Delete: 0x01000007, Key_Print: 0x01000009,
  Key_Home: 0x01000010, Key_End: 0x01000011, Key_Left: 0x01000012, Key_Up: 0x01000013,
  Key_Right: 0x01000014, Key_Down: 0x01000015, Key_PageUp: 0x01000016, Key_PageDown: 0x01000017,
  Key_F1: 0x01000030, Key_F24: 0x01000047,
  Key_Comma: 0x2c, Key_Minus: 0x2d, Key_Period: 0x2e, Key_Slash: 0x2f, Key_Semicolon: 0x3b,
  Key_Equal: 0x3d, Key_BracketLeft: 0x5b, Key_Backslash: 0x5c, Key_BracketRight: 0x5d,
  Key_Apostrophe: 0x27, Key_QuoteLeft: 0x60
}

function keyNameFromQt(key) {
  if (key >= 0x41 && key <= 0x5a) return String.fromCharCode(key)
  if (key >= 0x30 && key <= 0x39) return String.fromCharCode(key)
  if (key >= QT.Key_F1 && key <= QT.Key_F24) return "F" + (key - QT.Key_F1 + 1)
  var map = {}
  map[QT.Key_Space] = "SPACE"; map[QT.Key_Tab] = "TAB"; map[QT.Key_Return] = "RETURN"; map[QT.Key_Enter] = "RETURN"
  map[QT.Key_Insert] = "INSERT"; map[QT.Key_Delete] = "DELETE"; map[QT.Key_Print] = "PRINT"
  map[QT.Key_Home] = "HOME"; map[QT.Key_End] = "END"; map[QT.Key_Left] = "LEFT"; map[QT.Key_Up] = "UP"
  map[QT.Key_Right] = "RIGHT"; map[QT.Key_Down] = "DOWN"; map[QT.Key_PageUp] = "PAGE_UP"; map[QT.Key_PageDown] = "PAGE_DOWN"
  map[QT.Key_Comma] = "COMMA"; map[QT.Key_Minus] = "MINUS"; map[QT.Key_Period] = "PERIOD"; map[QT.Key_Slash] = "SLASH"
  map[QT.Key_Semicolon] = "SEMICOLON"; map[QT.Key_Equal] = "EQUAL"; map[QT.Key_BracketLeft] = "BRACKETLEFT"
  map[QT.Key_Backslash] = "BACKSLASH"; map[QT.Key_BracketRight] = "BRACKETRIGHT"
  map[QT.Key_Apostrophe] = "APOSTROPHE"; map[QT.Key_QuoteLeft] = "GRAVE"
  return map[key] || ""
}

// With a non-Latin layout active Qt reports the layout's letter (e.g. Cyrillic
// "В" for the D key). nativeScanCode (evdev + 8) recovers the physical key, so
// the hotkey works whatever layout is active.
function physicalLetter(scanCode) {
  var rows = { 24: "QWERTYUIOP", 38: "ASDFGHJKL", 52: "ZXCVBNM" }
  for (var start in rows) {
    var i = scanCode - Number(start)
    if (i >= 0 && i < rows[start].length) return rows[start].charAt(i)
  }
  return ""
}

function fromQt(key, modifiers, scanCode) {
  var name = keyNameFromQt(key)
  if (!name && scanCode) name = physicalLetter(scanCode)
  if (!name) return ""
  var mods = []
  if (modifiers & QT.Meta) mods.push("SUPER")
  if (modifiers & QT.Control) mods.push("CTRL")
  if (modifiers & QT.Alt) mods.push("ALT")
  if (modifiers & QT.Shift) mods.push("SHIFT")
  return format({ mods: mods, key: name })
}

// Bindings in the default submap that use the same keys, except ours.
//   binds: parsed `hyprctl binds -j`
function conflicts(combo, binds) {
  var p = parse(combo)
  if (!p || !Array.isArray(binds)) return []
  var mask = modmask(p)
  var out = []
  for (var i = 0; i < binds.length; i++) {
    var b = binds[i]
    if (!b || (b.submap && b.submap !== "")) continue
    if (Number(b.modmask) !== mask) continue
    if (String(b.key || "").toUpperCase() !== p.key.toUpperCase()) continue
    var d = String(b.description || "")
    if (d.indexOf("Dragoman:") === 0) continue
    out.push({ description: d.slice(0, 120), dispatcher: String(b.dispatcher || "").slice(0, 60), arg: String(b.arg || "").slice(0, 120) })
  }
  return out
}

// Hotkeys whose keys collide with each other.
function duplicates(hotkeys) {
  var seen = {}, out = []
  for (var i = 0; i < ACTIONS.length; i++) {
    var n = normalize(hotkeys[ACTIONS[i]])
    if (!n) continue
    if (seen[n]) out.push(ACTIONS[i])
    else seen[n] = ACTIONS[i]
  }
  return out
}

function luaString(s) {
  return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n") + '"'
}

// The generated Hyprland file.
//   hotkeys: { action: "SUPER + D" | "" }
//   opts.selectionSource: "copy" (send Ctrl+C first) | "primary"
//   opts.replace: { action: true } to unbind whatever held those keys
function generateLua(hotkeys, opts) {
  opts = opts || {}
  var replace = opts.replace || {}
  var lines = [
    "-- Generated by the Dragoman Omarchy plugin. Change these hotkeys in",
    "-- Dragoman's settings; edits made here are overwritten.",
    "-- Loaded from hyprland.lua with: pcall(require, \"hypr.dragoman\")",
    "",
    "local function dragoman(action)",
    "  hl.dispatch(hl.dsp.global(\"dragoman:\" .. action))",
    "end",
    ""
  ]
  var useCopy = !!normalize(hotkeys && hotkeys.selection) && opts.selectionSource !== "primary"
  if (useCopy) lines.push(
    "-- Copy the selection the way Omarchy's universal copy does (Ctrl+Shift+C in",
    "-- terminals, Ctrl+C elsewhere), by physical key so any layout works.",
    "local function dragoman_copy()",
    "  local w = hl.get_active_window()",
    "  local terminal = false",
    "  for _, tag in ipairs((w and w.tags) or {}) do",
    "    if tag:gsub(\"%*$\", \"\") == \"terminal\" then terminal = true end",
    "  end",
    "  local mods = terminal and \"CTRL SHIFT\" or \"CTRL\"",
    "  hl.dispatch(hl.dsp.send_key_state({ mods = mods, key = \"code:54\", state = \"down\" }))",
    "  hl.timer(function()",
    "    hl.dispatch(hl.dsp.send_key_state({ mods = mods, key = \"code:54\", state = \"up\" }))",
    "  end, { timeout = 50, type = \"oneshot\" })",
    "end",
    "")
  for (var i = 0; i < ACTIONS.length; i++) {
    var action = ACTIONS[i]
    var combo = normalize(hotkeys && hotkeys[action])
    if (!combo) continue
    if (replace[action]) lines.push("hl.unbind(" + luaString(combo) + ")")
    var desc = luaString(DESCRIPTIONS[action])
    if (action === "selection" && useCopy) {
      lines.push("hl.bind(" + luaString(combo) + ", function()")
      lines.push("  dragoman_copy()")
      lines.push("  hl.timer(function() dragoman(\"selection\") end, { timeout = 250, type = \"oneshot\" })")
      lines.push("end, { description = " + desc + " })")
    } else {
      lines.push("hl.bind(" + luaString(combo) + ", hl.dsp.global(\"dragoman:" + action + "\"), { description = " + desc + " })")
    }
  }
  return lines.join("\n") + "\n"
}

// hyprland.lua already loads the generated file?
function isRequired(hyprlandLua) {
  return String(hyprlandLua || "").split("\n").some(function(l) {
    return !/^\s*--/.test(l) && /require\s*[(,]?\s*["']hypr\.dragoman["']/.test(l)
  })
}

// hyprland.lua with the loader line added after the user's bindings (so our
// unbinds win), or at the end. Unchanged when already present.
function withRequire(hyprlandLua) {
  var src = String(hyprlandLua || "")
  if (isRequired(src)) return src
  var line = "pcall(require, \"hypr.dragoman\")  -- Dragoman translator hotkeys"
  var lines = src.split("\n")
  for (var i = lines.length - 1; i >= 0; i--) {
    if (/^\s*require\s*\(?\s*["']hypr\.bindings["']/.test(lines[i])) {
      lines.splice(i + 1, 0, line)
      return lines.join("\n")
    }
  }
  return src.replace(/\n*$/, "\n") + line + "\n"
}
