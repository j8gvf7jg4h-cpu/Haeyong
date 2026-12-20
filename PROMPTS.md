# AI-usage log — Context War

This is the working log of how AI assistance was steered to build Context War: the constraints that
were set before any code was written, what the assistant proposed, what was rejected or changed, and
the test that proved each revision. It is written in order, so each entry states the prompt or
instruction that drove the change and the evidence that followed.

**Tools used:** a coding assistant (Pickle subagent) driving the build after kickoff; the official
Klymb problem page and its live contract were read first-hand (logged-in browser session) and pasted
verbatim into the brief so the model worked from the real spec, not a summary.

---

## 0 · Ground the build in the live contract (not in a guess)

**What was read from `klymb.ai/hackathons/klymb-vibe-code` (logged-in):**

> **Required output** — Your live URL must accept `POST /api/context-war` with no sign-in. Each request is
> one case: a case ID, the question and its documents, each with an `id` and its `text`. A real case has
> 30 documents…
> Reply with JSON. `decision` is `eligible`, `ineligible` or `insufficient_info`, and `evidence` is one
> to five distinct document IDs from the request, written exactly as given… Other fields are ignored.
> Duplicate, unknown or missing IDs, or more than five, invalidate the response.

> **Case score · 100 points** — A correct decision earns 40 points. Evidence earns up to 60 points
> independently. Evidence points = 120 × matching IDs ÷ (submitted ID count + expected ID count).

> **When are the test cases run?** After the deadline, between Monday 21 and Saturday 26 Dec. The cases
> are sent to your live URL one at a time: up to 100 requests in all, each answered within 30 seconds.
> A request that times out or fails scores zero.

> **Which records to cite** — Eligible: the final policy and the records that prove each requirement is
> met. Ineligible: the final policy and the record that proves one disqualifier. One is enough.
> Insufficient information, a record is missing: the final policy, plus any record that shows the gap,
> such as a "result pending" notice. If nothing in the packet mentions it, the policy alone.
> Insufficient information, two records conflict: the final policy and both conflicting records.

**Prompt 0 — the brief given to the coding assistant:**

> Build Problem 1 (Context War) as a deterministic rules engine behind `POST /api/context-war`.
> Constraints: no paid API, no LLM key at runtime (none exists; rules 04 also say keep keys out of the
> repo and demo), answer inside 30 s per request, up to 100 requests after the deadline, and the response
> must never be invalid (1–5 distinct IDs, exactly 3 contract fields). Read the full packet; cite the
> minimum. Also ship a live interface that calls the real endpoint and a test suite.

**Why deterministic:** the grading window runs unattended for six days. A rules engine has no quota, no
latency variance, no key to leak, and produces the same citations every time — which is exactly what the
evidence-ratio formula rewards. The demo sample (`D1, D3, D5` → 100 pts) was fixed as the first assertion.

---

## 1 · Authority model — the first design prompt

**Prompt 1:**

> Model the packet as evidence with authority, not as flat text. Layers: final policy > draft policy;
> official correction > the record it corrects; official records (transcript, exam cell, registrar,
> attendance register, discipline committee, fee record, placement cell) vs unofficial messages (senior,
> WhatsApp, forwarded chat, friend, social post). Unofficial text must never enter a decision. Resolve
> versions before evaluating anything.

**Result:** `classifyDoc()` (document kinds), `policyScore()` (final 100 / unlabelled 60 / draft 5;
+40 for revised/amended/supersedes; −80 for explicitly superseded/withdrawn/expired; year only as a
tie-break), correction supersession keyed by the facts a correction states (not by document order).

**Steer:** "A final policy replaces its draft" is absolute. The first scoring draft let a final policy
carry a +year bonus, and test `30-doc packet` failed because `R03 (2024, final)` outscored the current
`R01 (final)` — a 24-point year bonus is a bug, not a tie-break. **Revision:** year delta vs the 2026
cycle (`year − 2026`, i.e. −2 for 2024) and −80 for "superseded/withdrawn". Re-ran: `R01, R05, R06, R07` ✅.

---

## 2 · Parsing the policy into checkable requirements

**Prompt 2:**

