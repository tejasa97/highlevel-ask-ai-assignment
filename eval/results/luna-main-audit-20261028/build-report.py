import csv, html, json
from collections import Counter
from pathlib import Path
OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[2]
def read(name, fallback=None):
    p=OUT/name
    return json.loads(p.read_text()) if p.exists() else fallback
def esc(s):return html.escape(str(s))
def short(s,n=650):return str(s).replace("\n"," ")[:n]
def rate(summary):
    return f"{100*summary['failed']/summary['cleanRuns']:.1f}%" if summary['cleanRuns'] else "unmeasured"
def locate(r,guided):
    d=read(r["traceFile"])
    turns=d.get("turns",[]) if not guided else [{"events":d.get("events",[]),"status":d.get("finalReply",{}).get("status",""),"reply":d.get("finalReply",{}).get("text","")}]
    events=[(i+1,e) for i,t in enumerate(turns) for e in t.get("events",[])]
    last=turns[-1] if turns else {}
    status=last.get("status","")
    execution=[(n,i,e["data"]) for n,(i,e) in enumerate(events) if e["event"]=="run"]
    compilation=[(n,e["data"]) for n,(_,e) in enumerate(events) if e["event"]=="compile.errors"]
    if r.get("infra"):return "Infrastructure","No app grade",r["infra"]
    if status=="failed" and compilation and (not execution or compilation[-1][0]>execution[-1][0]):
        return "Compilation / intent guard","Before final execution","; ".join(compilation[-1][1].get("errors",[]))
    if execution:
        _,turn,x=execution[-1]
        blocked=[s for s in x["steps"] if s["status"] in ["failed","partial","needs_clarification"]]
        if blocked:
            s=blocked[0]
            errors=[s.get("error",{}).get("message","")]+[a.get("error",{}).get("message","") for a in s.get("items",[]) if a.get("error")]
            return "Execution / ambiguity" if s["status"]=="needs_clarification" else "Execution",f"Turn {turn}, {s['id']} ({s['kind']})","; ".join(filter(None,errors)) or last.get("reply","")
    if status in ["clarify","needs_clarification"]:return "Planning / clarification","No final target mutation",last.get("reply","")
    if status=="unsupported":
        offered={a for _,e in events if e["event"]=="planner.request" for a in e["data"].get("actions",[])}
        return "Retrieval → unsupported" if guided and r["id"] not in offered else "Planning / unsupported","Target not executed",last.get("reply","")
    if guided:
        if not d.get("outputMatches") and compilation:return "Compilation / intent guard","Target not executed","; ".join(compilation[-1][1].get("errors",[]))
        changes=d.get("stateDifferences",[])
        return "Post-execution data/output check","See target call and domain diff",short(json.dumps(changes[:2])) if changes else "; ".join(f["kind"] for f in r["failures"])
    only_reply=bool(r["failures"]) and all(f["kind"]=="reply" for f in r["failures"])
    step="After successful execution"
    if execution:
        _,turn,x=execution[-1]
        step=f"Turn {turn}, after "+", ".join(s["id"] for s in x["steps"][-4:])
    return "Answer correctness" if only_reply else "Plan semantics / postcondition",step,"; ".join(f["detail"] for f in r["failures"])

b=read("main-baseline.json");g=read("guided-reviewed.json") or read("guided-actions.json")
repeats=read("repeats.json",{"runs":[],"summary":{}})
notes=read("review-notes.json",{})
rows=[]
for suite,dataset in [("workflow",b),("guided",g)]:
    for r in dataset["runs"]:
        stage,step,evidence=locate(r,suite=="guided") if not r["pass"] else ("Pass","","")
        trials=[x for x in repeats["runs"] if x["id"]==r["id"] and not x.get("infra")]
        item={"suite":suite,"id":r["id"],"name":r.get("name",""),"pass":r["pass"],"infra":r.get("infra"),"stage":stage,"step":step,"evidence":evidence,"repeatFailures":sum(not x["pass"] for x in trials),"repeatRuns":len(trials),"traceFile":r["traceFile"],"failures":r.get("failures",[])}
        item["message"]=" / ".join(t["user"] for t in r.get("turns",[])) if suite=="workflow" else r.get("message","")
        item["reply"]=r.get("turns",[{}])[-1].get("reply","") if suite=="workflow" else r.get("finalReply",{}).get("text","")
        item.update(notes.get(r["id"],{}));rows.append(item)
