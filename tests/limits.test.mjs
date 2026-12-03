import { test } from "node:test"
import assert from "node:assert/strict"
import { mod } from "./load.mjs"

const L = mod("logic/Limits.js")

test("a declared Content-Length over budget is refused before the body", () => {
  assert.equal(L.declaredTooLarge(String(L.MAX_RESPONSE_BYTES + 1)), true)
  assert.equal(L.declaredTooLarge("3000000"), true)
  assert.equal(L.declaredTooLarge(String(L.MAX_RESPONSE_BYTES)), false)
  assert.equal(L.declaredTooLarge("1234"), false)
})

test("a missing or malformed Content-Length falls back to counting", () => {
  for (const v of [undefined, null, "", "  ", "-5", "1e9", "abc", "12, 34"]) assert.equal(L.declaredTooLarge(v), false, String(v))
})

test("the received size is measured against the character budget", () => {
  assert.equal(L.receivedTooLarge(L.MAX_RESPONSE_CHARS), false)
  assert.equal(L.receivedTooLarge(L.MAX_RESPONSE_CHARS + 1), true)
  assert.equal(L.MAX_RESPONSE_BYTES, L.MAX_RESPONSE_CHARS * 4)
})
