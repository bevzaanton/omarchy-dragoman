// node tests/run.mjs  — runs every tests/*.test.mjs with node:test.
import { run } from "node:test"
import { spec } from "node:test/reporters"
import fs from "node:fs"
import path from "node:path"

const dir = path.dirname(new URL(import.meta.url).pathname)
const files = fs.readdirSync(dir).filter(f => f.endsWith(".test.mjs")).map(f => path.join(dir, f))
const stream = run({ files })
stream.on("test:fail", () => { process.exitCode = 1 })
stream.compose(spec).pipe(process.stdout)