issues=[r for r in rows if not r["pass"] and not r["infra"]]
(OUT/"failure-map.json").write_text(json.dumps(rows,indent=2))
for file,selection,fields in [
    ("failures.csv",issues,["suite","id","stage","step","evidence","repeatFailures","repeatRuns","traceFile"]),
    ("action-coverage.csv",[r for r in rows if r["suite"]=="guided"],["id","name","pass","infra","stage","step","evidence","traceFile"])]:
    with (OUT/file).open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=fields,extrasaction="ignore");w.writeheader();w.writerows(selection)
bs,gs=b["summary"],g["summary"]
complete=bs["notRun"]==gs["notRun"]==bs["infraRuns"]==gs["infraRuns"]==repeats["summary"].get("notRun",1)==0
title="Latest-main Luna audit"+("" if complete else " — IN PROGRESS")
plans=[
    ("Correct scope, omitted operations and follow-up changes","Prioritize the quiet-lead join/assignment and Facebook follow-up failures: preserve all requested filters, assign lead ownership separately from task assignment, update/cancel the prior task set instead of recreating it, and keep task relatedTo links. Add invoice allocation to payment recording and use ticket status change for resolve requests. Verify exact final records with new paraphrases and fixtures."),
    ("Fix the demonstrated app guard false positives","Six read probes hit a heuristic that treats the noun record in record IDs as a write command; the member-access check also collides with the write action Check in attendee. Use action-aware intent checks and separate serialized arguments/message bodies from command verbs. Honor explicit recipient IDs. Distinguish inbound receipt from outbound delivery so receiving a message cannot force a send step. Require actual results before accepting claims that a preview ran."),
    ("Simplify and repair fragile argument shapes","Cover the due-date task lookup, scoped pipeline-stage lookup and subscription plan change failures. Avoid list-to-scalar references, nested lookup objects in string qualifiers and duplicated half-filled actions. Give repairs concrete metadata-derived replacements for invalid qualifiers and missing input groups. Test reordered funnel steps by their requested names, not their existing array order."),
    ("Define defaults and final-answer behavior while preserving execution safeguards","Define a title-derived unique slug policy for blog drafts, and decide whether a count-only reply is sufficient for a binary follow-up or an explicit verdict is required. Keep existing consent, ambiguity and confirmation checks. Recovery after a partial write must preserve completed operation identities and avoid duplicate writes; the failed funnel reorder already left a successful removal behind."),
    ("Measure changes and reasoning settings on the same suite","Repeat the unchanged full suite after each scoped fix, plus affected guided probes. Compare low and high only after correcting app issues. Selected-failure retries are not an overall success estimate.")]
workflow_ids={c["action"] for r in b["runs"] for t in r.get("turns",[]) for c in t.get("calls",[]) if not c.get("error")}
workflow_covered={c["action"] for r in b["runs"]+repeats["runs"] for t in r.get("turns",[]) for c in t.get("calls",[]) if not c.get("error")}
guided_covered=set()
for r in g["runs"]:
    d=read(r["traceFile"])
    guided_covered.update(c["action"] for c in d.get("calls",[]) if not c.get("error"))
