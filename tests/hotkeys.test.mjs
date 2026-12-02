import { test } from "node:test"
import assert from "node:assert/strict"
import { mod, eq } from "./load.mjs"

const H = mod("logic/Hotkeys.js")

test("parse and normalize", () => {
  assert.equal(H.normalize("shift+super + d"), "SUPER + SHIFT + D")
  assert.equal(H.normalize("CONTROL + alt + f5"), "CTRL + ALT + F5")
  assert.equal(H.normalize("SUPER + code:54"), "SUPER + code:54")
  assert.equal(H.normalize("SUPER + space"), "SUPER + SPACE")
  assert.equal(H.normalize("SUPER + DD"), "")
  assert.equal(H.normalize("HYPER + D"), "")
  assert.equal(H.normalize('SUPER + D")'), "")
  assert.equal(H.normalize(""), "")
})

test("acceptable hotkeys do not steal typing", () => {
  assert.equal(H.isAcceptable("SUPER + D"), true)
  assert.equal(H.isAcceptable("SHIFT + D"), false)
  assert.equal(H.isAcceptable("D"), false)
  assert.equal(H.isAcceptable("F9"), true)
  assert.equal(H.isAcceptable("PRINT"), true)
})

test("Qt key events, including a non-Latin layout", () => {
  const Q = H.QT
  assert.equal(H.fromQt(0x44, Q.Meta | Q.Shift, 40), "SUPER + SHIFT + D")
  assert.equal(H.fromQt(0x0432 /* Cyrillic в */, Q.Meta, 40), "SUPER + D")
  assert.equal(H.fromQt(Q.Key_F1 + 4, Q.Control | Q.Alt, 0), "CTRL + ALT + F5")
  assert.equal(H.fromQt(0x01000020 /* Shift itself */, Q.Shift, 50), "")
})

test("conflicts with hyprctl binds", () => {
  const binds = [
    { modmask: 64, key: "D", submap: "", description: "Launcher", dispatcher: "__lua" },
    { modmask: 64, key: "d", submap: "resize", description: "Other submap" },
    { modmask: 65, key: "D", submap: "", description: "Dragoman: translate screen area" },
    { modmask: 72, key: "D", submap: "", description: "" }
  ]
  eq(H.conflicts("SUPER + D", binds).map(c => c.description), ["Launcher"])
  eq(H.conflicts("SUPER + SHIFT + D", binds), [])
  eq(H.conflicts("SUPER + ALT + D", binds).length, 1)
  eq(H.conflicts("nonsense", binds), [])
})

test("duplicate hotkeys between actions", () => {
  eq(H.duplicates({ selection: "SUPER + D", ocr: "super+d", input: "", settings: "" }), ["ocr"])
})

test("generated Lua: copy-then-translate, globals, unbind on replace", () => {
  const lua = H.generateLua({ selection: "SUPER + D", ocr: "SUPER + SHIFT + D", input: "SUPER + ALT + D", settings: "" },
    { selectionSource: "copy", replace: { selection: true } })
  assert.match(lua, /local function dragoman_copy\(\)/)
  assert.match(lua, /hl\.unbind\("SUPER \+ D"\)\nhl\.bind\("SUPER \+ D", function\(\)/)
  assert.match(lua, /hl\.bind\("SUPER \+ SHIFT \+ D", hl\.dsp\.global\("dragoman:ocr"\)/)
  assert.doesNotMatch(lua, /dragoman:settings/)
  const primary = H.generateLua({ selection: "SUPER + D" }, { selectionSource: "primary" })
  assert.doesNotMatch(primary, /dragoman_copy/)
  assert.match(primary, /hl\.dsp\.global\("dragoman:selection"\)/)
})

test("generated Lua never contains unvalidated input", () => {
  const lua = H.generateLua({ selection: 'SUPER + D") os.execute("rm -rf ~', ocr: "SUPER + O" }, {})
  assert.doesNotMatch(lua, /os\.execute/)
  assert.match(lua, /SUPER \+ O/)
})

test("hyprland.lua loader line", () => {
  const src = 'require("hypr.input")\nrequire("hypr.bindings")\nrequire("hypr.looknfeel")\n'
  const out = H.withRequire(src)
  assert.match(out, /require\("hypr\.bindings"\)\npcall\(require, "hypr\.dragoman"\)/)
  assert.equal(H.isRequired(out), true)
  assert.equal(H.withRequire(out), out)
  assert.equal(H.isRequired("-- pcall(require, \"hypr.dragoman\")"), false)
  assert.equal(H.isRequired("require \"hypr.dragoman\""), true)
  assert.match(H.withRequire("-- empty"), /\npcall\(require, "hypr\.dragoman"\).*\n$/)
})
