# Context War

**Which five records, or fewer, prove whether a student qualifies?**

A deterministic placement-eligibility agent built for the **Klymb Vibe Code Hackathon** (Problem 1 — Context War).
Given a question and a packet of up to 30 short records — final and draft policies, official transcripts,
corrections, pending notices and noisy messages — it returns one decision and the smallest set of records
that proves it.

| | |
|---|---|
| **Live URL** | `https://klymb-context-war.netlify.app` |
| **Endpoint** | `POST https://klymb-context-war.netlify.app/api/context-war` |
| **Deployed commit** | `4087ab65e901d3acead8584e3a0ceb8c2aff50a9` (the commit live on Netlify; the follow-up commit only records the URL and the verification log) |
| **AI usage log** | [`PROMPTS.md`](PROMPTS.md) |

---

## What it does

| Input (one case) | Output (JSON) |
|---|---|
| `case_id`, `question`, `documents: [{ id, text }]` — 30 records in a real case | `case_id`, `decision` (`eligible` / `ineligible` / `insufficient_info`), `evidence` (1–5 distinct document IDs from the request) |

Example — the official demo case (`CW-001`):

```json
// request
{
  "case_id": "CW-001",
  "question": "Does Asha qualify for the Nexa drive?",
  "documents": [
    { "id": "D1", "text": "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D2", "text": "Nexa drive policy (draft): CGPA of at least 7.5." },
    { "id": "D3", "text": "Official transcript, Asha: CGPA 7.2." },
    { "id": "D4", "text": "Message from a senior: Nexa now needs a CGPA of 8.0." },
    { "id": "D5", "text": "Exam cell record, Asha: no active backlogs." }
  ]
}

// response
{ "case_id": "CW-001", "decision": "eligible", "evidence": ["D1", "D3", "D5"] }
```

```bash
curl -s -X POST https://klymb-context-war.netlify.app/api/context-war \
  -H 'Content-Type: application/json' -d @case.json
```

The response also carries `explanation`, `requirements`, `policy` and `ignored` fields for the interface.
The grader ignores them; the three contract fields are always exactly `case_id`, `decision`, `evidence`.

### Contract details enforced by the endpoint

- Accepts `POST` with no sign-in; replies with JSON in well under a second (limit: 30 s).
- `decision` is always one of `eligible`, `ineligible`, `insufficient_info`.
- `evidence` is always 1–5 **distinct** IDs that exist in the request, written exactly as given.
  Duplicate, unknown or missing IDs, or more than five, would invalidate the response — the handler
  re-validates the list against the request before replying and falls back to a valid minimal response
  if anything inside the engine throws.

---

## How it decides

1. **Separate authority.** Every document is classified before it is read: final/draft policy,
   official record (transcript, exam cell, registrar, grade card, attendance register, discipline
   committee, fee record, placement cell), official correction, pending notice, or unofficial message
   (senior, WhatsApp, forwarded chat, friend, social post). Unofficial text never enters a decision.
2. **Resolve versions.** The governing policy is chosen per drive: a final policy replaces its draft;
   a revised/amended final replaces an older edition; an explicitly superseded policy is set aside.
   An official correction replaces the earlier value for the facts it states (a correction that only
   withdraws a record turns that fact into a gap). Documents about another student or another drive
   are excluded.
3. **Parse the policy into requirements.** CGPA, active backlogs/arrears, attendance, 10th/12th/graduation
   percentages, branch, graduating batch or final-year, age, work experience, aptitude test, disciplinary
   record, dues, placement status, citizenship — with inclusive/exclusive bounds (`at least`, `minimum`,
   `at most`, `zero`, `no …`, `and above`, `or higher`, …).
4. **Evaluate each requirement** against the student's official records as *satisfied*, *violated*,
   *missing*, or *conflict* (one record passes and another official record fails the same requirement).
5. **Decide and cite the minimum.**
   - any *violated* → **ineligible**: final policy + the single record that proves the disqualifier;
   - else any *conflict* → **insufficient_info**: final policy + both conflicting records;
   - else any *missing* → **insufficient_info**: final policy + the pending notice if one shows the gap,
     otherwise the policy alone;
   - else **eligible**: final policy + one proof record per requirement (role-appropriate: transcript
     for CGPA and branch, exam cell for backlogs, attendance register for attendance, …; corrections
     win over superseded records).

### Why the citations are minimal

The case score is **40 for the decision + up to 60 for evidence**, where
`evidence = 120 × matching IDs ÷ (submitted IDs + expected IDs)`. Every extra citation lowers the ratio
(official demo: 3 of 3 → 60 pts, 2 of 3 → 48, 5 with 2 unrelated → 45), so the engine returns exactly
the records it used and never pads the list.

### Determinism

No LLM calls, no network requests, no API keys, no randomness, no time-dependent behaviour.
Same packet in → same answer out, in a few milliseconds. That keeps the grading window
(after the deadline, up to 100 sequential requests) reliable and reproducible.

---

## Repository layout

```
lib/contextWar.js              deterministic decision engine (shared by tests, function and CLI)
netlify/functions/context-war.js   POST /api/context-war Netlify Function (+ CORS, GET/OPTIONS, validation)
netlify.toml                   /api/context-war → function rewrite; publishes public/
public/index.html|styles.css|app.js  live interface: edit a packet, call the real endpoint, see the proof
tests/run-tests.cjs            30 regression scenarios (demo, corrections, conflicts, pending, distractors, …)
scripts/local-server.cjs       local dev server mirroring the deployed routing
PROMPTS.md                     AI-usage log — how the solution was prompted, tested and revised
```

## Run it locally

```bash
node tests/run-tests.cjs   # 30 scenarios, plain Node ≥ 18, no dependencies
npm start                  # http://localhost:8888 (static UI + POST /api/context-war)
```

## How it was built (disclosure)

- **Pre-built: none.** No application code, repository or commit existed before kickoff. Earlier
  planning notes covered an unrelated idea (CheckProof); they were discarded when the official problems
  were published. Everything in this repository was written after kickoff for Context War.
- **AI tools:** used as a coding assistant with the official problem statement and API contract as the
  brief; the full steering and revision trail is in [`PROMPTS.md`](PROMPTS.md).
- **No keys, no personal data, fictional names only.** The runtime needs no API key, so none is stored
  and none can leak.

## Known limitations

- Requirement parsing is rule-based. It covers the campus-placement requirement families listed above
  (CGPA, backlogs, attendance, school percentages, branch, batch, age, experience, test, discipline,
  dues, placement status). An exotic requirement phrased outside those families is not evaluated; it is
  not silently invented either.
- Conflicts are detected when one official record satisfies a requirement and another official record
  fails the same requirement. Two official values that both pass are treated as satisfied.
- The engine reads English records, matching the language of the problem statement.