repeat_counts={i:sum(not r["pass"] for r in repeats["runs"] if r["id"]==i and not r.get("infra")) for i in {r["id"] for r in repeats["runs"]}}
persistent=sorted(i for i,n in repeat_counts.items() if n==2)
parts=[f"# {title}",f"28 October 2026. **Pinned main: {bs['sha']}**. GPT-6 Luna, low reasoning, both tiers set to Luna, hybrid retrieval, Codex CLI subscription. No replay cache. Production sources are unchanged. This report supersedes the obsolete qwen-planner branch audit.",
    "## Results","| Check | Passed | Failed | Infrastructure / remaining |","| --- | ---: | ---: | --- |",
    f"| Canonical workflows | {bs['passed']}/{bs['cleanRuns']} | {bs['failed']} ({rate(bs)}) | {bs['infraRuns']} infra; {bs['notRun']} remaining |",
    f"| Reviewed guided action outcomes | {gs['passed']}/{gs['cleanRuns']} | {gs['failed']} ({rate(gs)}) | {gs['infraRuns']} infra; {gs['notRun']} remaining |",
    "| Automated tests | 2,601 | 0 | No live model |","| Direct-handler oracle | 500 | 0 | No live model |","| Typecheck / frontend build | Both pass | — | — |",
    f"The release suite contains **273 scenarios across all 50 modules**, fingerprint **{bs['fullSuiteFingerprint']}**. All 273 fixture setups were validated. It contains 150 direct, 25 indirect, 44 multi-step, 13 follow-up, 11 ambiguous, 3 unsupported and 27 failure cases. Its action assertions explicitly name 189 IDs/alternatives. Successful workflow handler calls currently cover {len(workflow_ids)} distinct action IDs.",
    "The separate guided suite attempts one valid example for every action. Luna receives the unquoted action name, module and JSON inputs through the normal Conversation flow, without bypassing retrieval or compilation. Expected output and domain state come from direct handler execution in an identical cloned store. Checks require the target handler to execute, its output to match, every domain record to match, a matching write audit count, and a nonempty reply. End-to-end review additionally requires a successful final status and no unrequested non-read handler attempt, including failed attempts.",
    f"The raw target/output/state probe score was {gs.get('rawPassed',gs['passed'])}/{gs['cleanRuns']}. End-to-end review adds {gs.get('additionalReviewFailures',0)} false passes where inbound receipt succeeded but an unrequested outbound-send step failed. Raw results are preserved in guided-actions.json; reviewed results are in guided-reviewed.json.",
    "**Do not pool these rates.** Guided explicit-input probes are easier than natural conversation and cover one valid business state per action, not every argument combination or failure condition. An action blocked before execution is a failed path, not a successfully exercised handler.",
    f"Both live suites and the selected retries successfully execute {len(workflow_covered|guided_covered)} distinct action handlers. Every one of the 500 action paths was attempted in the guided suite; blocked paths are failures, not successful handler coverage.",
    "## Failure concentration",
    "| Workflow category | Passed | Failed |", "| --- | ---: | ---: |",
    *[f"| {cat} | {sum(r['pass'] for r in b['runs'] if r['category']==cat)} | {sum(not r['pass'] for r in b['runs'] if r['category']==cat)} |" for cat in ["direct","indirect","multi","followup","ambiguous","unsupported","failure"]],
    "## Every observed failure and its step","A plan can execute successfully and still fail its state or answer assertion. Such cases are labeled postconditions, not invented runtime exceptions. Step IDs refer to Luna's plan. Click a case for the full event trace.",
    "| Suite | Case / trace | Stage | Step | Evidence | Low retry failures |","| --- | --- | --- | --- | --- | --- |"]
for r in issues:
    retry=f"{r['repeatFailures']}/{r['repeatRuns']}" if r["repeatRuns"] else "not repeated"
    parts.append(f"| {r['suite']} | [{r['id']}]({OUT/r['traceFile']}) | {r['stage']} | {r['step']} | {short(r['evidence']).replace('|','/')} | {retry} |")
