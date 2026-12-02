// Load a QML ".pragma library" JS file in node: strip the pragma, resolve
// ".import" lines recursively and return the module's top-level bindings.
import fs from "node:fs"
import path from "node:path"
import vm from "node:vm"

const cache = new Map()

export function load(file) {
  const abs = path.resolve(file)
  if (cache.has(abs)) return cache.get(abs)
  const src = fs.readFileSync(abs, "utf8")
  const ctx = vm.createContext({ console })
  cache.set(abs, ctx)
  const body = src.split("\n").map(line => {
    const imp = /^\.import\s+"([^"]+)"\s+as\s+(\w+)\s*$/.exec(line)
    if (imp) { ctx[imp[2]] = load(path.join(path.dirname(abs), imp[1])); return "" }
    if (/^\.pragma\s/.test(line)) return ""
    return line
  }).join("\n")
  vm.runInContext(body, ctx, { filename: abs })
  return ctx
}

export const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..")
export const mod = rel => load(path.join(root, rel))

// deepEqual across vm realms: compare as plain JSON data.
import assert from "node:assert/strict"
export const eq = (actual, expected, msg) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, msg)
