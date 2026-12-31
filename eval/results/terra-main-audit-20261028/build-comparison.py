import csv, html, json, statistics
from pathlib import Path
from collections import Counter
OUT=Path(__file__).resolve().parent;ROOT=OUT.parents[2];LUNA=OUT.parent/'luna-main-audit-20261028'
def read(base,name):return json.loads((base/name).read_text())
def H(s):return html.escape(str(s))
lb=read(LUNA,'main-baseline.json');lg=read(LUNA,'guided-reviewed.json');tb=read(OUT,'main-baseline.json');tg=read(OUT,'guided-reviewed.json')
for d,n in [(lb,273),(tb,273),(lg,500),(tg,500)]:
 assert d['summary']['finished'] and not d['summary']['notRun'] and not d['summary']['infraRuns']
 assert len(d['runs'])==n and len({r['id'] for r in d['runs']})==n
assert lb['summary']['sha']==tb['summary']['sha']==lg['summary']['sha']==tg['summary']['sha']
assert lb['summary']['fullSuiteFingerprint']==tb['summary']['fullSuiteFingerprint']
assert lb['summary']['inputHashes']==tb['summary']['inputHashes']
assert tb['summary']['model']=='gpt-6.1-terra' and tg['summary']['model']=='gpt-6.1-terra'
rawLuna=read(LUNA,'guided-actions.json');rawTerra=read(OUT,'guided-actions.json')
lunaInputs={r['id']:(r.get('message'),r.get('args')) for r in rawLuna['runs']}
assert all((r.get('message'),r.get('args'))==lunaInputs[r['id']] for r in rawTerra['runs'])
assert all(r.get('models')==['gpt-6.1-terra'] for r in tb['runs'])
notes=read(OUT,'terra-failure-notes.json') if (OUT/'terra-failure-notes.json').exists() else {}
ln=read(LUNA,'review-notes.json');successNotes=read(OUT,'terra-success-notes.json');rows=[]
for suite,a,b in [('workflow',lb,tb),('guided',lg,tg)]:
 la={r['id']:r for r in a['runs']};ta={r['id']:r for r in b['runs']};assert la.keys()==ta.keys()
 for id,l in la.items():
  t=ta[id];pair=('Both pass' if l['pass'] else 'Terra pass / Luna fail') if t['pass'] else ('Luna pass / Terra fail' if l['pass'] else 'Both fail')
  row={'suite':suite,'id':id,'name':t.get('name',''),'category':t.get('category',''),'lunaPass':l['pass'],'terraPass':t['pass'],'pair':pair,'lunaTrace':str(LUNA/l['traceFile']),'terraTrace':str(OUT/t['traceFile']),'lunaFailures':l.get('failures',[]),'terraFailures':t.get('failures',[]),'lunaStage':ln.get(id,{}).get('stage',''),'lunaStep':ln.get(id,{}).get('step','')}
  if id in notes:row.update(notes[id])
  if t['pass'] and id in successNotes:row['terraPassReason']=successNotes[id]
  if not t['pass'] and id not in notes:raise SystemExit('Review Terra failure before publishing: '+id)
  rows.append(row)
summary={s:dict(Counter(r['pair'] for r in rows if r['suite']==s)) for s in ['workflow','guided']}
comparison={'sha':tb['summary']['sha'],'model':'gpt-6.1-terra','reasoning':'low','singleRun':True,'workflow':{'luna':lb['summary'],'terra':tb['summary'],'paired':summary['workflow']},'guided':{'luna':lg['summary'],'terra':tg['summary'],'paired':summary['guided']},'cases':rows}
(OUT/'comparison.json').write_text(json.dumps(comparison,indent=2))
fields=['suite','id','name','lunaPass','terraPass','pair','stage','step','reason','lunaTrace','terraTrace']
with (OUT/'comparison.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore');w.writeheader();w.writerows(rows)
issues=[r for r in rows if not r['lunaPass'] or not r['terraPass']]
def score(d):return str(d['summary']['passed'])+'/'+str(d['summary']['cleanRuns'])
md=['# GPT-6.1 Terra versus Luna: one full run','',f'Both runs use unchanged main **{tb["summary"]["sha"]}**, low reasoning, strong tier (both model tiers set to the tested model), hybrid retrieval, Codex CLI 0.159.0 subscription access and the same fixtures, prompts and graders. Terra is one fresh run of all 273 canonical workflows and one guided example for each of 500 actions. No Luna failures were selectively rerun for this comparison.','',
'## Results','', '| Suite | Luna pass | Luna fail | Terra pass | Terra fail |','| --- | ---: | ---: | ---: | ---: |',
f'| Natural workflows | {score(lb)} | {lb["summary"]["failed"]} | {score(tb)} | {tb["summary"]["failed"]} |',f'| Reviewed guided actions | {score(lg)} | {lg["summary"]["failed"]} | {score(tg)} | {tg["summary"]["failed"]} |','',
'Both suites are complete with zero final infrastructure exclusions. Do not pool workflow and guided rates. Guided probes explicitly provide an action name/module and one valid input set; they are not equivalent to open-ended workflows.','',
f"Terra passes {sum(r['terraPass'] for r in rows if r['suite']=='workflow' and not r['lunaPass'])} of the 13 workflows that failed in Luna’s baseline. {sum(r['terraPass'] for r in rows if r['suite']=='guided' and not r['lunaPass'])} of Luna’s 12 reviewed guided failures pass with Terra in this run. New Terra-only failures are retained in the paired score and explained below.", '', '## Paired outcomes','', '| Suite | Both pass | Both fail | Terra passes / Luna fails | Luna passes / Terra fails |','| --- | ---: | ---: | ---: | ---: |']
for s in ['workflow','guided']:
 c=summary[s];md.append('| '+s+' | '+' | '.join(str(c.get(k,0)) for k in ['Both pass','Both fail','Terra pass / Luna fail','Luna pass / Terra fail'])+' |')
