import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import sirv from 'sirv';
import firebase from '../firebase.json' with { type: 'json' };

// Exercise the prerendered pages and Hosting headers without a live email backend.
const { hosting } = firebase;
const notFound = readFileSync(join(hosting.public, '404.html'));
const serve = sirv(hosting.public, {
  onNoMatch(_req, res) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(notFound);
  }
});
createServer((req, res) => {
  for (const rule of hosting.headers) {
    if (rule.source !== '**') continue;
    for (const { key, value } of rule.headers) res.setHeader(key, value);
  }
  serve(req, res);
}).listen(4173, '127.0.0.1', () => console.log('Ready at http://127.0.0.1:4173'));
