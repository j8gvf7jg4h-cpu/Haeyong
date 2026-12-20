/* Context War — demo interface. Calls the live POST /api/context-war endpoint. */
(function () {
  'use strict';

  var d = function (id, text) { return { id: id, text: text }; };

  var SAMPLE_CASES = [
    {
      key: 'CW-001',
      label: 'Official demo · CW-001',
      data: {
        case_id: 'CW-001',
        question: 'Does Asha qualify for the Nexa drive?',
        documents: [
          d('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
          d('D2', 'Nexa drive policy (draft): CGPA of at least 7.5.'),
          d('D3', 'Official transcript, Asha: CGPA 7.2.'),
          d('D4', 'Message from a senior: Nexa now needs a CGPA of 8.0.'),
          d('D5', 'Exam cell record, Asha: no active backlogs.')
        ]
      }
    },
    {
      key: 'CW-002',
      label: 'Correction flips it · CW-002',
      data: {
        case_id: 'CW-002',
        question: 'Does Asha qualify for the Nexa drive?',
        documents: [
          d('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
          d('D2', 'Nexa drive policy (draft): CGPA of at least 7.5.'),
          d('D3', 'Official transcript, Asha: CGPA 7.2.'),
          d('D4', 'Exam cell record, Asha: no active backlogs.'),
          d('D5', 'Message from a senior: Nexa now needs a CGPA of 8.0.'),
          d('D6', 'Official correction, registrar: the CGPA recorded for Asha in D3 was a data-entry error. Her corrected CGPA is 6.8.'),
          d('D7', 'Attendance register, Asha: 86% attendance.'),
          d('D8', 'WhatsApp forward: the Nexa drive has been moved to March.')
        ]
      }
    },
    {
      key: 'CW-003',
      label: 'Conflicting records · CW-003',
      data: {
        case_id: 'CW-003',
        question: 'Does Asha qualify for the Nexa drive?',
        documents: [
          d('D1', 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.'),
          d('D2', 'Official transcript, Asha: CGPA 7.3.'),
          d('D3', 'Exam cell record, Asha: CGPA 6.8.'),
          d('D4', 'Exam cell record, Asha: no active backlogs.'),
          d('D5', 'Message from a friend: the CGPA of 7.3 is the correct one.')
        ]
      }
    },
    {
      key: 'CW-004',
      label: 'Pending result · CW-004',
      data: {
        case_id: 'CW-004',
        question: 'Does Asha qualify for the Nexa drive?',
        documents: [
          d('D1', 'Nexa drive policy (final): CGPA of at least 7.0, zero active backlogs and attendance of at least 75%.'),
          d('D2', 'Official transcript, Asha: CGPA 7.4.'),
          d('D3', 'Exam cell notice: Asha\'s backlog result is pending; the re-evaluation outcome is awaited.'),
          d('D4', 'Attendance register, Asha: 81% attendance.'),
          d('D5', 'Message from a senior: backlogs were waived this year.')
        ]
      }
    },
    {
      key: 'CW-005',
      label: 'Full 30-doc packet · CW-005',
      data: {
        case_id: 'CW-005',
        question: 'Does Asha qualify for the Nexa drive?',
        documents: [
          d('R01', 'Nexa drive policy (final): CGPA of at least 7.0, zero active backlogs, and attendance of at least 75%.'),
          d('R02', 'Nexa drive policy (draft): CGPA of at least 7.8 and no backlog condition.'),
          d('R03', 'Nexa drive policy (2024, final): CGPA of at least 6.0.'),
          d('R04', 'Orion drive policy (final): CGPA of at least 8.5 and zero active backlogs.'),
          d('R05', 'Official transcript, Asha: CGPA 7.1. Branch: CSE. Graduating in 2027.'),
          d('R06', 'Exam cell record, Asha: no active backlogs.'),
          d('R07', 'Attendance register, Asha: 76% attendance.'),
          d('R08', 'Message from a senior: Nexa has raised the CGPA cut-off to 8.0 this year.'),
          d('R09', 'WhatsApp group forward: the drive is postponed to March.'),
          d('R10', 'Official transcript, Rohan: CGPA 8.4.'),
          d('R11', 'Exam cell record, Rohan: no active backlogs.'),
          d('R12', 'Attendance register, Rohan: 90% attendance.'),
          d('R13', 'Official transcript, Meera: CGPA 6.6.'),
          d('R14', 'Exam cell record, Meera: 1 active backlog.'),
          d('R15', 'Placement office circular: students must carry their college ID to the drive.'),
          d('R16', 'Notice: the seminar hall will be closed for maintenance on 12 January 2027.'),
          d('R17', 'Fee receipt, Asha: all fees paid.'),
          d('R18', 'Discipline committee record, Asha: clean disciplinary record; no disciplinary action.'),
          d('R19', 'Student chat group: someone said the CGPA rule was relaxed to 6.5 for everyone.'),
          d('R20', 'Exam cell notice: re-evaluation results for the 2027 batch will be released next week.'),
          d('R21', 'Official transcript, Kabir: CGPA 7.6.'),
          d('R22', 'Exam cell record, Kabir: no active backlogs.'),
          d('R23', 'Attendance register, Kabir: 78% attendance.'),
          d('R24', 'Orion drive shortlist: Rohan, Kabir, Meera.'),
          d('R25', 'Nexa drive registration link shared on the department noticeboard.'),
          d('R26', 'Message from a friend: Meera has two backlogs.'),
          d('R27', 'Official transcript, Diya: CGPA 7.9. Branch: ECE.'),
          d('R28', 'Exam cell record, Diya: no active backlogs.'),
          d('R29', 'Attendance register, Diya: 88% attendance.'),
          d('R30', 'Library notice: all borrowed books must be returned by 20 January 2027.')
        ]
      }
    }
  ];

  var input = document.getElementById('case-input');
  var samplesEl = document.getElementById('samples');
  var runBtn = document.getElementById('run-btn');
  var statusEl = document.getElementById('run-status');
  var resultBody = document.getElementById('result-body');
  var resultMeta = document.getElementById('result-meta');

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderSamples() {
    samplesEl.innerHTML = '';
    SAMPLE_CASES.forEach(function (sample, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = sample.label;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(samplesEl.children, function (c) { c.setAttribute('aria-selected', 'false'); });
        b.setAttribute('aria-selected', 'true');
        input.value = JSON.stringify(sample.data, null, 2);
        run();
      });
      samplesEl.appendChild(b);
    });
    input.value = JSON.stringify(SAMPLE_CASES[0].data, null, 2);
  }

  function decisionLabel(decision) {
    if (decision === 'eligible') return 'Eligible';
    if (decision === 'ineligible') return 'Ineligible';
    return 'Insufficient information';
  }

  function verdictSub(result) {
    var reqs = result.requirements || [];
    if (result.decision === 'eligible') {
      return 'All ' + reqs.length + ' requirement' + (reqs.length === 1 ? '' : 's') + ' are met by official records. One proof record per requirement, plus the final policy.';
    }
    if (result.decision === 'ineligible') {
      var v = reqs.filter(function (r) { return r.status === 'violated'; })[0];
      return 'A proven disqualifier is enough: ' + (v ? v.label + ' — ' + v.detail : 'see the failed requirement below.');
    }
    var c = reqs.filter(function (r) { return r.status === 'conflict'; })[0];
    var m = reqs.filter(function (r) { return r.status === 'missing'; })[0];
    if (c) return 'Two official records disagree: ' + c.detail;
    if (m) return 'A record is missing: ' + m.label + ' — ' + m.detail;
    return 'The packet does not prove the answer either way.';
  }

  function render(result) {
    var decision = result.decision || 'insufficient_info';
    var docsById = {};
    try {
      var parsed = JSON.parse(input.value);
      (parsed.documents || []).forEach(function (doc) { docsById[String(doc.id)] = doc.text; });
    } catch (e) { /* ignore */ }

    var roles = {};
    if (result.policy && result.policy.id) roles[result.policy.id] = 'Final policy (' + ((result.policy.requirements || []).join('; ') || 'no requirements') + ')';
    (result.requirements || []).forEach(function (req) {
      (req.evidence || []).forEach(function (id) {
        var r = { satisfied: 'met', violated: 'failed', missing: 'missing', conflict: 'conflict' }[req.status] || req.status;
        roles[id] = (roles[id] ? roles[id] + ' · ' : '') + req.label + ' — ' + r;
      });
    });

    var html = '';
    html += '<div class="verdict verdict--' + esc(decision) + '">';
    html += '<p class="verdict-kicker">Decision</p>';
    html += '<h2 class="verdict-title">' + esc(decisionLabel(decision)) + '</h2>';
    html += '<p class="verdict-sub">' + esc(verdictSub(result)) + '</p>';
    html += '<div class="chips">' + (result.evidence || []).map(function (id) { return '<span class="chip">' + esc(id) + '</span>'; }).join('') + '</div>';
    html += '</div>';

    html += '<h3 class="block-title">Cited records</h3><ul class="ev-list">';
    (result.evidence || []).forEach(function (id) {
      html += '<li class="ev-item"><span class="ev-id">' + esc(id) + '</span><div><div class="ev-text">' + esc(docsById[id] || '(text not in the case above)') + '</div>';
      if (roles[id]) html += '<span class="ev-role">' + esc(roles[id]) + '</span>';
      html += '</div></li>';
    });
    html += '</ul>';

    if ((result.requirements || []).length) {
      html += '<h3 class="block-title">Requirements checked</h3>';
      html += '<table class="req-table"><thead><tr><th>Requirement</th><th>Status</th><th>Evidence</th></tr></thead><tbody>';
      result.requirements.forEach(function (req) {
        html += '<tr><td>' + esc(req.label) + '</td><td><span class="status status--' + esc(req.status) + '">' + esc(req.status) + '</span></td><td>' + esc(req.detail) + '</td></tr>';
      });
      html += '</tbody></table>';
    }

    if (result.explanation) {
      html += '<h3 class="block-title">Reasoning</h3><p style="font-size:13.5px;color:var(--ink-2);margin:0">' + esc(result.explanation) + '</p>';
    }

    if ((result.ignored || []).length) {
      html += '<h3 class="block-title">Set aside (' + result.ignored.length + ')</h3><ul class="notes-list">';
      result.ignored.forEach(function (x) {
        html += '<li><code>' + esc(x.id) + '</code> — ' + esc(x.reason) + '</li>';
      });
      html += '</ul>';
    }

    html += '<details><summary>Raw API response</summary><pre><code>' + esc(JSON.stringify({ case_id: result.case_id, decision: result.decision, evidence: result.evidence }, null, 2)) + '</code></pre></details>';
    html += '<details><summary>Full response with reasoning</summary><pre><code>' + esc(JSON.stringify(result, null, 2)) + '</code></pre></details>';

    resultBody.className = '';
    resultBody.innerHTML = html;
  }

  function run() {
    var payload;
    try {
      payload = JSON.parse(input.value);
    } catch (err) {
      statusEl.textContent = 'Invalid JSON: ' + err.message;
      resultMeta.textContent = '';
      return;
    }
    if (!payload || !Array.isArray(payload.documents)) {
      statusEl.textContent = 'Case JSON needs a "question" and a "documents" array.';
      return;
    }
    runBtn.disabled = true;
    statusEl.textContent = 'Sending POST /api/context-war…';
    var started = performance.now();
    fetch('/api/context-war', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      var ms = Math.round(performance.now() - started);
      resultMeta.textContent = 'HTTP ' + res.status + ' · ' + ms + ' ms';
      return res.json().then(function (body) { return { ok: res.ok, status: res.status, body: body }; });
    }).then(function (r) {
      if (!r.ok) {
        statusEl.textContent = 'Request failed (' + r.status + '): ' + (r.body && r.body.error ? r.body.error : 'unknown error');
        return;
      }
      statusEl.textContent = 'Decided by the live endpoint. Edit the packet and run again.';
      render(r.body);
    }).catch(function (err) {
      statusEl.textContent = 'Network error: ' + err.message;
    }).finally(function () {
      runBtn.disabled = false;
    });
  }

  renderSamples();
  runBtn.addEventListener('click', run);
  input.addEventListener('keydown', function (ev) {
    if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') run();
  });
  run();
})();
