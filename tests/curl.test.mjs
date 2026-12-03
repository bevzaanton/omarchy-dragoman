import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import http from "node:http"
import { spawn } from "node:child_process"
import { mod, root, eq } from "./load.mjs"

const C = mod("logic/Curl.js")
const L = mod("logic/Limits.js")
const helper = root + "/bin/dragoman-http"

// ---- config ---------------------------------------------------------------

test("config quotes every value and never splits headers", () => {
  const cfg = C.config({
    method: "POST", url: "https://api.example/v1?a=1&b=[2]",
    headers: { "Content-Type": "application/json", Authorization: "Bearer k\"ey\\" },
    body: "{\"text\":\"line1\nline2\ttab \\\" quote\"}"
  })
  assert.equal(String(cfg),
    'url = "https://api.example/v1?a=1&b=[2]"\n' +
    'request = "POST"\n' +
    'header = "Content-Type: application/json"\n' +
    'header = "Authorization: Bearer k\\"ey\\\\"\n' +
    'data-raw = "{\\"text\\":\\"line1\\nline2\\ttab \\\\\\" quote\\"}"\n')
})

test("config refuses what it should not send", () => {
  assert.equal(C.config({ method: "DELETE", url: "https://x" }), null)
  assert.equal(C.config({ url: "file:///etc/passwd" }), null)
  assert.equal(C.config({ url: "https://x y" }), null)
  assert.equal(C.config({ url: "https://x", headers: { "X-A": "1\r\nX-B: 2" } }), null)
  assert.equal(C.config({ url: "https://x", headers: { "Bad Name": "1" } }), null)
})

test("argv carries only the helper and our own numbers", () => {
  eq(C.argv("/p/bin/dragoman-http", 12000), ["/p/bin/dragoman-http", String(L.MAX_RESPONSE_BYTES), "12"])
  eq(C.argv("/h", 45001), ["/h", String(L.MAX_RESPONSE_BYTES), "46"])
})

test("result maps curl outcomes", () => {
  eq(C.result(0, "{}", "200"), { status: 200, body: "{}" })
  eq(C.result(0, "", "429"), { status: 429, body: "" })
  assert.equal(C.result(63, "", "").error, "response too large")
  assert.equal(C.result(23, "x", "").error, "response too large")
  assert.equal(C.result(28, "", "").error, "timeout")
  assert.equal(C.result(6, "", "000").error, "no connection")
  assert.equal(C.result(0, "", "000").error, "no connection")
  assert.equal(C.result(0, "x".repeat(L.MAX_RESPONSE_BYTES + 1), "200").error, "response too large")
})

test("utf8Length counts bytes", () => {
  assert.equal(C.utf8Length("abc"), 3)
  assert.equal(C.utf8Length("ї"), 2)
  assert.equal(C.utf8Length("文"), 3)
  assert.equal(C.utf8Length("😀"), 4)
})

// ---- the helper against a local server -------------------------------------------

let server, base
before(async () => {
  server = http.createServer((req, res) => {
    let body = ""
    req.on("data", d => { body += d })
    req.on("end", () => {
      if (req.url === "/echo") {
        res.writeHead(200, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ method: req.method, auth: req.headers.authorization || "", body }))
      } else if (req.url === "/declared") {
        res.writeHead(200, { "Content-Length": String(L.MAX_RESPONSE_BYTES * 6) })
        const chunk = "x".repeat(65536)
        const pump = () => { if (!res.destroyed && res.write(chunk)) setImmediate(pump); else if (!res.destroyed) res.once("drain", pump) }
        pump()
        res.on("close", () => {})
      } else if (req.url === "/endless") {
        res.writeHead(200)  // chunked, no length
        const chunk = "y".repeat(65536)
        let sent = 0
        const pump = () => {
          while (!res.destroyed && sent < 200 * 1024 * 1024) { sent += chunk.length; if (!res.write(chunk)) return res.once("drain", pump) }
          if (!res.destroyed) res.end()
        }
        pump()
      } else if (req.url === "/slow") {
        setTimeout(() => { if (!res.destroyed) res.end("late") }, 4000)
      } else if (req.url === "/redirect") {
        res.writeHead(307, { Location: "/echo" }); res.end()
      } else if (req.url === "/limited") {
        res.writeHead(429); res.end("too many")
      } else {
        res.writeHead(404); res.end()
      }
    })
  })
  await new Promise(r => server.listen(0, "127.0.0.1", r))
  base = "http://127.0.0.1:" + server.address().port
})
after(() => { server.closeAllConnections(); server.close() })

function run(req, seconds = 10) {
  return new Promise(resolve => {
    const p = spawn(helper, [String(L.MAX_RESPONSE_BYTES), String(seconds)])
    let out = "", err = "", bytes = 0
    p.stdout.on("data", d => { bytes += d.length; out += d })
    p.stderr.on("data", d => { err += d })
    p.on("close", code => resolve({ code, out, err, bytes, r: C.result(code, out, err), argv: p.spawnargs }))
    p.stdin.end(C.config(req))
  })
}

test("helper sends method, key and body from stdin, not argv", async () => {
  const body = "{\"text\":\"@/etc/passwd \\\"q\\\" ї\"}"
  const x = await run({ method: "POST", url: base + "/echo", headers: { Authorization: "Bearer s3cret" }, body })
  assert.equal(x.r.status, 200)
  eq(JSON.parse(x.r.body), { method: "POST", auth: "Bearer s3cret", body })
  assert.ok(!x.argv.join(" ").includes("s3cret"))
})

test("helper reports HTTP errors with their status", async () => {
  eq((await run({ url: base + "/limited" })).r, { status: 429, body: "too many" })
})

test("helper refuses a declared body over budget without reading it", async () => {
  const x = await run({ url: base + "/declared" })
  assert.equal(x.r.error, "response too large")
  assert.ok(x.bytes <= L.MAX_RESPONSE_BYTES + 1, "read " + x.bytes)
})

test("helper cuts an endless body at the budget", async () => {
  const x = await run({ url: base + "/endless" })
  assert.equal(x.r.error, "response too large")
  assert.ok(x.bytes <= L.MAX_RESPONSE_BYTES + 1, "read " + x.bytes)
})

test("helper times out", async () => {
  const x = await run({ url: base + "/slow" }, 1)
  assert.equal(x.r.error, "timeout")
})

test("helper never follows a redirect", async () => {
  const x = await run({ method: "POST", url: base + "/redirect", headers: { Authorization: "Bearer s3cret" }, body: "text" })
  eq(x.r, { status: 307, body: "" })
})
