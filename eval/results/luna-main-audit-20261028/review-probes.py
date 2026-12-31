"""Add end-to-end status/unwanted-write checks without altering raw probe results."""
import json
from pathlib import Path
OUT=Path(__file__).resolve().parent
raw=json.loads((OUT/"guided-actions.json").read_text())
if raw["summary"]["notRun"] or not raw["summary"]["finished"]:
    raise SystemExit("Wait for all 500 raw probes to finish")
(OUT/"reviewed").mkdir(exist_ok=True)
runs=[]
for run in raw["runs"]:
    trace=json.loads((OUT/run["traceFile"]).read_text())
    extra=[]
    status=trace.get("finalReply",{}).get("status")
    if status not in ("done","answer"):
        extra.append({"kind":"non-success-final-status","detail":status or "(missing)"})
    unwanted=[c for c in trace.get("calls",[]) if c["action"]!=run["id"] and c.get("risk")!="read"]
    if unwanted:
        extra.append({"kind":"unrequested-write-attempt","detail":[{"action":c["action"],"error":c.get("error")} for c in unwanted]})
    reviewed={**run,"rawPass":run["pass"],"pass":run["pass"] and not extra,"reviewFailures":extra,"failures":[*run.get("failures",[]),*extra]}
    if run["pass"] and extra:
        path="reviewed/"+run["id"]+".json"
        (OUT/path).write_text(json.dumps({**trace,"rawPass":trace["pass"],"pass":False,"reviewFailures":extra,"failures":reviewed["failures"]},indent=1))
        reviewed["traceFile"]=path
    runs.append(reviewed)
clean=[r for r in runs if not r.get("infra")]
summary={**raw["summary"],"rawPassed":raw["summary"]["passed"],"rawFailed":raw["summary"]["failed"],
         "passed":sum(r["pass"] for r in clean),"failed":sum(not r["pass"] for r in clean),
         "additionalReviewFailures":sum(r["rawPass"] and not r["pass"] for r in clean),
         "reviewChecks":["Final status must be done or answer","No unrequested non-read handler attempt, including failed attempts"],
         "source":"guided-actions.json"}
(OUT/"guided-reviewed.json").write_text(json.dumps({"summary":summary,"runs":runs},indent=1))
print(json.dumps({k:summary[k] for k in ("runs","passed","failed","rawPassed","rawFailed","additionalReviewFailures")},indent=2))