md+=['','“Terra passes / Luna fails” describes this pair of observed runs, not a code fix or proof of model-specific causation. Luna’s selected retries previously showed variability; this Terra run contains no selected retries.','', '## All cases where either model fails','', '| Suite / case | Luna | Terra | Terra failure point and reason |','| --- | --- | --- | --- |']
for r in issues:
 reason=(r.get('step','')+': '+r.get('reason','')) if not r['terraPass'] else r.get('terraPassReason','Passes in this run; Luna baseline failure was '+r['lunaStage']+'.')
 md.append(f'| {r["suite"]} / {r["id"]} | {"Pass" if r["lunaPass"] else "Fail"} | {"Pass" if r["terraPass"] else "Fail"} | {reason.replace(chr(10)," ").replace("|","/")} |')
md+=['','## Every Terra failure','']
for r in issues:
 if r['terraPass']:continue
 md += ['### '+r['id'],'',f'**{r.get("stage","")} · {r.get("step","")}**','',r['reason'],'',r.get('chain',''),'',f'[Terra trace]({r["terraTrace"]}) · [Luna trace]({r["lunaTrace"]})','']
md+=['## Interpretation and limits','',
'The app was not changed between runs. Compare shared app-guard failures separately from model planning failures. Similar final failures can originate at different steps, and a passing larger-model sample does not remove a deterministic app bug. For refundable balance, tax calculation and member access, Terra encountered the same false read-intent errors but recovered via look → answer; these passes demonstrate recovery, not removal of the app defect. A controlled repeated comparison would be needed to estimate stable model differences.','',
'End-to-end guided review applies exactly the same additional rules to both models: successful final status and no unrequested non-read handler attempt, including failed attempts. Raw and reviewed results remain separate. Subscription dollar cost is unavailable; there was no API-key billing or fallback model.','',
'Latency is descriptive only: Terra uses the concurrency recorded in its manifests, while Luna resumed with varying concurrency. The saved-report comparison scenario checks action presence rather than exact period totals, and the SMS opt-out case fails an exact-action assertion despite reaching the requested contact state. These grading limits are retained and labeled; reported passes are not an exhaustive manual correctness audit. The earlier 2,601 automated checks and 500 direct-handler oracles were not rerun because production code and grading fixtures are unchanged; source hashes and scenario fingerprint were verified instead.','',
f'Full paired records: [comparison.json]({OUT/"comparison.json"}) · [CSV]({OUT/"comparison.csv"}). Configuration and source manifest: [workflow manifest]({OUT/"main-baseline-manifest.json"}) · [comparison provenance]({OUT/"comparison-provenance.json"}).','',
'Model identity and low effort support were checked against [official Terra documentation](https://developers.openai.com/api/docs/models/gpt-6.1-terra). This report’s performance claims come from the local audit, not vendor benchmarks.','']
(OUT/'COMPARISON.md').write_text('\n'.join(md))
css=(ROOT/'web/src/style.css').read_text().split('* { box-sizing')[0]
table=''
for r in issues:
 detail=(r.get('step','')+' — '+r.get('reason','')) if not r['terraPass'] else r.get('terraPassReason','Terra passes this run. Luna: '+r['lunaStage'])
 table+=f'<tr data-suite="{r["suite"]}" data-pair="{r["pair"]}"><td><b>{H(r["id"])}</b><small>{r["suite"]}</small></td><td>{"Pass" if r["lunaPass"] else "Fail"}</td><td>{"Pass" if r["terraPass"] else "Fail"}</td><td>{H(detail)}'+(f'<details><summary>Failure chain</summary><p>{H(r.get("chain",""))}</p></details>' if r.get('chain') else '')+'</td></tr>'