> Parse the governing policy into requirements with explicit bounds: CGPA, active backlogs (0, ≤ n,
> "zero", "no active backlogs"), attendance %, 10th/12th/graduation/aggregate percentages, branch,
> graduating batch / final-year, age, experience, aptitude test, discipline, dues, placement status,
> citizenship. Treat inclusive and exclusive wording correctly (`at least`, `minimum`, `at most`,
> `zero`, `no …`, `and above`, `or higher`, `not below`). Merge duplicate mentions to the stricter bound.

**Steer — "minimum 60% in 12th" was invisible:** the percentage detector first required the words
"percentage/percent/marks/aggregate" and ignored the `%` sign itself, so a policy written
`minimum 60% in 12th and minimum 60% in 10th` produced only the CGPA requirement. **Revision:** accept
`%` as the marker, and pick the school/graduation qualifier from the comma-clause around the number
(so `12th: 82%, 10th: 55%` maps to two different requirements). Test `CW-025` went from eligible → ineligible ✅.

**Steer — "7.0 and above" excluded 7.0:** `above` was read as strict `>` while `or above` was inclusive.
**Revision:** `and above / and higher / and more / and over` join the inclusive `min` family (and the
mirror words join `max`). Test `CW-022` (student exactly 7.0) → eligible ✅.

---

## 3 · Facts from records — and the traps the problem asks for

**Prompt 3:**

> Extract facts only from official records about the named student. Handle the three traps the problem
> statement names: outdated policies, misleading messages, and a single changed fact that reverses the
> answer. An official correction replaces the earlier value; if it withdraws a record without stating a
> new value, the fact becomes a gap. A pending notice ("result pending", "awaiting re-evaluation") shows
> the gap for the requirement it mentions.

**Steer — the word "senior" poisoned a legitimate record:** a 12th-grade record saying "senior secondary"
matched the `senior` rule for senior-student messages and was thrown out as unofficial. **Revision:**
replace bare `senior` with `a/college/final-year senior` or `senior says/claims/told/shared` contexts. ✅

**Steer — "corrected" numbers were read backwards:** in `"CGPA was 7.2, corrected to 6.8"` the picker
could take either number. **Revision:** `pickBestMatch()` scores the context before each number:
+10 for `corrected/actual/revised/now/stands at`, −10 for `was/previously/earlier/incorrect/misprint/
instead of/not …`. Same fix for `"7.2, not 6.9"` (the negated number loses). Tests `CW-005`, `CW-006`,
`CW-024` cover both directions ✅.

**Steer — a correction without the student's name was dropped:** `"Official correction: transcript D2 is
withdrawn pending re-verification."` names the document, not the student, so the record-set filter
missed it. **Revision:** a correction that references a document already about the student joins the
student's record set; a withdrawal creates a gap notice for every fact it removed. Test `CW-027` →
`insufficient_info [D1, D4]` ✅.

**Steer — attendance was read from the wrong percentage:** `"Attendance register, Asha: 12th percentage 88%;
attendance 71%"` returned 88. **Revision:** attendance extraction now anchors the number to the
`attendance` phrase (or `% attendance`), falling back to a sentence-level match only when there is no
direct anchor. Test `CW-026` → ineligible on 71% ✅.

---

## 4 · Minimal citations — steering by the scoring formula

**Prompt 4:**

> Make evidence selection a first-class output, not a by-product. One record per requirement, chosen by
> role (transcript → CGPA/branch/batch; exam cell → backlogs; attendance register → attendance;
> discipline committee → conduct; fee record → dues; correction defeats the record it corrects). For
> ineligible, cite exactly one disqualifier record — "one is enough". For a missing requirement cite
> the pending notice if one names the gap, otherwise the policy alone. Deduplicate, cap at five, never
> emit an ID that is not in the request.

