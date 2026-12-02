.pragma library
.import "Errors.js" as Errors
.import "Direction.js" as Direction

// Ordered provider list: the active provider first, then (with fallback on)
// the rest of the fallback order. Unknown ids are dropped.
function buildOrder(active, fallbackOrder, fallbackEnabled, known) {
  var out = []
  function add(id) {
    if (id && known.indexOf(id) >= 0 && out.indexOf(id) < 0) out.push(id)
  }
  add(active)
  if (fallbackEnabled) for (var i = 0; i < (fallbackOrder || []).length; i++) add(fallbackOrder[i])
  if (out.length === 0 && known.length > 0) out.push(known[0])
  return out
}

// Translate job.text through the providers in job.order.
//   job: { text, plan (from Direction.plan), order, providers: {id: module}, cfg }
//   execute(request, callback): performs HTTP and calls back with
//     { status, body } or { status: 0, body: "", error: "timeout" | ... }
//   done(result): { ok, text, detected, provider, via, target, attempts }
// Every failed step is recorded in attempts as { provider, type, detail, via }.
function run(job, execute, done) {
  var attempts = []
  var plan = job.plan
  var target = plan.target
  var retried = false
  var finished = false

  function finish(result) {
    if (finished) return
    finished = true
    result.attempts = attempts
    done(result)
  }

  function record(id, err, via) {
    attempts.push({ provider: id, type: err.type, detail: err.detail, status: err.status, via: via || "" })
  }

  function tryProvider(i) {
    if (i >= job.order.length) return finish({ ok: false, target: target })
    var id = job.order[i]
    var p = job.providers[id]
    if (!p) return tryProvider(i + 1)
    if (!p.isConfigured(job.cfg)) {
      record(id, Errors.make(Errors.NOT_CONFIGURED, ""))
      return tryProvider(i + 1)
    }
    if (!p.supports(target)) {
      record(id, Errors.make(Errors.UNSUPPORTED, target))
      return tryProvider(i + 1)
    }
    var reqs = p.requests(job.text, target, job.cfg, retried ? null : plan)
    tryRequest(i, p, id, reqs, 0)
  }

  function tryRequest(i, p, id, reqs, j) {
    var req = reqs[j]
    execute(req, function(res) {
      if (finished) return
      var r = res && res.error ? Errors.make(Errors.NETWORK, res.error, 0) : p.parse(res || { status: 0, body: "" })
      if (Errors.isError(r)) {
        record(id, r, req.label)
        var sameProviderAgain = (r.type === Errors.NETWORK || r.type === Errors.RATE_LIMIT) && j + 1 < reqs.length
        return sameProviderAgain ? tryRequest(i, p, id, reqs, j + 1) : tryProvider(i + 1)
      }
      if (!retried && !p.handlesAuto && Direction.needsRetry(plan, r.detected)) {
        // The source was already the user's language: translate into the
        // other language of the pair, starting again from this provider.
        retried = true
        target = plan.retryTo
        return tryProvider(i)
      }
      finish({ ok: true, text: r.text, detected: r.detected || "", provider: id, via: req.label || "", target: target })
    })
  }

  if (!String(job.text || "").trim()) return finish({ ok: false, target: target, empty: true })
  tryProvider(0)
}

// Failures worth showing next to the result. "Not configured" is only news
// for the provider the user picked, not for every fallback skipped silently.
function visibleFailures(result, activeId) {
  var out = []
  var list = (result && result.attempts) || []
  for (var i = 0; i < list.length; i++) {
    var a = list[i]
    if (a.type === Errors.NOT_CONFIGURED && a.provider !== activeId) continue
    if (result.ok && a.provider === result.provider) continue
    var dup = false
    for (var k = 0; k < out.length; k++) if (out[k].provider === a.provider && out[k].type === a.type) dup = true
    if (!dup) out.push(a)
  }
  return out
}
