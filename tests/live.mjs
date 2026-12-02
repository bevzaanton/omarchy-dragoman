// Manual smoke test against real services: node tests/live.mjs [provider...]
// Not part of the unit suite (network, rate limits). Reads the DeepL key from
// ~/.config/dragoman/keys.json, ~/.config/quicktr/deepl.key or $DEEPL_AUTH_KEY.
import fs from "node:fs"
import os from "node:os"
import { mod } from "./load.mjs"

const Chain = mod("logic/Chain.js"), Direction = mod("logic/Direction.js")
const providers = { deepl: mod("providers/DeepL.js"), google: mod("providers/Google.js"), mozhi: mod("providers/Mozhi.js"), openai: mod("providers/OpenAI.js") }

function deeplKey() {
  const tryRead = p => { try { return fs.readFileSync(p, "utf8") } catch { return "" } }
  const k = JSON.parse(tryRead(os.homedir() + "/.config/dragoman/keys.json") || "{}").deepl
  return (k || tryRead(os.homedir() + "/.config/quicktr/deepl.key") || process.env.DEEPL_AUTH_KEY || "").trim()
}

async function execute(req, cb) {
  try {
    const ctl = AbortSignal.timeout(req.timeout || 12000)
    const r = await fetch(req.url, { method: req.method, headers: req.headers, body: req.body, signal: ctl })
    cb({ status: r.status, body: await r.text() })
  } catch (e) { cb({ status: 0, body: "", error: String(e.name || e) }) }
}

const which = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(providers)
const cases = [["Good morning, how are you?", "auto"], ["Доброго ранку, як справи?", "auto"], ["Добрий ранок", "auto"], ["Guten Morgen", "fr"]]
for (const id of which) {
  for (const [text, target] of cases) {
    const plan = Direction.plan({ target, mine: "uk", second: "en", text })
    const r = await new Promise(res => Chain.run({ text, plan, order: [id], providers,
      cfg: { deeplKey: deeplKey(), mozhiInstances: ["https://mozhi.ducks.party", "https://mozhi.adminforge.de"], openai: { baseUrl: process.env.LLM_BASE || "", model: process.env.LLM_MODEL || "", key: process.env.LLM_KEY || "" } } }, execute, res))
    console.log(id.padEnd(7), JSON.stringify(text).padEnd(30), "→", r.ok ? `${r.target}: ${r.text}  (detected ${r.detected || "?"}${r.via ? ", via " + r.via : ""})` : "FAIL " + JSON.stringify(r.attempts.map(a => a.type + ":" + a.detail)))
  }
}
