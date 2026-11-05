// TEST FIXTURE — a stand-in for the HackMyIP breach API (never used in production). Answers by the local part of the address:
//   *critical*  → 12 breaches, plain-text passwords, level "critical"
//   *breached*  → 3 breaches, level "medium"
//   *down*      → 503 "unavailable" (must NEVER be read as clean)
//   anything else → clean (0 breaches)
// GET /__stats returns the addresses received (to assert what is — and is not — sent).
import http from 'node:http';

const port = Number(process.env.PORT ?? 4599);
const seen = [];

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    res.setHeader('content-type', 'application/json');
    if (url.pathname === '/__stats') return void res.end(JSON.stringify({ emails: seen }));
    if (url.pathname !== '/api/breach') return void res.writeHead(404).end('{}');
    const email = url.searchParams.get('email') ?? '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return void res.writeHead(400).end(JSON.stringify({ success: false, error: 'Missing or invalid parameter: email.' }));
    seen.push(email);
    const local = email.split('@')[0];
    if (local.includes('down')) return void res.writeHead(503).end(JSON.stringify({ success: true, data: { email: 'xxx***', status: 'unavailable', breaches: null, services: [], risk: { score: null, level: 'unknown' }, passwords: null } }));
    if (local.includes('critical')) return void res.end(JSON.stringify({ success: true, data: { email: 'xxx***', status: 'checked', breaches: 12, services: ['Adobe', 'LinkedIn', 'Dropbox', 'Canva', 'Zynga', 'Twitter', 'Yahoo'], risk: { score: 100, level: 'critical' }, passwords: { plain_text: 4, weak_hash: 5, strong_hash: 1, unknown: 2, total: 12 } } }));
    if (local.includes('breached')) return void res.end(JSON.stringify({ success: true, data: { email: 'xxx***', status: 'checked', breaches: 3, services: ['Adobe', 'MyFitnessPal', 'Canva'], risk: { score: 45, level: 'medium' }, passwords: { plain_text: 0, weak_hash: 2, strong_hash: 1, unknown: 0, total: 3 } } }));
    res.end(JSON.stringify({ success: true, data: { email: 'xxx***', status: 'checked', breaches: 0, services: [], risk: { score: 0, level: 'none' }, passwords: { plain_text: 0, weak_hash: 0, strong_hash: 0, unknown: 0, total: 0 } } }));
  })
  .listen(port, '127.0.0.1', () => console.log(`mock breach API on ${port}`));
