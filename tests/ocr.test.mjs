import { test } from "node:test"
import assert from "node:assert/strict"
import { mod, eq } from "./load.mjs"

const O = mod("logic/OcrText.js")

test("joins lines broken inside a paragraph", () => {
  assert.equal(O.clean("This is a long\nsentence that wraps\nacross lines."), "This is a long sentence that wraps across lines.")
})
test("keeps breaks after sentence punctuation and blank lines", () => {
  assert.equal(O.clean("Title:\nFirst line.\nSecond\n\nNew paragraph"), "Title:\nFirst line.\nSecond\n\nNew paragraph")
})
test("undoes hyphenation in Latin and Cyrillic", () => {
  assert.equal(O.clean("trans-\nlation works"), "translation works")
  assert.equal(O.clean("пере-\nклад"), "переклад")
  assert.equal(O.clean("Jean-\nPaul"), "Jean- Paul")   // capital: a real hyphenated name
})
test("strips form feeds, CRLF, extra blank lines and spaces", () => {
  assert.equal(O.clean("a  b\r\nc\n\n\n\nd\f"), "a b c\n\nd")
  assert.equal(O.clean("  \n\f"), "")
})
