'use strict';

/**
 * Local development server that mirrors the deployed behaviour:
 *   GET  /            → public/index.html (and static assets)
 *   POST /api/context-war → netlify/functions/context-war.handler
 * Run: npm start   (http://localhost:8888)
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { handler } = require('../netlify/functions/context-war.js');

const ROOT = path.join(__dirname, '..', 'public');
const PORT = process.env.PORT || 8888;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/context-war') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', async () => {
      const event = {
        httpMethod: req.method,
        headers: req.headers,
        body: Buffer.concat(chunks).toString('utf8'),
        isBase64Encoded: false,
        path: url.pathname,
      };
      const out = await handler(event);
      res.writeHead(out.statusCode, out.headers);
      res.end(out.body);
    });
    return;
  }
  let file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, () => console.log('Context War dev server → http://localhost:' + PORT));
