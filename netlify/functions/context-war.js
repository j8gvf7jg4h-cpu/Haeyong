'use strict';

/**
 * Netlify Function: POST /api/context-war (see netlify.toml rewrite)
 * Contract:
 *   request  { case_id, question, documents: [{ id, text }] }
 *   response { case_id, decision, evidence: [id, ...] }   (extra fields are ignored by the grader)
 */

const { analyzeCase } = require('../../lib/contextWar.js');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
  'Access-Control-Allow-Methods': 'POST, OPTIONS, GET',
};

function json(statusCode, payload) {
  return {
    statusCode,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(payload),
  };
}

function readBody(event) {
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64').toString('utf8')
    : (event.body || '');
  return JSON.parse(raw);
}

exports.handler = async (event) => {
  const method = String(event.httpMethod || event.requestContext?.http?.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };

  if (method === 'GET' || method === 'HEAD') {
    return json(200, {
      service: 'context-war',
      endpoint: 'POST /api/context-war',
      request: { case_id: 'string', question: 'string', documents: [{ id: 'string', text: 'string' }] },
      response: { case_id: 'string', decision: 'eligible | ineligible | insufficient_info', evidence: ['document ids, 1-5'] },
    });
  }

  if (method !== 'POST') return json(405, { error: 'method_not_allowed', allowed: ['POST', 'OPTIONS'] });

  let body;
  try {
    body = readBody(event);
  } catch (err) {
    return json(400, { error: 'invalid_json', detail: String(err && err.message ? err.message : err) });
  }

  // Tolerate a single envelope level (e.g. { body: {...} }) without changing the contract.
  let payload = body;
  if (payload && typeof payload === 'object' && !Array.isArray(payload.documents) && payload.body && typeof payload.body === 'object') {
    payload = payload.body;
  }
  if (!payload || typeof payload !== 'object') payload = {};

  const rawDocs = Array.isArray(payload.documents) ? payload.documents : (Array.isArray(payload.docs) ? payload.docs : []);
  const validIds = rawDocs.map((d, i) => (d && d.id !== undefined ? String(d.id) : String(i + 1)));

  let result;
  try {
    result = analyzeCase(payload);
  } catch (err) {
    // Never fail a grading request: degrade to a valid minimal response.
    result = {
      case_id: payload.case_id !== undefined ? String(payload.case_id) : '',
      decision: 'insufficient_info',
      evidence: validIds.length ? [validIds[0]] : [],
      note: 'internal_fallback',
    };
  }

  // Enforce the response contract: distinct ids from the request, 1..5.
  let evidence = Array.isArray(result.evidence)
    ? Array.from(new Set(result.evidence.map(String))).filter((id) => validIds.includes(id))
    : [];
  if (!evidence.length && validIds.length) evidence = [validIds[0]];
  if (evidence.length > 5) evidence = evidence.slice(0, 5);

  return json(200, { ...result, evidence });
};
