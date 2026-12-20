'use strict';

/**
 * Context War — deterministic placement-eligibility agent.
 *
 * Contract (Klymb Vibe Code Hackathon):
 *   POST /api/context-war
 *   Request : { case_id, question, documents: [{ id, text }, ...] }
 *   Response: { case_id, decision: "eligible" | "ineligible" | "insufficient_info",
 *               evidence: [documentId, ...] (1..5 distinct ids from the request) }
 *
 * The engine is pure, deterministic JavaScript: no network calls, no API keys,
 * no runtime dependencies. Extra response fields (explanation, requirements,
 * ignored) are ignored by the grader and drive the demo UI.
 */

// ---------------------------------------------------------------------------
// text helpers
// ---------------------------------------------------------------------------

const NUM_WORDS = {
  zero: 0, no: 0, none: 0, nil: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

function norm(s) {
  return String(s == null ? '' : s)
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}
function lc(s) { return norm(s).toLowerCase(); }
function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function wordNum(w) {
  if (w == null) return null;
  const k = String(w).toLowerCase().trim();
  if (/^\d+(?:\.\d+)?$/.test(k)) return parseFloat(k);
  if (Object.prototype.hasOwnProperty.call(NUM_WORDS, k)) return NUM_WORDS[k];
  return null;
}
function uniq(arr) { return Array.from(new Set(arr)); }
function opSymbol(op) { return { min: '≥', gt: '>', max: '≤', lt: '<' }[op] || '≥'; }

// ---------------------------------------------------------------------------
// document classification
// ---------------------------------------------------------------------------

const UNOFFICIAL_RE = [
  /\bmessage from\b/i, /\bwhatsapp\b/i, /\bforwarded\b/i, /\brumou?r\b/i,
  /\b(?:a|college|final[- ]year|our)\s+senior\b|\bsenior\s+(?:says?|said|claims?|told|shared|posted|wrote|message)/i,
  /\bfriend(?:'s)?\b/i, /\bsocial media\b/i, /\btweet(?:ed|s)?\b/i, /\bgroup chat\b/i,
  /\bchat(?: message| screenshot| group)?\b/i, /\bscreenshot\b/i, /\bcoaching\b/i,
  /\bquora\b/i, /\bblog\b/i, /\binformal\b/i, /\bunverified\b/i, /\bword on (?:the )?street\b/i,
  /\bi heard\b/i, /\bheard from\b/i, /\btold me\b/i, /\bclaims?\b/i, /\bclaiming\b/i,
  /\balleges?\b/i, /\bsays\b/i, /\bsaid\b/i, /\bposted (?:on|by|in)\b/i, /\bshared (?:on|in|by)\b/i,
  /\binstagram\b/i, /\blinkedin post\b/i,
  /\bemail from (?:a |an |the )?(?:student|senior|friend|alumnus|alumni|candidate)\b/i,
  /\bletter from (?:a |an |the )?(?:student|senior|friend)\b/i,
  /\bstudents? (?:say|claim|believe|are saying)\b/i, /\bpassing (?:around|on)\b/i, /\btelegram\b/i,
];

const OFFICIAL_RE = [
  /\bofficial\b/i, /\btranscript\b/i, /\bexam(?:ination)? cell\b/i, /\bcontroller of examinations?\b/i,
  /\bregistrar\b/i, /\buniversity record\b/i, /\bcollege record\b/i, /\bacademic record\b/i,
  /\bgrade card\b/i, /\bmarksheet\b/i, /\bmark sheet\b/i, /\battendance (?:register|record|sheet)\b/i,
  /\bdiscipline committee\b/i, /\bplacement cell (?:record|register|database|office)\b/i,
  /\bplacement office\b/i, /\bfee (?:receipt|record|office)\b/i, /\baccounts (?:office|section)\b/i,
  /\bstudent record\b/i, /\binstitute record\b/i,
  /\b(?:result|exam|examination|registrar|placement|college|university|department) (?:notice|memo|circular|communication)\b/i,
  /\bmemo from\b/i,
];

const GAP_RE = /\b(?:pending|awaited|awaiting|not yet|under (?:verification|process|review|scrutiny|evaluation)|yet to|to be (?:declared|announced|verified|confirmed|published|issued|released)|not (?:declared|published|available|received|confirmed|released|issued)|inconclusive|verification (?:is )?(?:pending|in progress|underway)|result (?:is )?awaited|awaiting (?:result|confirmation|verification|board|university)|withheld|on hold)\b/i;

const CORRECTION_RE = /\b(?:correction|corrected|corrigendum|errata|amend(?:ed|ment)?|rectif(?:ied|ication)|stands? corrected|supersedes?|superseded|replaces? (?:the )?(?:earlier|previous|old|original)|revised (?:record|entry|grade|marks|transcript|result)|revoked|withdrawn|set aside|overturned|re-?issue(?:d)?)\b/i;

function isUnofficial(text) { return UNOFFICIAL_RE.some((re) => re.test(text)); }
function isOfficial(text) { return OFFICIAL_RE.some((re) => re.test(text)); }

function classifyDoc(doc) {
  const text = doc.text;
  const unofficial = isUnofficial(text);
  const officialMarker = isOfficial(text);
  const policyWords = /\b(?:policy|policies|eligibility (?:criteria|norms?|conditions?|requirements?|rules?)|selection criteria|drive criteria|placement criteria|hiring criteria|recruitment criteria)\b/i.test(text);
  const recordHeading = /\b(?:transcript|exam(?:ination)? cell|attendance (?:register|record)|discipline committee|fee (?:receipt|record)|marksheet|grade card)\b/i.test(text);
  const isPolicy = !unofficial && policyWords && !(recordHeading && !/\bpolicy\b/i.test(text));
  const draft = isPolicy && /\b(?:draft|provisional|proposed|preliminary|for (?:review|approval|feedback)|working (?:copy|draft)|tentative)\b/i.test(text);
  const final = isPolicy && /\bfinal\b/i.test(text);
  const correction = CORRECTION_RE.test(text) && !(isPolicy && /\brevised policy\b/i.test(text) && !/\b(?:correction|corrected|corrigendum|errata|amend|supersedes?|replaces)\b/i.test(text));
  return {
    ...doc,
    unofficial,
    official: !unofficial && officialMarker,
    isPolicy,
    draft,
    final,
    correction: Boolean(correction),
  };
}

// ---------------------------------------------------------------------------
// question parsing: student + drive/company
// ---------------------------------------------------------------------------

function policyHeaderTokens(text) {
  const t = norm(text);
  const head = t.split(/[:—–]/)[0] || '';
  const cleaned = head
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b(?:drive|policy|policies|eligibility|criteria|guidelines?|final|draft|revised|updated|amended|official|notice|correction|for|the|a|an|and|of|to|20\d\d|campus|placement|recruitment|hiring|students?|rules?|batch)\b/gi, ' ')
    .replace(/[^A-Za-z0-9&.' -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.split(' ').map((w) => w.toLowerCase()).filter((w) => w.length >= 2);
}

function extractStudentName(question, docs) {
  const q = norm(question);
  const stops = new Set(['the', 'this', 'that', 'these', 'those', 'he', 'she', 'they', 'student', 'candidate', 'any', 'all', 'his', 'her', 'their', 'for', 'in', 'at', 'to', 'of', 'and', 'or', 'is', 'it', 'do', 'does', 'a', 'an']);
  const m1 = q.match(/\b(?:does|do|is|are|can|could|will|would|should|has|had|may)\s+([A-Z][a-zA-Z]+)\b/);
  if (m1 && !stops.has(m1[1].toLowerCase())) return m1[1];
  const m2 = q.match(/\b([A-Z][a-zA-Z]+)\s+(?:qualify|qualifies|eligible|apply|applies|meet|meets|satisfy|satisfies|pass|passes|clear|clears)\b/);
  if (m2 && !stops.has(m2[1].toLowerCase())) return m2[1];
  const policyTokens = new Set();
  docs.forEach((d) => { if (d.isPolicy) policyHeaderTokens(d.text).forEach((w) => policyTokens.add(w)); });
  const caps = q.match(/\b[A-Z][a-z]{2,}\b/g) || [];
  for (const c of caps) {
    if (stops.has(c.toLowerCase()) || policyTokens.has(c.toLowerCase())) continue;
    const re = new RegExp('\\b' + escapeRe(c) + '\\b', 'i');
    if (docs.some((d) => !d.isPolicy && re.test(d.text))) return c;
  }
  if (caps.length) return caps[0];
  return null;
}

function mentionsStudent(doc, student) {
  if (!student) return false;
  return new RegExp('\\b' + escapeRe(student) + '\\b', 'i').test(doc.text);
}

function policyMatchesQuestion(doc, question) {
  const ql = lc(question);
  const tokens = policyHeaderTokens(doc.text);
  if (!tokens.length) return true;
  return tokens.some((t) => new RegExp('\\b' + escapeRe(t) + '\\b', 'i').test(ql));
}

// ---------------------------------------------------------------------------
// policy requirement parsing
// ---------------------------------------------------------------------------

function bodyAfterHeader(text) {
  const t = norm(text);
  const ci = t.indexOf(':');
  if (ci > 0 && ci < 200 && /policy|criteria|guideline|notice|correction|memo/i.test(t.slice(0, ci))) {
    return t.slice(ci + 1).trim();
  }
  return t;
}

function detectNumericOp(cl, fallback) {
  const hasMin = /\b(?:at least|minimum|min\.?|not less than|no less than|≥|>=|or more|or above|or higher|and above|and higher|and more|and over|no lower than|not below|not under|not lower than)\b/.test(cl);
  const hasMax = /\b(?:at most|maximum|max\.?|not more than|no more than|up to|upto|≤|<=|not exceeding|or less|or fewer|and below|and lower|and under|and less|no greater than)\b/.test(cl);
  if (hasMin) return 'min';
  if (hasMax) return 'max';
  if (/\b(?:more than|above|over|greater than|exceeding|higher than)\b/.test(cl)) return 'gt';
  if (/\b(?:less than|below|under|lower than|fewer than)\b/.test(cl)) return 'lt';
  return fallback;
}

function numberNear(cl, keywordRe) {
  const m = keywordRe.exec(cl);
  if (!m) return null;
  const tail = cl.slice(m.index + m[0].length, m.index + m[0].length + 48);
  const mt = tail.match(/\b(\d+(?:\.\d+)?)\b/);
  if (mt) return { value: parseFloat(mt[1]), index: m.index };
  const head = cl.slice(Math.max(0, m.index - 30), m.index);
  const mh = head.match(/(\d+(?:\.\d+)?)\s*$/);
  if (mh) return { value: parseFloat(mh[1]), index: m.index };
  return null;
}

const BRANCH_DETECTORS = [
  ['CSE', /\bcse\b|computer science(?: & engineering| and engineering)?|comp(?:uter)? sci(?:ence)?\b/i],
  ['IT', /\binformation technology\b|\bIT\b/],
  ['ECE', /\bece\b|electronics (?:&|and) communication|electronics and communication engineering/i],
  ['EEE', /\beee\b|electrical (?:&|and) electronics/i],
  ['EE', /\bee\b|\belectrical engineering\b|\belectrical\b/i],
  ['ME', /\bME\b|\bmechanical(?: engineering)?\b/i],
  ['CE', /\bCE\b|\bcivil(?: engineering)?\b/i],
  ['CHEM', /\bchemical engineering\b/i],
  ['AIML', /\bai\s*(?:&|\/|and)\s*ml\b|artificial intelligence|machine learning|\baiml\b/i],
  ['DS', /\bdata science\b/i],
  ['BT', /\bbiotech(?:nology)?\b/i],
  ['MBA', /\bmba\b/i],
  ['MCA', /\bmca\b/i],
  ['BSC', /\bb\.?sc\b/i],
];

function detectBranches(text) {
  const out = [];
  for (const [code, re] of BRANCH_DETECTORS) if (re.test(text)) out.push(code);
  return uniq(out);
}

function parsePolicyRequirements(text) {
  const body = bodyAfterHeader(text);
  const chunks = body
    .split(/(?<=[.;])\s+|\n+|[•·]\s*|\s+\|\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
  const reqs = [];

  const add = (req) => {
    if (!req || !req.key) return;
    const existing = reqs.find((r) => r.key === req.key);
    if (!existing) { reqs.push(req); return; }
    if (existing.kind === 'set' && req.kind === 'set') {
      existing.allowed = uniq([...(existing.allowed || []), ...(req.allowed || [])]);
      return;
    }
    if (existing.kind === 'bool' && req.kind === 'bool') { existing.must = existing.must && req.must; return; }
    if (['min', 'gt', 'max', 'lt'].includes(existing.kind) && ['min', 'gt', 'max', 'lt'].includes(req.kind)) {
      const lowerKinds = new Set(['min', 'gt']);
      const eLower = lowerKinds.has(existing.kind);
      const rLower = lowerKinds.has(req.kind);
      if (eLower && rLower) { if (req.value > existing.value) Object.assign(existing, req); }
      else if (!eLower && !rLower) { if (req.value < existing.value) Object.assign(existing, req); }
      else if (rLower) Object.assign(existing, req);
    }
  };

  for (const c of chunks) {
    const cl = c.toLowerCase();

    // ---- CGPA / GPA / CPI ----
    if (/\b(?:cgpa|gpa|cpi|sgpa)\b/.test(cl)) {
      if (!/\b(?:no|any) (?:minimum )?(?:cgpa|gpa|cpi)\b/.test(cl)) {
        const hit = numberNear(cl, /\b(?:cgpa|gpa|cpi|sgpa)\b/);
        if (hit && hit.value > 0 && hit.value <= 10.5) {
          const op = detectNumericOp(cl, 'min');
          add({ key: 'cgpa', kind: op, value: hit.value, label: `CGPA ${opSymbol(op)} ${hit.value}` });
        }
      }
    }

    // ---- attendance ----
    if (/\battendance\b/.test(cl)) {
      const m = cl.match(/(\d+(?:\.\d+)?)\s*%/) || cl.match(/attendance[^0-9]{0,25}(\d+(?:\.\d+)?)/);
      if (m) {
        const op = detectNumericOp(cl, 'min');
        add({ key: 'attendance', kind: op, value: parseFloat(m[1]), unit: '%', label: `Attendance ${opSymbol(op)} ${m[1]}%` });
      }
    }

    // ---- percentages (10th / 12th / graduation / aggregate) ----
    if (/(?:percentage|percent|%|\bmarks?\b|aggregate|score)/.test(cl) && !/\battendance\b/.test(cl)) {
      const m = cl.match(/(\d+(?:\.\d+)?)\s*%/) || cl.match(/(?:percentage|percent|aggregate|marks?|score)[^0-9]{0,20}(\d+(?:\.\d+)?)/);
      if (m) {
        const v = parseFloat(m[1]);
        const op = detectNumericOp(cl, 'min');
        const is12 = /\b(?:12th|class xii|class 12|higher secondary|hsc|intermediate|senior secondary)\b/.test(cl);
        const is10 = /\b(?:10th|class x\b|class 10|matric|ssc|secondary school)\b/.test(cl);
        const isGrad = /\b(?:graduation|graduating|degree|b\.?tech|b\.?e\.?\b|engineering|under-?graduate)\b/.test(cl);
        if (is12) add({ key: 'pct_12', kind: op, value: v, unit: '%', label: `12th percentage ${opSymbol(op)} ${v}%` });
        if (is10) add({ key: 'pct_10', kind: op, value: v, unit: '%', label: `10th percentage ${opSymbol(op)} ${v}%` });
        if (isGrad && !is12 && !is10) add({ key: 'pct_grad', kind: op, value: v, unit: '%', label: `Graduation percentage ${opSymbol(op)} ${v}%` });
        if (!is12 && !is10 && !isGrad) add({ key: 'pct', kind: op, value: v, unit: '%', label: `Aggregate percentage ${opSymbol(op)} ${v}%` });
      }
    }

    // ---- backlogs / arrears / KTs ----
    if (/\b(?:backlogs?|arrears?|kts?)\b/.test(cl)) {
      let allowed = null;
      if (/\b(?:no|zero|nil|none)\b[^.;]{0,30}?\b(?:active\s+|standing\s+|live\s+|pending\s+)?(?:backlogs?|arrears?|kts?)\b/.test(cl)
        || /\b(?:backlogs?|arrears?|kts?)\s*(?:count|number)?\s*[:=–-]\s*(?:0|zero|nil|none)\b/.test(cl)
        || /\b(?:backlog|arrear|kt)[- ]?free\b/.test(cl)
        || /\bno\s+(?:active\s+|standing\s+|live\s+)?(?:backlogs?|arrears?|kts?)/.test(cl)
        || /\b(?:backlogs?|arrears?|kts?)[^.;]{0,20}?\b(?:must be|should be|is|are)\s*(?:0|zero|nil|none)\b/.test(cl)) {
        allowed = 0;
      } else {
        const mMax = cl.match(/\b(?:at most|maximum(?: of)?|max\.?|not more than|no more than|up to|≤|<=)\s*([a-z0-9]+)\s*(?:active\s+|standing\s+|live\s+)?(?:backlogs?|arrears?|kts?)\b/);
        if (mMax) allowed = wordNum(mMax[1]);
        if (allowed === null) {
          const m2 = cl.match(/\b([0-9]+|one|two|three|four|five)\s+(?:active\s+|standing\s+|live\s+|pending\s+)?(?:backlogs?|arrears?|kts?)\b/);
          if (m2 && /\b(?:allowed|permitted|permissible|acceptable|okay|ok|maximum|max|up to)\b/.test(cl)) allowed = wordNum(m2[1]);
        }
        if (allowed === null && /\b(?:not eligible|ineligible|disqualif\w*|cannot apply|not allowed)\b/.test(cl) && /\b(?:active|any|standing|live)\b/.test(cl)) allowed = 0;
      }
      if (allowed !== null) add({ key: 'backlogs', kind: 'max', value: allowed, label: allowed === 0 ? '0 active backlogs' : `≤ ${allowed} active backlog(s)` });
    }

    // ---- discipline ----
    if (/\b(?:disciplin\w*|misconduct|code of conduct)\b/.test(cl)) {
      if (/\b(?:no|zero|nil|clean|clear|free of)\b[^.;]{0,30}\b(?:disciplin\w*|misconduct)\b|\b(?:disciplin\w*|misconduct)[^.;]{0,20}\b(?:clean|clear|nil|none)\b|\bno record of (?:any )?(?:disciplin\w*|misconduct)\b|\bgood (?:disciplinary|conduct) record\b|\bno (?:prior |pending |history of )?(?:disciplin\w*|misconduct)/.test(cl)
        || /\b(?:disciplinary action|misconduct|disciplinary proceedings?)\b[^.;]{0,40}\b(?:will|shall|leads? to|means?|results? in|is a)\b[^.;]{0,25}\b(?:disqualif\w*|not eligible|ineligible)\b/.test(cl)) {
        add({ key: 'discipline', kind: 'bool', must: true, label: 'Clean disciplinary record' });
      }
    }

    // ---- dues ----
    if (/\b(?:dues|outstanding (?:fees?|amount|payment)|fees? (?:paid|pending|outstanding|cleared))\b/.test(cl)) {
      if (/\bno\s+(?:pending\s+|outstanding\s+)?(?:dues?|fees?)\b|\bno\s+(?:outstanding|pending)\s+(?:dues?|fees?|amount|payment)\b|\ball (?:fees?|dues?)\s+(?:paid|cleared)\b|\bdues?\s+(?:cleared|paid)\b|\bfees?\s+(?:cleared|paid)\b|\bno arrears?\b|\b(?:outstanding|pending) (?:dues?|fees?)[^.;]{0,30}(?:disqualif\w*|not eligible|ineligible)\b/.test(cl)) {
        add({ key: 'dues', kind: 'bool', must: true, label: 'No outstanding dues' });
      }
    }

    // ---- placement status ----
    if (/\b(?:unplaced|already placed|prior (?:placement )?offer|placement offer|pre-?placed|not (?:yet )?placed)\b/.test(cl)) {
      if (/\bunplaced\b|\bnot (?:yet )?placed\b|\bno (?:prior |existing |active )?(?:placement )?offer\b|\bhas not accepted\b|\bmust not be placed\b/.test(cl)) {
        add({ key: 'placed', kind: 'bool', must: false, label: 'Not already placed' });
      }
    }

    // ---- branch ----
    if (!/\b(?:any branch|all branches|any discipline|open to all|irrespective of (?:branch|discipline|stream))\b/.test(cl)) {
      const branches = detectBranches(c);
      const branchWords = /\b(?:branch(?:es)?|discipline|stream|department|programme|program|course|students? of|open to|eligible|only)\b/.test(cl);
      if (branches.length && branchWords) add({ key: 'branch', kind: 'set', allowed: branches, label: `Branch: ${branches.join(' / ')}` });
    }

    // ---- graduation year / final year ----
    {
      const years = [];
      const yrRe = /(?:batch of|graduating(?: class)?(?: of)?|graduation(?: year| batch)?|pass(?:ing)?[ -]?out(?: in| year)?|class of|year of passing|batch)\D{0,15}(20\d\d)/gi;
      let m;
      while ((m = yrRe.exec(c))) years.push(parseInt(m[1], 10));
      const yrRe2 = /\b(20\d\d)\s*(?:batch|pass[ -]?outs?|graduating|graduation)\b/gi;
      while ((m = yrRe2.exec(c))) years.push(parseInt(m[1], 10));
      if (years.length && /\b(?:batch|graduat\w*|pass(?:ing)?[ -]?out|final[- ]year|class of|year of passing)\b/.test(cl)) {
        add({ key: 'grad_year', kind: 'set', allowed: uniq(years), label: `Graduating batch: ${uniq(years).join(' / ')}` });
      } else if (/\bfinal[- ]year\b/.test(cl) && /\b(?:students?|only|must|eligible|open to|batch)\b/.test(cl)) {
        add({ key: 'final_year', kind: 'bool', must: true, label: 'Final-year student' });
      }
    }

    // ---- age ----
    if (/\bage\b/.test(cl)) {
      const m = cl.match(/\b(?:at most|maximum|max\.?|not more than|no more than|below|under)\s*(\d{2})\b/) || cl.match(/\bage\s*(?:of|is|:|=)?\s*(\d{2})\b/);
      if (m && !/\b(?:at least|minimum|min\.?|not less than|above|over)\b/.test(cl)) add({ key: 'age', kind: 'max', value: parseFloat(m[1]), label: `Age ≤ ${m[1]}` });
      else {
        const m2 = cl.match(/\b(?:at least|minimum|min\.?|not less than)\s*(?:age\s*(?:of|:)?\s*)?(\d{2})\b/);
        if (m2) add({ key: 'age', kind: 'min', value: parseFloat(m2[1]), label: `Age ≥ ${m2[1]}` });
      }
    }

    // ---- experience ----
    if (/\b(?:experience|freshers?)\b/.test(cl)) {
      if (/\b(?:no|zero|nil)\s+(?:prior\s+|work\s+|full[- ]time\s+|previous\s+)?(?:work\s+|full[- ]time\s+)?experience\b|\bfreshers? only\b|\bonly freshers?\b|\bno prior experience\b/.test(cl)) {
        add({ key: 'experience', kind: 'max', value: 0, unit: 'yr', label: 'No prior experience required' });
      } else {
        const m = cl.match(/(?:at least|minimum|min\.?|over|more than)\s*(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\s*(?:of\s+)?(?:work\s+|full[- ]time\s+|relevant\s+)?experience/);
        if (m) add({ key: 'experience', kind: 'min', value: parseFloat(m[1]), unit: 'yr', label: `Experience ≥ ${m[1]} yr` });
      }
    }

    // ---- aptitude / placement test ----
    if (/\b(?:aptitude|placement|written|online|screening)\s+test\b/.test(cl)) {
      if (/\b(?:must|should|need to|required to)\s+(?:have\s+)?(?:cleared|passed|qualif(?:ied|y)|clear|pass)\b|\b(?:aptitude|placement|written|online|screening)\s+test\s+(?:is\s+)?(?:mandatory|required|compulsory)\b|\b(?:cleared|passed)\s+(?:the\s+)?(?:aptitude|placement|written|online|screening)\s+test\b/.test(cl)) {
        add({ key: 'test', kind: 'bool', must: true, label: 'Aptitude / placement test cleared' });
      }
    }

    // ---- citizenship ----
    if (/\b(?:indian citizen|citizen of india|indian national)\b/.test(cl)) add({ key: 'citizen', kind: 'bool', must: true, label: 'Indian citizen' });
  }
  return reqs;
}

// ---------------------------------------------------------------------------
// fact extraction from official records
// ---------------------------------------------------------------------------

function sentenceAround(text, index) {
  const start = Math.max(text.lastIndexOf('.', index - 1), text.lastIndexOf(';', index - 1), text.lastIndexOf('\n', index - 1));
  const ends = [text.indexOf('.', index), text.indexOf(';', index), text.indexOf('\n', index)].filter((i) => i >= 0);
  const end = ends.length ? Math.min(...ends) : text.length;
  return text.slice(start + 1, end + 1);
}

function collectMatches(text, re) {
  const out = [];
  const rx = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  let m;
  while ((m = rx.exec(text)) !== null) {
    const val = parseFloat(m[1]);
    if (!Number.isNaN(val)) out.push({ value: val, index: m.index, raw: m[0] });
    if (rx.lastIndex <= m.index) rx.lastIndex++;
  }
  return out;
}

function pickBestMatch(matches, text) {
  if (!matches.length) return null;
  const scored = matches.map((m, i) => {
    const pre = text.slice(Math.max(0, m.index - 45), m.index).toLowerCase();
    const post = text.slice(m.index + m.raw.length, m.index + m.raw.length + 25).toLowerCase();
    let score = i * 0.01;
    if (/(?:correct(?:ed)?(?:\s+value)?|actual|revised|updated|true\s+value|should be|stands? at|now)\b/.test(pre) && !/(?:incorrect|not)\s*$/.test(pre)) score += 10;
    if (/(?:was|were|previously|earlier|original(?:ly)?|incorrect(?:ly)?|wrong(?:ly)?|misprint(?:ed)?|typo|mistakenly|erroneously|instead of|not|rather than|recorded as|misprinted as)\s*$/.test(pre)) score -= 10;
    if (/^\s*(?:was|is|were|previously|earlier|originally|incorrectly|mistakenly|has been|had been)/.test(post) && !/^\s*(?:was|were)?\s*(?:correct|actual|now)/.test(post)) score -= 3;
    return { ...m, score };
  });
  scored.sort((a, b) => b.score - a.score || b.index - a.index);
  return scored[0];
}

function extractFactsFromRecord(text) {
  const t = norm(text);
  const tl = t.toLowerCase();
  const obs = [];
  const push = (key, value, raw) => { if (value !== null && value !== undefined && !Number.isNaN(value)) obs.push({ key, value, raw: raw || '' }); };

  // CGPA / GPA / CPI / SGPA
  {
    const ms = [
      ...collectMatches(t, /(?:cgpa|gpa|cpi|sgpa)\s*(?:is|was|of|:|=|–|-|stands at|at|corrected to)?\s*(\d+(?:\.\d+)?)/gi),
      ...collectMatches(t, /(\d+(?:\.\d+)?)\s*(?:\/\s*10\s*)?(?:cgpa|gpa|cpi|sgpa)\b/gi),
    ];
    const uniqByVal = [];
    for (const m of ms) if (!uniqByVal.some((u) => u.value === m.value)) uniqByVal.push(m);
    const best = pickBestMatch(uniqByVal, t);
    if (best && best.value > 0 && best.value <= 10.5) push('cgpa', best.value, best.raw);
  }

  // attendance % — the number must belong to the attendance phrase
  if (/\battendance\b/.test(tl)) {
    let m = t.match(/\battendance\b\s*(?:record(?:\s+is)?|register(?:\s+is)?|percentage|percent|is|of|:|=|–|-|stands at|at)?\s*(?:for [A-Z][a-z]+\s*)?(?:is|:|=)?\s*(\d+(?:\.\d+)?)\s*%/i);
    if (!m) m = t.match(/\battendance\b\s*(?:is|of|:|=|–|-|stands at|at)\s*(\d+(?:\.\d+)?)%?/i);
    if (!m) m = t.match(/(\d+(?:\.\d+)?)\s*%\s*(?:overall\s+)?attendance\b/i);
    if (m) {
      push('attendance', parseFloat(m[1]), m[0]);
    } else {
      for (const sent of t.split(/(?<=[.;])\s+|\n+/)) {
        if (!/attendance/i.test(sent)) continue;
        const mm = sent.match(/(\d+(?:\.\d+)?)\s*%/);
        if (mm) { push('attendance', parseFloat(mm[1]), mm[0]); break; }
      }
    }
  }

  // other percentages with qualifiers
  {
    const pctVals = [];
    const re = /(\d+(?:\.\d+)?)\s*%|(?:percentage|percent|aggregate|marks?|score)[^0-9]{0,20}(\d+(?:\.\d+)?)/gi;
    let m;
    while ((m = re.exec(t)) !== null) {
      const v = parseFloat(m[1] !== undefined ? m[1] : m[2]);
      if (Number.isNaN(v)) continue;
      const sent = sentenceAround(t, m.index).toLowerCase();
      if (/attendance/.test(sent)) continue;
      const clause = (t.slice(Math.max(0, t.lastIndexOf(',', m.index - 1) + 1), (() => { const n = t.indexOf(',', m.index); return n === -1 ? t.length : n; })()) || sent).toLowerCase();
      const qsrc = /\b(?:12th|10th|class xii|class 12|class x\b|class 10|higher secondary|hsc|intermediate|senior secondary|matric|ssc|secondary school|graduation|graduating|degree|b\.?tech|b\.?e\.?\b|engineering|under-?graduate)\b/.test(clause) ? clause : sent;
      let key = 'pct';
      if (/\b(?:12th|class xii|class 12|higher secondary|hsc|intermediate|senior secondary)\b/.test(qsrc)) key = 'pct_12';
      else if (/\b(?:10th|class x\b|class 10|matric|ssc|secondary school)\b/.test(qsrc)) key = 'pct_10';
      else if (/\b(?:graduation|graduating|degree|b\.?tech|b\.?e\.?\b|engineering|under-?graduate)\b/.test(qsrc)) key = 'pct_grad';
      pctVals.push({ key, value: v, index: m.index, raw: m[0] });
    }
    for (const key of uniq(pctVals.map((v) => v.key))) {
      const best = pickBestMatch(pctVals.filter((v) => v.key === key), t);
      if (best) push(key, best.value, best.raw);
    }
  }

  // backlogs / arrears / KTs
  if (/\b(?:backlogs?|arrears?|kts?)\b/.test(tl)) {
    let val = null;
    let raw = '';
    let m;
    if ((m = t.match(/(?:\bno\b|\bzero\b|\bnil\b|\bnone\b|\b0\b)[^.;]{0,30}?\b(?:active\s+|standing\s+|live\s+|pending\s+)?(?:backlogs?|arrears?|kts?)\b/i))) { val = 0; raw = m[0]; }
    else if ((m = t.match(/\b(?:backlogs?|arrears?|kts?)\s*(?:count|number)?\s*[:=–-]\s*(0|zero|nil|none|one|two|three|four|five|[1-9]\d?)\b/i))) { val = wordNum(m[1]); raw = m[0]; }
    else if ((m = t.match(/\b(?:backlog|arrear|kt)[- ]?free\b/i))) { val = 0; raw = m[0]; }
    else if ((m = t.match(/\bno\s+(?:active\s+|standing\s+|live\s+)?(?:backlogs?|arrears?|kts?)/i))) { val = 0; raw = m[0]; }
    else if ((m = t.match(/\b(\d+|one|two|three|four|five)\s+(?:active\s+|standing\s+|live\s+|pending\s+)?(?:backlogs?|arrears?|kts?)\b/i))) { val = wordNum(m[1]); raw = m[0]; }
    if (val === null && /\b(?:cleared|closed|resolved)\b/i.test(t) && /\bbacklog|arrear|kt/i.test(t) && !/\bactive\b/i.test(t)) { val = 0; raw = 'cleared backlogs'; }
    if (val === null) {
      // e.g. "backlog count ... is 0" / "the corrected number of active backlogs is 0"
      const m = t.match(/\b(?:backlogs?|arrears?|kts?)\b[^.;]{0,45}?\b(?:is|are|now|stands? at|[:=])\s*(zero|nil|none|one|two|three|four|five|\d+)\b/i);
      if (m) { val = wordNum(m[1]); raw = m[0]; }
    }
    if (val !== null) push('backlogs', val, raw);
  }

  // discipline
  if (/\b(?:disciplin\w*|misconduct|code of conduct)\b/.test(tl)) {
    let val = null;
    if (/\b(?:no|zero|nil|clean|clear|free of)\b[^.;]{0,30}\b(?:disciplin\w*|misconduct)\b|\b(?:disciplin\w*|misconduct)[^.;]{0,20}\b(?:clean|clear|nil|none)\b|\bno record of (?:any )?(?:disciplin\w*|misconduct)\b|\bgood (?:disciplinary|conduct) record\b|\bno (?:prior |pending |history of )?(?:disciplin\w*|misconduct)/i.test(t)) val = true;
    else if (/\b(?:found guilty|disciplinary action (?:taken|initiated|recommended)|warning issued|suspended|rusticated|expelled|pending disciplinary|disciplinary (?:case|proceedings?) (?:is |are )?pending|misconduct (?:confirmed|found|established|proved)|penalty imposed)\b/i.test(t)) val = false;
    if (val !== null) push('discipline', val, 'discipline record');
  }

  // dues
  if (/\b(?:dues|outstanding|fees?)\b/.test(tl)) {
    let val = null;
    if (/\bno\s+(?:pending\s+|outstanding\s+)?(?:dues?|fees?)\b|\bno\s+(?:outstanding|pending)\s+(?:dues?|fees?|amount|payment)\b|\ball (?:fees?|dues?)\s+(?:paid|cleared)\b|\bdues?\s+(?:cleared|paid)\b|\bfees?\s+(?:cleared|paid)\b|\bfees? (?:paid|cleared) (?:in full|fully)\b|\bno arrears?\b|\bpaid in full\b/i.test(t)) val = true;
    else if (/\b(?:outstanding|pending|unpaid|defaulted) (?:dues?|fees?|amount)\b|\bdues?\s+(?:outstanding|pending)\b/i.test(t)) val = false;
    if (val !== null) push('dues', val, 'fee record');
  }

  // placement status
  if (/\b(?:placed|placement offer|offer letter|unplaced)\b/.test(tl)) {
    let val = null;
    if (/\bnot (?:yet )?placed\b|\bunplaced\b|\bno (?:prior |existing |active |current )?(?:placement |job )?offer\b|\bhas not accepted (?:an? |any )?offer\b|\bno offer\b/i.test(t)) val = false;
    else if (/\b(?:already )?placed (?:at|with|in)\b|\baccepted (?:an? )?offer\b|\boffer (?:letter )?accepted\b|\bholds? (?:an? )?(?:placement |job )?offer\b/i.test(t)) val = true;
    if (val !== null) push('placed', val, 'placement record');
  }

  // branch
  {
    const branches = detectBranches(t);
    if (branches.length) {
      const mb = t.match(/\b(?:branch|discipline|department|stream)\s*[:\-–]?\s*([A-Za-z&/. -]{2,60})/i);
      let chosen = branches[0];
      if (mb) { const b = detectBranches(mb[1]); if (b.length) chosen = b[0]; }
      push('branch', chosen, 'branch: ' + chosen);
    }
  }

  // graduation year / final year
  {
    const m = t.match(/(?:graduating|graduation|passing out|passed out|batch of|class of|year of passing|batch)\D{0,15}(20\d\d)/i) || t.match(/\b(20\d\d)\s*(?:batch|pass[ -]?outs?|graduating|graduation)\b/i);
    if (m) push('grad_year', parseInt(m[1], 10), m[0]);
    if (/\bfinal[- ]year\b/i.test(t)) push('final_year', true, 'final-year');
  }

  // age
  {
    const m = t.match(/\bage\s*(?:is|:|=|of)?\s*(\d{2})\b/i) || t.match(/\b(\d{2})\s*years? old\b/i);
    if (m) push('age', parseFloat(m[1]), m[0]);
  }

  // experience
  if (/\b(?:experience|fresher)\b/i.test(t)) {
    if (/\b(?:no|zero|nil)\s+(?:prior\s+|work\s+|full[- ]time\s+|previous\s+)?(?:work\s+|full[- ]time\s+)?experience\b|\bfresher\b|\bno prior experience\b/i.test(t)) push('experience', 0, 'fresher');
    else {
      const m = t.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\s*(?:of\s+)?(?:work\s+|full[- ]time\s+|relevant\s+)?experience/i);
      if (m) push('experience', parseFloat(m[1]), m[0]);
    }
  }

  // aptitude test
  if (/\b(?:aptitude|placement|written|online|screening)\s+test\b/i.test(t)) {
    if (/\b(?:cleared|passed|qualified)\b[^.]{0,25}\btest\b|\btest\b[^.]{0,25}\b(?:cleared|passed|qualified)\b/i.test(t)) push('test', true, 'test cleared');
    else if (/\b(?:not cleared|failed|did not clear|could not clear)\b/i.test(t)) push('test', false, 'test failed');
  }

  // citizenship
  if (/\b(?:indian citizen|citizen of india|indian national)\b/i.test(t)) push('citizen', true, 'indian citizen');

  return obs;
}

function extractGapKeys(text) {
  if (!GAP_RE.test(text)) return [];
  const tl = lc(text);
  const keys = [];
  if (/\b(?:cgpa|gpa|cpi|sgpa|grade|marks|percentage|percent|result)\b/.test(tl)) keys.push('cgpa', 'pct', 'pct_12', 'pct_10', 'pct_grad');
  if (/\b(?:backlog|arrear|kt)/.test(tl)) keys.push('backlogs');
  if (/\battendance\b/.test(tl)) keys.push('attendance');
  if (/\b(?:disciplin|conduct)\b/.test(tl)) keys.push('discipline');
  if (/\b(?:dues?|fees?)\b/.test(tl)) keys.push('dues');
  if (/\b(?:placement|offer)\b/.test(tl)) keys.push('placed');
  if (/\b(?:branch|department|stream)\b/.test(tl)) keys.push('branch');
  if (/\b(?:graduat|batch|passing)\b/.test(tl)) keys.push('grad_year', 'final_year');
  if (/\btest\b/.test(tl)) keys.push('test');
  if (!keys.length) keys.push('*');
  return uniq(keys);
}

// ---------------------------------------------------------------------------
// evidence relevance
// ---------------------------------------------------------------------------

const KEY_DOC_PREFERENCE = {
  cgpa: [['transcript', 10], ['grade card', 9], ['marksheet', 9], ['mark sheet', 9], ['registrar', 7], ['academic record', 6], ['exam cell', 5], ['examination', 5], ['official record', 5]],
  attendance: [['attendance register', 11], ['attendance record', 10], ['attendance', 8], ['transcript', 3]],
  backlogs: [['exam cell', 11], ['examination', 9], ['academic record', 8], ['transcript', 6], ['placement cell', 4]],
  discipline: [['discipline committee', 11], ['disciplinary record', 10], ['conduct', 8], ['transcript', 2]],
  dues: [['fee receipt', 11], ['fee record', 10], ['accounts', 10], ['fee office', 9], ['transcript', 2]],
  placed: [['placement cell', 11], ['placement office', 10], ['placement record', 10]],
  branch: [['transcript', 9], ['registrar', 8], ['academic record', 7]],
  grad_year: [['transcript', 9], ['registrar', 8], ['academic record', 7]],
  final_year: [['transcript', 9], ['registrar', 8]],
  pct_12: [['marksheet', 10], ['mark sheet', 10], ['grade card', 9], ['board', 8], ['transcript', 6]],
  pct_10: [['marksheet', 10], ['mark sheet', 10], ['grade card', 9], ['board', 8], ['transcript', 6]],
  pct_grad: [['transcript', 10], ['grade card', 9], ['marksheet', 9], ['registrar', 6]],
  pct: [['transcript', 9], ['grade card', 9], ['marksheet', 9], ['registrar', 6]],
  age: [['registrar', 8], ['transcript', 7]],
  experience: [['placement cell', 8], ['transcript', 6], ['experience letter', 9]],
  test: [['exam cell', 8], ['placement cell', 8]],
  citizen: [['registrar', 8], ['transcript', 6]],
};

function docRelevanceScore(doc, key) {
  if (!doc) return 0;
  const tl = lc(doc.text);
  let score = 0;
  for (const [kw, pts] of (KEY_DOC_PREFERENCE[key] || [])) if (tl.includes(kw)) score = Math.max(score, pts);
  if (/\bofficial\b/i.test(tl) && !doc.correction) score += 2;
  if (doc.correction) score += 30;
  return score;
}

function evalObservation(req, value) {
  if (req.kind === 'min') return value >= req.value;
  if (req.kind === 'gt') return value > req.value;
  if (req.kind === 'max') return value <= req.value;
  if (req.kind === 'lt') return value < req.value;
  if (req.kind === 'set') return (req.allowed || []).includes(value);
  if (req.kind === 'bool') return Boolean(value) === Boolean(req.must);
  return false;
}

// ---------------------------------------------------------------------------
// core analysis
// ---------------------------------------------------------------------------

function analyzeCase(payload) {
  payload = payload && typeof payload === 'object' ? payload : {};
  const rawCaseId = payload.case_id !== undefined ? payload.case_id : (payload.caseId !== undefined ? payload.caseId : payload.id);
  const caseId = rawCaseId === undefined || rawCaseId === null ? '' : String(rawCaseId);
  const question = norm(payload.question || payload.query || '');
  const rawDocs = Array.isArray(payload.documents) ? payload.documents : (Array.isArray(payload.docs) ? payload.docs : (Array.isArray(payload.records) ? payload.records : []));

  const docs = rawDocs.map((d, i) => {
    const id = d && d.id !== undefined ? String(d.id) : (d && d.document_id !== undefined ? String(d.document_id) : String(i + 1));
    const text = norm(d && (d.text !== undefined ? d.text : (d.content !== undefined ? d.content : d.record)));
    return classifyDoc({ id, text, idx: i });
  });
  const docLookup = {};
  docs.forEach((d) => { docLookup[d.id] = d; });
  const docIds = new Set(docs.map((d) => d.id));

  const audit = { ignored: [], notes: [] };

  // ---- student & drive ----
  const student = extractStudentName(question, docs);
  const allPolicyDocs = docs.filter((d) => d.isPolicy);
  let relevantPolicies = allPolicyDocs.filter((d) => policyMatchesQuestion(d, question));
  if (!relevantPolicies.length) relevantPolicies = allPolicyDocs.slice();
  if (!relevantPolicies.length) {
    relevantPolicies = docs.filter((d) => !d.unofficial && !(student && mentionsStudent(d, student)) && /\b(?:cgpa|gpa|backlog|attendance|percentage)\b/i.test(d.text) && /(?:at least|minimum|zero|no active|requires?)/i.test(d.text));
  }

  // ---- governing policy ----
  function policyScore(d) {
    let s = d.final ? 100 : d.draft ? 5 : 60;
    if (/\b(?:revised|updated|amended|supersedes|superseded|replaces|new policy|latest)\b/i.test(d.text)) s += 40;
    if (d.correction) s += 45;
    if (/\b(?:superseded|withdrawn|no longer (?:applicable|in force|valid)|cancelled|canceled|revoked|obsolete|outdated|expired)\b/i.test(d.text)) s -= 80;
    const yrs = (d.text.match(/\b20\d\d\b/g) || []).map(Number);
    // A year only breaks ties: editions older than the 2026 cycle rank lower,
    // an unlabelled final policy ranks above an explicitly old final edition.
    if (yrs.length) s += Math.max(...yrs) - 2026;
    return s;
  }
  relevantPolicies.sort((a, b) => policyScore(b) - policyScore(a) || a.idx - b.idx);
  const policy = relevantPolicies[0] || null;

  for (const d of allPolicyDocs) {
    if (d === policy) continue;
    if (relevantPolicies.includes(d)) audit.ignored.push({ id: d.id, reason: d.draft ? 'draft policy — replaced by the final policy' : 'older/alternative policy — superseded by the governing policy' });
    else audit.ignored.push({ id: d.id, reason: 'policy for a different drive' });
  }

  // ---- requirements (with amendment merge) ----
  let requirements = policy ? parsePolicyRequirements(policy.text) : [];
  if (policy) {
    const amend = /\b(?:correction|corrected|corrigendum|errata|amend(?:ed|ment)?|rectif(?:ied|ication)|supersedes|superseded|replaces)\b/i.test(policy.text);
    if (amend) {
      const others = relevantPolicies.filter((d) => d !== policy && !d.draft);
      const referenced = others.find((d) => d.id.length >= 2 && new RegExp('(?<![A-Za-z0-9])' + escapeRe(d.id) + '(?![A-Za-z0-9])').test(policy.text));
      const base = referenced || others[0];
      if (base) {
        const breqs = parsePolicyRequirements(base.text);
        if (breqs.length) {
          const merged = breqs.map((r) => ({ ...r }));
          for (const cr of requirements) {
            const ex = merged.find((r) => r.key === cr.key);
            if (ex) Object.assign(ex, cr, { correctedBy: policy.id });
            else merged.push({ ...cr, correctedBy: policy.id });
          }
          requirements = merged;
          audit.notes.push(`Policy correction ${policy.id} overrides ${base.id}; base requirements carried forward.`);
        }
      }
    }
  }

  // ---- student records ----
  const recordDocs = docs.filter((d) => !d.isPolicy);
  for (const d of recordDocs) {
    if (d.unofficial) audit.ignored.push({ id: d.id, reason: 'unofficial / unverified message — not evidence' });
  }
  const activeRecords = recordDocs.filter((d) => !d.unofficial);
  const studentRecords = [];
  const namedStudentRecords = activeRecords.filter((d) => !student || mentionsStudent(d, student));
  studentRecords.push(...namedStudentRecords);
  for (const d of activeRecords) {
    if (studentRecords.includes(d)) continue;
    // a correction that references a document about the student belongs to the same record set
    if (d.correction) {
      const refsStudentDoc = [...docIds].some((id) => id !== d.id && id.length >= 2
        && studentRecords.some((s) => s.id === id)
        && new RegExp('(?<![A-Za-z0-9])' + escapeRe(id) + '(?![A-Za-z0-9])').test(d.text));
      if (refsStudentDoc) { studentRecords.push(d); continue; }
    }
    audit.ignored.push({ id: d.id, reason: 'record is about another student' });
  }

  const obsFor = (d) => extractFactsFromRecord(d.text).map((o) => ({ ...o, docId: d.id, docIdx: d.idx, correction: Boolean(d.correction) }));
  const correctionDocs = studentRecords.filter((d) => d.correction);
  const baseDocs = studentRecords.filter((d) => !d.correction);

  let observations = [];
  for (const d of baseDocs) observations.push(...obsFor(d));

  const correctionObs = [];
  const gapDocs = []; // {id, keys:Set} — pending / withdrawn notices that document a gap
  for (const cd of correctionDocs) {
    const refIds = [];
    for (const id of docIds) {
      if (id === cd.id || id.length < 2) continue;
      if (new RegExp('(?<![A-Za-z0-9])' + escapeRe(id) + '(?![A-Za-z0-9])').test(cd.text)) refIds.push(id);
    }
    const cobs = obsFor(cd);
    const keys = new Set(cobs.map((o) => o.key));
    if (keys.size) {
      // the correction is now the authoritative value for the facts it states
      observations = observations.filter((o) => !keys.has(o.key));
      correctionObs.push(...cobs);
      audit.notes.push(`Official correction ${cd.id} supersedes the earlier value for: ${Array.from(keys).join(', ')}${refIds.length ? ' (' + refIds.join(', ') + ')' : ''}.`);
    } else if (refIds.length) {
      // correction withdraws the referenced record(s) without stating a new value:
      // the removed facts become a gap that this notice documents.
      const removedKeys = uniq(observations.filter((o) => refIds.includes(o.docId)).map((o) => o.key));
      observations = observations.filter((o) => !refIds.includes(o.docId));
      if (removedKeys.length) gapDocs.push({ id: cd.id, keys: new Set(removedKeys) });
      audit.notes.push(`Official correction ${cd.id} withdraws ${refIds.join(', ')}.`);
    } else {
      audit.notes.push(`Correction ${cd.id} did not state a new value; ignored.`);
    }
  }
  // If several corrections state the same fact, the later one in the packet wins.
  for (const key of uniq(correctionObs.map((o) => o.key))) {
    const list = correctionObs.filter((o) => o.key === key);
    const keep = list[list.length - 1];
    for (let i = correctionObs.length - 1; i >= 0; i--) {
      if (correctionObs[i].key === key && correctionObs[i] !== keep) correctionObs.splice(i, 1);
    }
  }
  observations.push(...correctionObs);

  // ---- pending / missing notices ----
  for (const d of activeRecords) {
    if (d.correction) continue;
    const keys = extractGapKeys(d.text);
    if (!keys.length) continue;
    if (!student || mentionsStudent(d, student)) gapDocs.push({ id: d.id, keys: new Set(keys) });
    else if (keys.includes('*')) gapDocs.push({ id: d.id, keys: new Set(keys) });
  }

  // ---- evaluate requirements ----
  const checks = [];
  const policyDocId = policy ? policy.id : null;

  for (const req of requirements) {
    const obs = observations.filter((o) => o.key === req.key);
    const check = { key: req.key, label: req.label, status: 'missing', evidence: [], detail: '' };
    if (!obs.length) {
      const gap = gapDocs.find((g) => g.keys.has(req.key) || g.keys.has('*'));
      if (gap) { check.status = 'missing'; check.evidence = [gap.id]; check.detail = `No official value on record, and ${gap.id} shows this is still pending.`; }
      else check.detail = 'No official record in the packet covers this requirement.';
      checks.push(check);
      continue;
    }
    const evaluated = obs.map((o) => ({ ...o, pass: evalObservation(req, o.value) }));
    const passes = evaluated.filter((o) => o.pass);
    const fails = evaluated.filter((o) => !o.pass);
    const distinctValues = uniq(evaluated.map((o) => JSON.stringify(o.value)));

    if (passes.length && fails.length) {
      const a = passes.sort((x, y) => docRelevanceScore(docLookup[x.docId], req.key) - docRelevanceScore(docLookup[y.docId], req.key) || x.docIdx - y.docIdx)[0];
      const b = fails.sort((x, y) => docRelevanceScore(docLookup[x.docId], req.key) - docRelevanceScore(docLookup[y.docId], req.key) || x.docIdx - y.docIdx)[0];
      check.status = 'conflict';
      check.evidence = uniq([a.docId, b.docId]);
      check.detail = `Two official records disagree: ${a.docId} shows ${a.value}, ${b.docId} shows ${b.value}.`;
    } else if (fails.length && !passes.length) {
      const chosen = fails.sort((a, b) => docRelevanceScore(docLookup[b.docId], req.key) - docRelevanceScore(docLookup[a.docId], req.key) || a.docIdx - b.docIdx)[0];
      check.status = 'violated';
      check.evidence = [chosen.docId];
      check.detail = `${chosen.docId} shows ${chosen.value} — fails "${req.label}".`;
    } else {
      const chosen = passes.sort((a, b) => docRelevanceScore(docLookup[b.docId], req.key) - docRelevanceScore(docLookup[a.docId], req.key) || a.docIdx - b.docIdx)[0];
      check.status = 'satisfied';
      check.evidence = [chosen.docId];
      check.detail = `${chosen.docId} shows ${chosen.value} — meets "${req.label}".`;
      if (distinctValues.length > 1) check.detail += ' (Other official records state a different value that also meets the requirement.)';
    }
    checks.push(check);
  }

  // ---- decision ----
  let decision = 'insufficient_info';
  let evidence = [];
  const violated = checks.filter((c) => c.status === 'violated');
  const conflicts = checks.filter((c) => c.status === 'conflict');
  const missing = checks.filter((c) => c.status === 'missing');

  if (!policy) {
    decision = 'insufficient_info';
    evidence = docs.length ? [docs[0].id] : [];
  } else if (violated.length) {
    decision = 'ineligible';
    evidence = [policyDocId, violated[0].evidence[0]];
  } else if (conflicts.length) {
    decision = 'insufficient_info';
    evidence = [policyDocId, ...conflicts[0].evidence];
  } else if (missing.length) {
    decision = 'insufficient_info';
    evidence = uniq([policyDocId, ...missing.flatMap((c) => c.evidence)]);
  } else if (checks.length) {
    decision = 'eligible';
    evidence = uniq([policyDocId, ...checks.flatMap((c) => c.evidence)]);
  } else {
    decision = 'insufficient_info';
    evidence = [policyDocId];
    audit.notes.push('No machine-readable requirement could be extracted from the policy.');
  }

  evidence = uniq(evidence.filter((id) => docIds.has(id)));
  if (!evidence.length && docs.length) evidence = [docs[0].id];
  if (evidence.length > 5) evidence = evidence.slice(0, 5);

  // ---- explanation ----
  const parts = [];
  if (policy) parts.push(`Final policy ${policy.id} requires: ${requirements.map((r) => r.label).join('; ') || 'no extractable requirement'}.`);
  else parts.push('No eligibility policy was found in the packet.');
  const ignoredPol = audit.ignored.filter((x) => allPolicyDocs.some((d) => d.id === x.id));
  if (ignoredPol.length) parts.push(`Not used: ${ignoredPol.map((x) => x.id + ' (' + x.reason + ')').join('; ')}.`);
  const uno = audit.ignored.filter((x) => /unofficial/.test(x.reason));
  if (uno.length) parts.push(`Ignored as unofficial: ${uno.map((x) => x.id).join(', ')}.`);
  for (const c of checks) parts.push(`[${c.status}] ${c.label}: ${c.detail}`);
  parts.push(`Decision: ${decision}. Evidence: ${evidence.join(', ')}.`);

  return {
    case_id: caseId,
    decision,
    evidence,
    explanation: parts.join(' '),
    requirements: checks,
    policy: policy ? { id: policy.id, final: policy.final, draft: policy.draft, requirements: requirements.map((r) => r.label) } : null,
    ignored: audit.ignored,
    notes: audit.notes,
    engine: 'context-war-rules-v1',
  };
}

module.exports = {
  analyzeCase,
  _internal: { parsePolicyRequirements, extractFactsFromRecord, classifyDoc, extractStudentName, detectBranches },
};