**Result:** demo case returns `["D1","D3","D5"]` = 3 matching ÷ (3+3) × 120 = 60 evidence + 40 decision = 100.
Adding one unrelated record would drop the evidence component to 51.4 (91.4 total); adding two drops it to
45 (85 total) — the model discards unrelated records (e.g. `CW-005` keeps `R01, R05, R06, R07` and sets aside
17 distractors: draft, 2024 policy, another company's policy, other students, chat messages, unrelated notices).

**Steer — conflict definition:** the first draft flagged any two differing values as a conflict, even
when both passed. **Revision:** conflict requires one official record that passes and another that fails
the same requirement (values that straddle the threshold); a proven disqualifier still wins over a
conflict elsewhere (`CW-010` → ineligible on `D4` alone) ✅.

---

## 5 · Interface prompt — show the proof, not just the label

**Prompt 5:**

> Build the live page as an editorial document: one "Case packet" panel with the JSON editor and five
> sample packets (official demo, correction flips the answer, conflicting records, pending result,
> full 30-document packet) and one "Verdict" panel. The page must POST to the real `/api/context-war`
> endpoint — no client-side shortcuts. Show decision, cited records with their document text, the
> requirement table (status + evidence), the reasoning, the records set aside, and the raw contract JSON.

**Result:** `public/index.html · styles.css · app.js`. Sample packets were verified against the engine:
`CW-001 eligible [D1,D3,D5] · CW-002 ineligible [D1,D6] · CW-003 insufficient_info [D1,D2,D3] ·
CW-004 insufficient_info [D1,D3] · CW-005 eligible [R01,R05,R07,R06]`.

**Steer on "polish":** mobile breakpoint under 600 px stacks the two panels; the button and a
`Ctrl/⌘+Enter` shortcut run the case; the status line reports `HTTP 200 · ms`.

---

## 6 · Test-and-revise loop (the evidence trail)

`node tests/run-tests.cjs` — **30 scenarios**, all passing before deploy:

| Group | Scenarios |
|---|---|
| Official demo | `CW-001` → eligible `[D1,D3,D5]` |
| Eligible / ineligible paths | multi-requirement eligible; CGPA below; active backlog; attendance below; branch allowed/denied; one permitted backlog vs two |
| Corrections | 7.2→6.8 (eligible→ineligible); 6.7→7.3 (ineligible→eligible); backlog count→0; withdrawal leaves a gap; policy correction raises threshold |
| Missing | pending backlog result; requirement never mentioned → policy alone |
| Conflict | two official records disagree; conflict + proven disqualifier → ineligible |
| Versioning | revised 2026 final beats 2025 final; draft with a newer year never beats a final; superseded final discarded |
| Distractors | another company's policy; another student; senior/WhatsApp/friend messages; 30-document packet |
| Wording edges | "7.0 and above" includes 7.0; 12th/10th percentages; attendance with a second percentage |
| Robustness | missing policy → valid minimal response; 400 on bad JSON; GET info; 204 CORS preflight |

Every failure in the table earlier in this log produced a code change **and** a regression test; the
suite was re-run after each change (22 → 25 → 28 → 30 tests).

---

## 7 · Deploy and live verification

- Netlify Function `netlify/functions/context-war.js` + `netlify.toml` rewrite `/api/context-war →
  /.netlify/functions/context-war` (status 200) and static publish `public/`.
- Deployed on Netlify: site `klymb-context-war` (`https://klymb-context-war.netlify.app`),
  production deploy `6b272bd579f9148fc3164e50` on 2026-12-20 10:14 KST, from commit
  `4087ab65e901d3acead8584e3a0ceb8c2aff50a9`.
- New Netlify sites in this account start with SSO login protection (`sso_login: true`), which returned
  a 401 login redirect to an unauthenticated caller. **Revision:** switched `sso_login` off for this
  site (same as the other public sites on the account) and re-checked from outside: `/` → 200 HTML,
  `/styles.css` and `/app.js` → 200, and the API is reachable with no sign-in.

```text
$ curl -s -X POST https://klymb-context-war.netlify.app/api/context-war \
    -H 'Content-Type: application/json' -d @cw_demo.json
{"case_id":"CW-001","decision":"eligible","evidence":["D1","D3","D5"], ...}

Live checks (2026-12-20 10:13–10:15 KST, from outside with no cookies):
  CW-001 official demo  → eligible          [D1, D3, D5]
  CW-002 correction      → ineligible        [D1, D6]
  CW-003 conflict        → insufficient_info [D1, D2, D3]
  CW-004 pending         → insufficient_info [D1, D3]
  GET  /api/context-war  → 200 service description
  OPTIONS /api/context-war → 204 (CORS preflight)
  POST invalid JSON      → 400 {"error":"invalid_json"}
  GET  /                 → 200 HTML (live UI ran CW-001 against the real endpoint: HTTP 200,
                           verdict Eligible, cited D1, D3, D5)
```