parts+=["## Repeats",f"Initially failing workflows are repeated twice without code changes. Current selected retry data: {len(repeats['runs'])} runs, {sum(not r['pass'] for r in repeats['runs'] if not r.get('infra'))} app failures. These measure repeatability only; they are not another full-suite success estimate.",
    f"Four workflow cases fail the baseline and both repeats: {', '.join(persistent)}. Six baseline failures pass both retries; three pass one retry and fail the other. Prioritize the four persistent cases, while retaining regression coverage for variable failures.",
    "The q-followup-only-review failure is a strict verdict-format miss despite correct data. The blog-slug question exposes a default/uniqueness-policy decision. These remain in the published 13 failures and are labeled distinctly.",
    f"Offline guard isolation holds each compiled plan fixed. Removing only the noun record from record IDs removes the read-only heuristic error in six cases. Member-access checking is separately rejected because an offered write action starts with Check (Check in attendee). See [read-guard isolation]({OUT/'read-guard-isolation.json'}) and [check-verb collision]({OUT/'access-guard-isolation.json'}). These are component diagnostics, not post-fix end-to-end results.",
    "## Fix plan"]
parts += [f"{i+1}. **{name}.** {body}" for i,(name,body) in enumerate(plans)]
parts+=["## Method and exclusions",
    "- No app prompts, handlers, retrieval settings, grade expectations or model defaults were edited. Helpers live under eval/results; the ESM trace copy adds emitted-event capture only. Manifests record commit, source hashes, scenario fingerprint and settings.",
    "- The initial CJS trace-copy run did not receive module fixture extensions. **Its entire result is excluded**, including apparently passing cases. It remains preserved as baseline.json and baseline/ for provenance.",
    "- An exploratory quoted-action prompt format caused retrieval preprocessing to remove the quoted command. It is excluded from the systematic guided score. Final guided-actions uses an unquoted command; the quoted-command case remains a separate stress finding.",
    "- Initial HTTP 403s are infrastructure, not app failures. Runners checkpoint, stop after three consecutive infra results and resume unfinished cases at reduced concurrency. Concurrency varies across checkpoints, so latency is descriptive rather than a controlled model/provider comparison.",
    "- Dollar cost is unavailable for subscription usage. No API billing or fallback model is used. The Codex CLI adds runtime framing; this tests the actual integration.",
    "- The workflow baseline is one fresh run per case. Repeating selected failures does not reveal variability in initially passing cases. Manual review covers observed failures; passing answers are not exhaustively audited.",
    "## Evidence",
    f"- [Workflow aggregate]({OUT/'main-baseline.json'}) and [configuration/source manifest]({OUT/'main-baseline-manifest.json'}).",
    f"- [Reviewed guided aggregate]({OUT/'guided-reviewed.json'}) and [raw probe aggregate]({OUT/'guided-actions.json'}) and [500-action coverage CSV]({OUT/'action-coverage.csv'}).",
    f"- [Failure map CSV]({OUT/'failures.csv'}) and [fixture/harness validation]({OUT/'harness-validation.json'}).",
    "- Reproduction helpers: run-audit.mts (--mode main-baseline --repeat 1 --concurrency 3 --resume), run-action-probes.mts (--mode guided-actions --concurrency 3 --resume). Set PLANNER=codex-cli, CODEX_MODEL=CODEX_FAST_MODEL=gpt-6-luna, CODEX_REASONING=CODEX_FAST_REASONING=low, RETRIEVAL=hybrid before invoking with server/node_modules/.bin/tsx from the worktree root."]
markdown=""
previous=""
for part in parts:
    separator="\n" if part.startswith("|") and previous.startswith("|") else "\n\n"
    markdown+=(separator if markdown else "")+part
    previous=part
(OUT/"REPORT.md").write_text(markdown)

