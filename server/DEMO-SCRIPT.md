# Demo video script (2–5 min)

Every chat beat (1–6) comes from a scenario that passed 3 of 3 runs in the DeepSeek release benchmark, and was dry-run live on main.

**What the brief requires of the video, and where each is covered:**
| Required (brief, Deliverables §2) | Beat |
|---|---|
| Direct request | 1 |
| Indirect request | 3 (the brief's own example, verbatim) |
| Complex workflow across ≥ 3 modules | 4 (the brief's own example, verbatim; 4 modules) |
| A follow-up that changes the previous request | 2 |
| An ambiguity or tool failure handled | 5 (ambiguity → focused question) and 6 (tool failure → honest refusal) |
| The benchmark results | 7 |

Also worth saying out loud, since they are graded (Evaluation criteria): progress while it runs (beats 3–4), confirmations before bulk writes (beats 3–4), answers grounded in real results (every beat), and all 500 actions behind retrieval (beat 0).

**Setup** (from an up-to-date main, `git pull`):
1. Put the Token Plan key in `.env` at the **repository root** (`QWEN_API_KEY=…`). No `PLANNER` variable is needed.
2. In `server/`: `npm run db:reset`, then `npm run serve`. Check that the startup line says `PLANNER unset: using qwen (deepseek-v4.1-flash-1017)`.
3. In `web/`: `npm run dev`, and open http://localhost:5173.
4. Leave the tier toggle on **strong** (the benchmarked tier). The first start downloads the embedding model (~110 MB); wait for the server to listen before opening the page.

**Between takes:** click **↺ Reset data** (top bar) and OK the browser dialog. It reseeds the data and clears the chat, with no restart. Every prompt changes data. (Or `curl -s -X POST http://localhost:8787/api/reset -H 'content-type: application/json' -d '{}'`, then reload the page.)

**The right-hand panel:** **Trace** (retrieval, the planner call, the plan's steps, every tool call), **Changes** (rows changed, marked "after approval" where they were), **Data** (the tables). Clicking a chat message selects its turn.

| # | Beat | Say / type | What to point at | ~Time |
|---|---|---|---|---|
| 0 | Intro | One line: a chat assistant over a simulated CRM, 50 modules × 10 actions = 500, each with a schema and a handler, registered per module folder (adding one needs no core change); retrieval hands the model about 20 of them per turn; the model plans and code executes. Show the README **Architecture** section (retrieve → plan → validate → execute → summarize). Mention: DeepSeek on the Qwen Token Plan by default; without a key it falls back to Claude Haiku 5.5 through the Claude CLI. | "The LLM plans; code executes" | 0:25 |
| 1 | Direct | `Create a task to send the proposal to Marco Patel, due Friday` | Trace: retrieval shortlist, one planner call, the steps; the task card; the reply built from real results | 0:30 |
| 2 | Follow-up that changes it | `Actually give it to Aisha and make it high priority` | It edits the same task, no repeated info. ⚠️ A stale duplicate card shows too; point at the updated one only. | 0:25 |
| 3 | Indirect | `I keep forgetting to follow up with new leads. Help me stay on top of them.` | A vague wish becomes concrete steps, then waits at the approval gate (about 24 tasks). Approve it. The gate is decided by code, not the model. ⚠️ Some step labels show a raw `{{$item.name}}`; don't zoom in on them. | 0:30 |
| 4 | Complex, 4 modules (**Reset first**) | `Find leads created last week who have not replied, exclude anyone with a booked appointment, assign the remaining leads to available sales reps, and create follow-up tasks.` | Progress as it runs (the Trace fills in step by step, no spinner); leads, appointments, users and tasks; the exclude step; the approval gate for the bulk write. Approve it. Expect ld_3 and ld_41–44, spread over the available reps. Without the reset, chained after beats 1–3, it once picked a lead that had replied. ⚠️ The header says 5 records but 10 rows change: say "5 leads, each reassigned and given a task". | 0:50 |
| 5 | Ambiguity → one focused question | `Make Aisha the owner of Zoe Costa`, then, when it asks, `the one at Umbrella` | There are two Zoe Costas (Wayne and Umbrella): it asks instead of guessing and changes nothing. The answer doesn't repeat "Aisha" or "owner"; it remembers. Only the Umbrella Zoe changes (Changes tab: ct_30 owner → Aisha; ct_26 untouched). The question's wording varies by run: sometimes it lists both companies, sometimes just asks which one. Answer the same either way. | 0:30 |
| 6 | Tool failure handled | `Create a task for Dan Ortiz to prepare the Q4 forecast` | Dan is deactivated, so the handler rejects him: it says so plainly and creates nothing. No fake success. | 0:25 |
| 7 | Benchmark | Open BENCHMARK.md: task success (from final data state), p50/p95 time to first useful response and to completion, **separately for direct vs complex**, tokens/calls and cost per successful task, planner against the one-call-per-step baseline, and the targets that were missed | Run `release-deepseek-*-3x`, 273 scenarios × 3: planner 96.9% vs baseline 91.6%; direct first reply p50 1.3 s (met ≤1.5 s), p95 4.3 s (**missed** ≤3.0 s); complex end-to-end p50 1.6 s, p95 7.8 s (both met); a median of 1 model call per complex task against the baseline's 5; $0.0043 vs $0.0073 per successful task at list rates. Then README **Known limitations**: the brief's own suite passes 82.9% (baseline 58.8%), and its Facebook follow-up is the known failure. | 0:50 |

## Do not use
- The brief's own follow-up, "Only include leads from the Facebook campaign, and make those tasks due tomorrow." It failed 0 of 3 on DeepSeek. README's Known limitations names it, so mention it in beat 7 rather than demonstrating it.
- `Create a new contact named Sarah Kim …`: it works, but it's a second direct request and isn't a benchmark scenario; beat 5 uses the time better.
- `merge-two-sarahs` (1 of 3) and the email-provider-down failure (it needs a fault injected by the eval runner, not available in the UI).

## Total: about 4:25 (the brief allows 2–5 min; if a take runs long, trim beat 0 to one sentence)