paired=''.join('<tr><th>'+s+'</th>'+''.join('<td>'+str(summary[s].get(k,0))+'</td>' for k in ['Both pass','Both fail','Terra pass / Luna fail','Luna pass / Terra fail'])+'</tr>' for s in ['workflow','guided'])
page='''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Terra vs Luna audit</title><style>'''+css+'''
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}main{max-width:1180px;margin:auto;padding:36px 24px 70px}h1{font-size:clamp(30px,4vw,45px);line-height:1.15;letter-spacing:-.035em}h2{font-size:23px;margin-top:32px}small,.muted{color:var(--muted)}small{display:block}.cards{display:grid;grid-template-columns:1fr 1fr;gap:16px}.card,.note,.wrap{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:18px}.card strong{font-size:30px}.versus{display:grid;grid-template-columns:1fr 1fr;gap:12px}.note{border-left:4px solid var(--warn);margin:20px 0}.wrap{overflow:auto;padding:0}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;vertical-align:top;padding:12px;border-bottom:1px solid var(--border);overflow-wrap:anywhere}th{background:var(--surface-2)}.controls{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}select,input,button{font:inherit;border:1px solid var(--border);border-radius:6px;padding:8px 10px;background:var(--surface);color:var(--text)}input{flex:1;min-width:150px}.footer{border-top:1px solid var(--border);margin-top:24px;padding-top:14px;font-size:12px}.issue-table{min-width:730px}[hidden]{display:none!important}summary,button{cursor:pointer}@media(max-width:700px){main{padding:24px 12px}.cards{grid-template-columns:1fr}}
</style></head><body><main><p class="muted">UNCHANGED MAIN · 8e4134b · LOW REASONING · HYBRID RETRIEVAL</p><h1>6.1 Terra versus Luna.<br>The same app, one complete run each.</h1><p>273 natural-language workflows plus 500 guided action probes. Production prompts, handlers, orchestration and grading are unchanged.</p><div class="cards">'''
for label,l,t in [('Natural workflows',lb,tb),('Reviewed guided actions',lg,tg)]:
 page+=f'<article class="card"><h2>{label}</h2><div class="versus"><div><b>GPT-6 Luna</b><br><strong>{score(l)}</strong><small>{l["summary"]["failed"]} failures</small></div><div><b>GPT-6.1 Terra</b><br><strong>{score(t)}</strong><small>{t["summary"]["failed"]} failures</small></div></div></article>'
page+='''</div><div class="note"><b>One observed run per model.</b> A Terra pass on a Luna failure does not mean the bug is fixed. A Luna pass on a Terra failure can reflect sampling variation. Both suites are complete with zero final infrastructure exclusions. Guided actions provide explicit names and valid inputs; their rate must stay separate from natural workflows.</div><h2>Paired case outcomes</h2><div class="wrap"><table><thead><tr><th>Suite</th><th>Both pass</th><th>Both fail</th><th>Terra pass / Luna fail</th><th>Luna pass / Terra fail</th></tr></thead><tbody>'''+paired+'''</tbody></table></div><h2>Every case where either model failed</h2><div class="controls"><select id="suite" aria-label="Suite"><option value="all">Both suites</option><option value="workflow">Workflow</option><option value="guided">Guided</option></select><select id="pair" aria-label="Paired outcome"><option value="all">All paired outcomes</option><option>Both fail</option><option>Terra pass / Luna fail</option><option>Luna pass / Terra fail</option></select><input id="search" aria-label="Search cases" placeholder="Search case, failure step or reason"></div><p id="count" class="muted"></p><div class="wrap"><table class="issue-table"><thead><tr><th>Case</th><th>Luna</th><th>Terra</th><th>Terra failure reason / outcome</th></tr></thead><tbody>'''+table+'''</tbody></table></div><h2>How to read the result</h2><p>Same fixtures, same prompts, same strong tier, low reasoning for both model tiers, same Codex CLI subscription provider. Source hashes and canonical scenario fingerprint match. Every Terra failure was inspected against raw planner and execution events.</p><p>The guided grader checks target output, full domain state and write count against direct handler execution, then additionally checks final status and unrequested write attempts. The added checks are identical for both models.</p><p>Guided probes cover one valid input set per action. This is broad action coverage, not exhaustive business-state coverage. Dollar cost is unavailable for subscription usage; latency is descriptive because Luna’s concurrency varied. Existing automated checks were not rerun on unchanged production sources.</p><div class="footer">Design source: Ask AI’s existing CSS tokens and light/dark palette. Full report: eval/results/terra-main-audit-20261028/COMPARISON.md. All 773 paired outcomes: comparison.csv and comparison.json. No app behavior or grading expectations changed. All 500 guided prompts and arguments match Luna exactly.</div></main><script>
function filter(){let n=0;const s=document.getElementById('suite').value,p=document.getElementById('pair').value,q=document.getElementById('search').value.toLowerCase();document.querySelectorAll('tr[data-suite]').forEach(r=>{r.hidden=(s!=='all'&&r.dataset.suite!==s)||(p!=='all'&&r.dataset.pair!==p)||!r.textContent.toLowerCase().includes(q);if(!r.hidden)n++});document.getElementById('count').textContent=n+' cases shown'}for(const id of ['suite','pair','search'])document.getElementById(id).addEventListener(id==='search'?'input':'change',filter);filter();
</script></body></html>'''
(ROOT/'.lavish/terra-vs-luna.html').write_text(page)
print(json.dumps({'workflows':{'luna':score(lb),'terra':score(tb)},'guided':{'luna':score(lg),'terra':score(tg)},'paired':summary,'casesWithFailure':len(issues)},indent=2))