# Match the app being audited; do not introduce a separate design system.
css=(ROOT/"web/src/style.css").read_text().split("* { box-sizing: border-box; }")[0]
page=['<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+css,
    '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif}main{max-width:1200px;margin:auto;padding:36px 24px 70px}h1{font-size:clamp(30px,4vw,46px);letter-spacing:-.035em;line-height:1.15}h2{font-size:24px;margin-top:32px}.muted,small{color:var(--muted)}small{display:block;font-size:12px}.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:26px 0}.stat,.note,article,details.case{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:19px}.stat strong{display:block;font-size:33px}.note{border-left:4px solid var(--warn);margin:18px 0}nav,.controls{display:flex;gap:8px;flex-wrap:wrap;margin:15px 0}button,input,select{font:inherit;color:var(--text);background:var(--surface);border:1px solid var(--border);border-radius:6px;padding:7px 12px}button,summary{cursor:pointer}button.on{background:var(--accent);color:var(--accent-text)}input{flex:1;min-width:170px}[hidden]{display:none!important}.wrap{overflow:auto;background:var(--surface);border:1px solid var(--border);border-radius:8px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;vertical-align:top;border-bottom:1px solid var(--border);padding:10px;overflow-wrap:anywhere}th{background:var(--surface-2)}.ok{background:var(--ok-bg);color:var(--ok)}.bad{background:var(--bad-bg);color:var(--bad)}.warn{background:var(--warn-bg);color:var(--warn)}.gridcell{display:block;text-align:center;text-decoration:none;border-radius:4px;padding:5px}.matrix{min-width:720px}.matrix td{padding:5px}article,details.case{margin:12px 0}article h3{font-size:18px;margin:0 0 8px}pre{font:12px/1.5 var(--mono);background:var(--surface-2);white-space:pre-wrap;overflow-wrap:anywhere;padding:14px;max-height:360px;overflow:auto;border-radius:6px}.footer{margin-top:32px;border-top:1px solid var(--border);padding-top:16px;font-size:12px;color:var(--muted)}@media(max-width:700px){.stats{grid-template-columns:1fr}main{padding:24px 12px}.failtable{min-width:800px}}</style></head><body><main>',
    f'<p class="muted">LATEST MAIN · {bs["sha"][:7]} · 28 OCTOBER 2026</p><h1>Luna, tested against the current app.</h1><p>273 natural-language workflows across 50 modules, plus a separate guided probe for every one of the 500 actions. Low reasoning · hybrid retrieval · actual Codex CLI integration.</p>',
    f'<div class="stats"><div class="stat"><strong>{bs["passed"]}/{bs["cleanRuns"]}</strong>Workflow cases pass<small>{bs["failed"]} failures; {bs["notRun"]} remaining; {bs["infraRuns"]} infrastructure</small></div><div class="stat"><strong>{gs["passed"]}/{gs["cleanRuns"]}</strong>Reviewed guided outcomes pass<small>{gs["failed"]} failures; {gs["notRun"]} remaining; {gs["infraRuns"]} infrastructure</small></div><div class="stat"><strong>2,601/2,601</strong>Automated tests pass<small>Typecheck and build pass; direct-handler oracle 500/500</small></div></div>',
    '<div class="note"><b>'+('Complete audit.' if complete else 'In progress; counts are provisional.')+'</b> The two live scores measure different tasks. One valid example per action is broad coverage, not proof that every edge case works. This replaces the obsolete branch audit.</div>',
    '<nav><button class="on" data-tab="failures">Failure map</button><button data-tab="coverage">500-action coverage</button><button data-tab="plan">Fix plan</button><button data-tab="method">Method</button></nav>',
    '<section id="failures"><h2>Where each failure occurs</h2><div class="controls"><select id="suite"><option value="all">Both suites</option><option value="workflow">Workflow cases</option><option value="guided">Guided action probes</option></select><input id="search" aria-label="Search failures" placeholder="Search case, action, stage or evidence"></div><div class="wrap"><table class="failtable"><thead><tr><th>Case</th><th>Stage</th><th>Step</th><th>Evidence</th><th>Retries</th></tr></thead><tbody>']
for r in issues:
    retry=f'{r["repeatFailures"]}/{r["repeatRuns"]}' if r["repeatRuns"] else "—"
    page.append(f'<tr data-suite="{r["suite"]}"><td><b>{esc(r["id"])}</b><small>{r["suite"]}</small></td><td>{esc(r["stage"])}</td><td>{esc(r["step"])}</td><td>{esc(r["evidence"])}<details><summary>Request, reply and checks</summary><pre>{esc(json.dumps(r,indent=2))}</pre></details></td><td>{retry}</td></tr>')
