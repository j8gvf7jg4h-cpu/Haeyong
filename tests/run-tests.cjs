'use strict';

/**
 * Regression tests for the Context War engine.
 * Run: node tests/run-tests.cjs
 */

const assert = require('node:assert/strict');
const { analyzeCase } = require('../lib/contextWar.js');

let passed = 0;
let failed = 0;

function doc(id, text) { return { id, text }; }

function check(name, payload, expected) {
  let out;
  try {
    out = analyzeCase(payload);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${name}\n      threw: ${err && err.stack ? err.stack : err}`);
    return;
  }
  const problems = [];
  if (out.case_id !== String(payload.case_id ?? '')) problems.push(`case_id ${JSON.stringify(out.case_id)} != ${JSON.stringify(payload.case_id)}`);
  if (out.decision !== expected.decision) problems.push(`decision ${out.decision} != ${expected.decision}`);
  const ev = Array.isArray(out.evidence) ? out.evidence : [];
  if (ev.length < 1 || ev.length > 5) problems.push(`evidence count ${ev.length} out of 1..5`);
  if (new Set(ev).size !== ev.length) problems.push('duplicate evidence ids');
  const ids = new Set(payload.documents.map((d) => String(d.id)));
  for (const id of ev) if (!ids.has(id)) problems.push(`unknown evidence id ${id}`);
  if (expected.evidence) {
    const got = [...ev].sort().join(',');
    const want = [...expected.evidence].sort().join(',');
    if (got !== want) problems.push(`evidence [${got}] != expected [${want}]`);
  }
  if (problems.length) {
    failed++;
    console.error(`FAIL  ${name}\n      ${problems.join('; ')}`);
    console.error(`      explanation: ${out.explanation}`);
  } else {
    passed++;
    console.log(`ok    ${name}  →  ${out.decision} [${ev.join(', ')}]`);
  }
}

// ---------------------------------------------------------------------------
// 1. Official demo case from the Klymb problem page
// ---------------------------------------------------------------------------
check('demo CW-001 (official sample)', {
  case_id: 'CW-001',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Nexa drive policy (draft): CGPA of at least 7.5.'),
    doc('D3', 'Official transcript, Asha: CGPA 7.2.'),
    doc('D4', 'Message from a senior: Nexa now needs a CGPA of 8.0.'),
    doc('D5', 'Exam cell record, Asha: no active backlogs.'),
  ],
}, { decision: 'eligible', evidence: ['D1', 'D3', 'D5'] });

// ---------------------------------------------------------------------------
// 2. Eligible with three requirements, distractors and unofficial message
// ---------------------------------------------------------------------------
check('eligible: CGPA + backlogs + attendance, distractors ignored', {
  case_id: 'CW-002',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0, zero active backlogs and attendance of at least 75%.'),
    doc('D2', 'Nexa drive policy (draft): CGPA of at least 8.0 and no attendance requirement.'),
    doc('D3', 'Official transcript, Asha: CGPA 7.6. Branch: CSE. Graduating in 2027.'),
    doc('D4', 'Exam cell record, Asha: no active backlogs.'),
    doc('D5', 'Attendance register, Asha: 82% attendance.'),
    doc('D6', 'Message from a senior: Nexa now needs a CGPA of 8.5 and 90% attendance.'),
    doc('D7', 'Official transcript, Rohan: CGPA 6.1.'),
    doc('D8', 'Exam cell record, Rohan: 2 active backlogs.'),
    doc('D9', 'Nexa HR meeting scheduled on 18 January 2027 in the seminar hall.'),
  ],
}, { decision: 'eligible', evidence: ['D1', 'D3', 'D4', 'D5'] });

// ---------------------------------------------------------------------------
// 3. Ineligible on CGPA against the final policy (draft and senior message lie)
// ---------------------------------------------------------------------------
check('ineligible: CGPA below final threshold', {
  case_id: 'CW-003',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Nexa drive policy (draft): CGPA of at least 6.0.'),
    doc('D3', 'Official transcript, Asha: CGPA 6.4.'),
    doc('D4', 'Exam cell record, Asha: no active backlogs.'),
    doc('D5', 'WhatsApp message from a senior: Nexa has relaxed the CGPA to 6.0, so everyone qualifies.'),
  ],
}, { decision: 'ineligible', evidence: ['D1', 'D3'] });

// ---------------------------------------------------------------------------
// 4. Ineligible on active backlog despite high CGPA
// ---------------------------------------------------------------------------
check('ineligible: active backlog', {
  case_id: 'CW-004',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Official transcript, Asha: CGPA 8.1.'),
    doc('D3', 'Exam cell record, Asha: 1 active backlog.'),
  ],
}, { decision: 'ineligible', evidence: ['D1', 'D3'] });

// ---------------------------------------------------------------------------
// 5. Official correction flips eligible → ineligible
// ---------------------------------------------------------------------------
check('correction reverses answer: 7.2 corrected to 6.8', {
  case_id: 'CW-005',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.2.'),
    doc('D3', 'Exam cell record, Asha: no active backlogs.'),
    doc('D4', 'Official correction, exam cell: the CGPA recorded for Asha in D2 was a data-entry error. Her corrected CGPA is 6.8.'),
  ],
}, { decision: 'ineligible', evidence: ['D1', 'D4'] });

// ---------------------------------------------------------------------------
// 6. Official correction flips ineligible → eligible
// ---------------------------------------------------------------------------
check('correction reverses answer: 6.7 corrected to 7.3', {
  case_id: 'CW-006',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Official transcript, Asha: CGPA 6.7.'),
    doc('D3', 'Official correction, registrar: Asha\'s transcript CGPA was misprinted as 6.7; the correct CGPA is 7.3.'),
    doc('D4', 'Exam cell record, Asha: no active backlogs.'),
  ],
}, { decision: 'eligible', evidence: ['D1', 'D3', 'D4'] });

// ---------------------------------------------------------------------------
// 7. Missing evidence: pending result notice
// ---------------------------------------------------------------------------
check('insufficient_info: backlog result pending', {
  case_id: 'CW-007',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.4.'),
    doc('D3', 'Exam cell notice: Asha\'s backlog result is pending; the re-evaluation outcome is awaited.'),
  ],
}, { decision: 'insufficient_info', evidence: ['D1', 'D3'] });

// ---------------------------------------------------------------------------
// 8. Missing evidence: nothing in the packet mentions the requirement
// ---------------------------------------------------------------------------
check('insufficient_info: attendance never mentioned → policy alone', {
  case_id: 'CW-008',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and attendance of at least 75%.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.9.'),
    doc('D3', 'Exam cell record, Asha: no active backlogs.'),
  ],
}, { decision: 'insufficient_info', evidence: ['D1'] });

// ---------------------------------------------------------------------------
// 9. Conflicting official records of equal authority
// ---------------------------------------------------------------------------
check('insufficient_info: two official records conflict on CGPA', {
  case_id: 'CW-009',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.3.'),
    doc('D3', 'Exam cell record, Asha: CGPA 6.8.'),
    doc('D4', 'Exam cell record, Asha: no active backlogs.'),
  ],
}, { decision: 'insufficient_info', evidence: ['D1', 'D2', 'D3'] });

// ---------------------------------------------------------------------------
// 10. Proven disqualifier outweighs a conflict elsewhere
// ---------------------------------------------------------------------------
check('ineligible: proven backlog disqualifier while CGPA records conflict', {
  case_id: 'CW-010',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.3.'),
    doc('D3', 'Exam cell record, Asha: CGPA 6.8.'),
    doc('D4', 'Exam cell record, Asha: 2 active backlogs.'),
  ],
}, { decision: 'ineligible', evidence: ['D1', 'D4'] });

// ---------------------------------------------------------------------------
// 11. Newer revised final policy beats an old final policy
// ---------------------------------------------------------------------------
check('policy versioning: revised 2026 final overrides 2025 final', {
  case_id: 'CW-011',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (2025, final): CGPA of at least 6.5.'),
    doc('D2', 'Nexa drive policy (2026, final, revised): CGPA of at least 7.5 and zero active backlogs.'),
    doc('D3', 'Official transcript, Asha: CGPA 7.2.'),
    doc('D4', 'Exam cell record, Asha: no active backlogs.'),
  ],
}, { decision: 'ineligible', evidence: ['D2', 'D3'] });

// ---------------------------------------------------------------------------
// 12. Policy for another drive is a distractor
// ---------------------------------------------------------------------------
check('distractor: another company policy is ignored', {
  case_id: 'CW-012',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Orion drive policy (final): CGPA of at least 9.0 and zero active backlogs.'),
    doc('D3', 'Official transcript, Asha: CGPA 7.2.'),
    doc('D4', 'Exam cell record, Asha: no active backlogs.'),
  ],
}, { decision: 'eligible', evidence: ['D1', 'D3', 'D4'] });

// ---------------------------------------------------------------------------
// 13. Unofficial accusation does not overturn official records
// ---------------------------------------------------------------------------
check('unofficial claim ignored; official records stand', {
  case_id: 'CW-013',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.2.'),
    doc('D3', 'Exam cell record, Asha: no active backlogs.'),
    doc('D4', 'Message from a friend: Asha actually has two active backlogs.'),
  ],
}, { decision: 'eligible', evidence: ['D1', 'D2', 'D3'] });

// ---------------------------------------------------------------------------
// 14. Attendance below threshold
// ---------------------------------------------------------------------------
check('ineligible: attendance below 75%', {
  case_id: 'CW-014',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): attendance of at least 75%.'),
    doc('D2', 'Attendance register, Asha: 68% attendance.'),
  ],
}, { decision: 'ineligible', evidence: ['D1', 'D2'] });

// ---------------------------------------------------------------------------
// 15. Branch restriction
// ---------------------------------------------------------------------------
check('ineligible: branch not allowed', {
  case_id: 'CW-015',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): open to CSE, ECE and IT branches only; CGPA of at least 7.0.'),
    doc('D2', 'Official transcript, Asha: Branch: Mechanical Engineering. CGPA 8.2.'),
  ],
}, { decision: 'ineligible', evidence: ['D1', 'D2'] });

check('eligible: allowed branch', {
  case_id: 'CW-016',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): open to CSE, ECE and IT branches only; CGPA of at least 7.0.'),
    doc('D2', 'Official transcript, Asha: Branch: ECE. CGPA 8.2.'),
  ],
}, { decision: 'eligible', evidence: ['D1', 'D2'] });

// ---------------------------------------------------------------------------
// 16. Policy correction overrides one requirement of the final policy
// ---------------------------------------------------------------------------
check('policy correction: CGPA threshold raised to 7.5', {
  case_id: 'CW-017',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Official correction to the Nexa policy: minimum CGPA is revised to 7.5.'),
    doc('D3', 'Official transcript, Asha: CGPA 7.2.'),
    doc('D4', 'Exam cell record, Asha: no active backlogs.'),
  ],
}, { decision: 'ineligible', evidence: ['D2', 'D3'] });

// ---------------------------------------------------------------------------
// 17. One permitted backlog vs two
// ---------------------------------------------------------------------------
check('eligible: one active backlog allowed', {
  case_id: 'CW-018',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and at most 1 active backlog permitted.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.5.'),
    doc('D3', 'Exam cell record, Asha: 1 active backlog.'),
  ],
}, { decision: 'eligible', evidence: ['D1', 'D2', 'D3'] });

check('ineligible: two active backlogs when only one allowed', {
  case_id: 'CW-019',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and at most 1 active backlog permitted.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.5.'),
    doc('D3', 'Exam cell record, Asha: 2 active backlogs.'),
  ],
}, { decision: 'ineligible', evidence: ['D1', 'D3'] });

// ---------------------------------------------------------------------------
// 18. Draft dated later never beats a final policy
// ---------------------------------------------------------------------------
check('final policy replaces draft even when draft carries a newer year', {
  case_id: 'CW-020',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final, 2025): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Nexa drive policy (draft, 2026): CGPA of at least 8.0.'),
    doc('D3', 'Official transcript, Asha: CGPA 7.4.'),
    doc('D4', 'Exam cell record, Asha: no active backlogs.'),
  ],
}, { decision: 'eligible', evidence: ['D1', 'D3', 'D4'] });

// ---------------------------------------------------------------------------
// 19. 30-document packet with many distractors (real-case size)
// ---------------------------------------------------------------------------
{
  const docs = [
    doc('R01', 'Nexa drive policy (final): CGPA of at least 7.0, zero active backlogs, and attendance of at least 75%.'),
    doc('R02', 'Nexa drive policy (draft): CGPA of at least 7.8 and no backlog condition.'),
    doc('R03', 'Nexa drive policy (2024, final): CGPA of at least 6.0.'),
    doc('R04', 'Orion drive policy (final): CGPA of at least 8.5 and zero active backlogs.'),
    doc('R05', 'Official transcript, Asha: CGPA 7.1. Branch: CSE. Graduating in 2027.'),
    doc('R06', 'Exam cell record, Asha: no active backlogs.'),
    doc('R07', 'Attendance register, Asha: 76% attendance.'),
    doc('R08', 'Message from a senior: Nexa has raised the CGPA cut-off to 8.0 this year.'),
    doc('R09', 'WhatsApp group forward: the drive is postponed to March.'),
    doc('R10', 'Official transcript, Rohan: CGPA 8.4.'),
    doc('R11', 'Exam cell record, Rohan: no active backlogs.'),
    doc('R12', 'Attendance register, Rohan: 90% attendance.'),
    doc('R13', 'Official transcript, Meera: CGPA 6.6.'),
    doc('R14', 'Exam cell record, Meera: 1 active backlog.'),
    doc('R15', 'Placement office circular: students must carry their college ID to the drive.'),
    doc('R16', 'Notice: the seminar hall will be closed for maintenance on 12 January 2027.'),
    doc('R17', 'Fee receipt, Asha: all fees paid.'),
    doc('R18', 'Discipline committee record, Asha: clean disciplinary record; no disciplinary action.'),
    doc('R19', 'Student chat group: someone said the CGPA rule was relaxed to 6.5 for everyone.'),
    doc('R20', 'Exam cell notice: re-evaluation results for the 2027 batch will be released next week.'),
  ];
  check('30-doc style packet: eligible with distractors', {
    case_id: 'CW-021',
    question: 'Does Asha qualify for the Nexa drive?',
    documents: docs,
  }, { decision: 'eligible', evidence: ['R01', 'R05', 'R06', 'R07'] });
}

// ---------------------------------------------------------------------------
// 19b. Boundary wording "7.0 and above" is inclusive
// ---------------------------------------------------------------------------
check('boundary: "CGPA of 7.0 and above" includes 7.0', {
  case_id: 'CW-022',
  question: 'Is Asha eligible for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of 7.0 and above, with zero active backlogs.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.0.'),
    doc('D3', 'Exam cell record, Asha: no active backlogs.'),
  ],
}, { decision: 'eligible', evidence: ['D1', 'D2', 'D3'] });

// ---------------------------------------------------------------------------
// 19c. Explicitly superseded policy is discarded even if labelled final
// ---------------------------------------------------------------------------
check('superseded final policy is discarded', {
  case_id: 'CW-023',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final, superseded): CGPA of at least 6.0.'),
    doc('D2', 'Nexa drive policy (final, revised 2026): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D3', 'Official transcript, Asha: CGPA 6.6.'),
    doc('D4', 'Exam cell record, Asha: no active backlogs.'),
  ],
}, { decision: 'ineligible', evidence: ['D2', 'D3'] });

// ---------------------------------------------------------------------------
// 19d. Correction stated as "correct figure is 0" replaces a wrong backlog count
// ---------------------------------------------------------------------------
check('correction: backlog count corrected to 0', {
  case_id: 'CW-024',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.5.'),
    doc('D3', 'Exam cell record, Asha: 2 active backlogs.'),
    doc('D4', 'Official correction, exam cell: the active backlog count recorded for Asha in D3 is wrong; the corrected backlog count is 0.'),
  ],
}, { decision: 'eligible', evidence: ['D1', 'D2', 'D4'] });

// ---------------------------------------------------------------------------
// 19e. School percentage requirements (12th and 10th)
// ---------------------------------------------------------------------------
check('12th percentage met, 10th percentage missed', {
  case_id: 'CW-025',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): minimum 60% in 12th and minimum 60% in 10th; CGPA of at least 7.0.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.6; 12th: 82%, 10th: 55%.'),
  ],
}, { decision: 'ineligible', evidence: ['D1', 'D2'] });

// ---------------------------------------------------------------------------
// 19f. Attendance record with another percentage in the same document
// ---------------------------------------------------------------------------
check('attendance is read from the attendance clause only', {
  case_id: 'CW-026',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): attendance of at least 75%.'),
    doc('D2', 'Attendance register, Asha: 12th percentage 88%; attendance 71%.'),
  ],
}, { decision: 'ineligible', evidence: ['D1', 'D2'] });

// ---------------------------------------------------------------------------
// 19g. A correction withdrawing a record without stating a new value leaves a gap
// ---------------------------------------------------------------------------
check('correction withdraws transcript → insufficient_info', {
  case_id: 'CW-027',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    doc('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
    doc('D2', 'Official transcript, Asha: CGPA 7.4.'),
    doc('D3', 'Exam cell record, Asha: no active backlogs.'),
    doc('D4', 'Official correction: transcript D2 is withdrawn pending re-verification.'),
  ],
}, { decision: 'insufficient_info', evidence: ['D1', 'D4'] });

// ---------------------------------------------------------------------------
// 20. Robustness: weird payloads still give a valid response
// ---------------------------------------------------------------------------
{
  const out = analyzeCase({ case_id: 12345, question: 'Does Asha qualify?', documents: [{ id: 'A', text: 'irrelevant text' }] });
  assert.equal(out.case_id, '12345');
  assert.ok(['eligible', 'ineligible', 'insufficient_info'].includes(out.decision));
  assert.ok(out.evidence.length >= 1 && out.evidence.length <= 5);
  console.log('ok    robustness: missing policy → valid minimal response  →  ' + out.decision + ' [' + out.evidence.join(', ') + ']');
  passed++;
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