page+=['</tbody></table></div></section><section id="coverage" hidden><h2>One valid-input probe per action</h2><p>Green = pass; red = app/probe failure; amber = infrastructure; dash = not measured. Click a result for details.</p><div class="wrap"><table class="matrix"><thead><tr><th>Module</th>'+''.join(f'<th>A{i:02}</th>' for i in range(1,11))+'</tr></thead><tbody>']
actions={r["id"]:r for r in rows if r["suite"]=="guided"}
for m in range(1,51):
    cells=[f"<tr><th>M{m:02}</th>"]
    for a in range(1,11):
        key=f"M{m:02}.A{a:02}";r=actions.get(key)
        label="—" if r is None else "Infra" if r["infra"] else "Pass" if r["pass"] else "Fail"
        style="" if r is None else "warn" if r["infra"] else "ok" if r["pass"] else "bad"
        cells.append(f'<td><a class="gridcell {style}" href="#action-{key}">{label}</a></td>')
    page.append("".join(cells)+"</tr>")
page.append("</tbody></table></div>")
for r in actions.values():
    page.append(f'<details class="case" id="action-{r["id"]}"><summary><b>{r["id"]} {esc(r["name"])}</b> — {"Pass" if r["pass"] else esc(r["stage"])}</summary><pre>{esc(json.dumps(r,indent=2))}</pre></details>')
page.append('</section><section id="plan" hidden><h2>Fix the observed layer</h2>')
page += [f"<article><h3>{i+1}. {esc(name)}</h3><p>{esc(body)}</p></article>" for i,(name,body) in enumerate(plans)]
page.append(f'</section><section id="method" hidden><h2>Scope and provenance</h2><p>Commit {bs["sha"]}; canonical suite fingerprint {bs["fullSuiteFingerprint"]}. All 500 actions are implemented. All 273 scenario setups and 500 direct-handler oracle calls pass.</p><p>Guided probes supply the action name, module and valid arguments through the normal Conversation flow. They compare actual target output, full domain state and write count with direct handler execution in a cloned store. The two suite scores are kept separate. End-to-end review catches two target/state false passes: inbound receipt succeeded, but the app added an unrequested outbound send and returned failure.</p><p>The initial CJS fixture-copy run and exploratory quoted-command probes are excluded. HTTP 403s count as infrastructure; unfinished cases are resumed after reducing concurrency. Source hashes and all raw event traces are preserved. Latency is descriptive because concurrency varies across checkpoints.</p><p>Production app behavior and grade expectations were not changed. Subscription dollar cost is unavailable. The Codex CLI adds runtime framing; no alternate model or API billing is used.</p><p>Complete written report, CSVs and raw JSON evidence: eval/results/luna-main-audit-20261028/.</p></section><div class="footer">Design source: the current Ask AI app’s own CSS variables and light/dark palette.</div></main>')
page.append("""<script>
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('main>section').forEach(s=>s.hidden=s.id!==b.dataset.tab);document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('on',x===b));});
function filter(){const q=document.querySelector('#search').value.toLowerCase(),suite=document.querySelector('#suite').value;document.querySelectorAll('tr[data-suite]').forEach(r=>r.hidden=(suite!=='all'&&r.dataset.suite!==suite)||!r.textContent.toLowerCase().includes(q));}
document.querySelector('#search').oninput=filter;document.querySelector('#suite').onchange=filter;
document.querySelectorAll('.gridcell').forEach(a=>a.onclick=()=>{const d=document.getElementById(a.hash.slice(1));if(d)d.open=true;});
</script></body></html>""")
(OUT/"report.html").write_text("\n".join(page))
print(f"Report built: {bs['runs']}/273 workflows, {gs['runs']}/500 action probes; {len(issues)} issues; complete={complete}")
