'use strict';
const MAX_BYTES = 128 * 1024;
const STATES = new Set(['healthy', 'degraded', 'offline', 'unknown']);
const QUEUES = new Set(['queued', 'running', 'waiting-approval', 'done', 'blocked']);
function requiredString(value, label, limit = 160) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit ||
      /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)) throw new Error('Invalid ' + label);
  return value.trim();
}
function iso(value, label) {
  const text = requiredString(value, label, 32);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(text) || !Number.isFinite(Date.parse(text))) throw new Error('Invalid ' + label);
  if (new Date(text).toISOString().slice(0,19) !== text.slice(0,19)) throw new Error('Invalid ' + label);
  return text;
}
function list(value, label, map) {
  if (!Array.isArray(value) || value.length > 80) throw new Error('Invalid ' + label);
  return value.map(map);
}
function state(value, valid, label) {
  if (!valid.has(value)) throw new Error('Invalid ' + label);
  return value;
}
function unique(rows, label) {
  const ids = new Set();
  for (const row of rows) {
    if (ids.has(row.id)) throw new Error('Duplicate ' + label + ' ID');
    ids.add(row.id);
  }
  return rows;
}
function normalize(data) {
  if (!data || data.schema !== 'warehouse-observation/v1') throw new Error('Expected warehouse-observation/v1');
  const nodes = unique(list(data.nodes, 'nodes', n => ({
    id: requiredString(n.id, 'node ID', 64), label: requiredString(n.label, 'node label'),
    health: state(n.health, STATES, 'node health'),
    services: unique(list(n.services, 'services', s => ({
      id: requiredString(s.id, 'service ID', 64), label: requiredString(s.label, 'service label'),
      health: state(s.health, STATES, 'service health')
    })), 'service')
  })), 'node');
  const queue = unique(list(data.queue, 'queue', q => ({
    id: requiredString(q.id, 'task ID', 64), title: requiredString(q.title, 'task title'),
    state: state(q.state, QUEUES, 'queue state'),
    evidence: requiredString(q.evidence, 'task evidence', 220)
  })), 'task');
  const events = unique(list(data.events, 'events', e => ({
    id: requiredString(e.id, 'event ID', 64),
    time: iso(e.time, 'event time'), kind: requiredString(e.kind, 'event kind', 64),
    text: requiredString(e.text, 'event summary', 280),
    evidence: requiredString(e.evidence, 'event evidence', 220)
  })), 'event');
  return {schema: data.schema, observedAt: iso(data.observedAt, 'snapshot time'),
    source: requiredString(data.source, 'snapshot source', 220), nodes, queue, events};
}
function parseSnapshot(bytes) {
  if (bytes.byteLength > MAX_BYTES) throw new Error('Snapshot exceeds 128 KiB');
  return normalize(JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)));
}
function freshness(observedAt, now = Date.now(), ttl = 5 * 60 * 1000) {
  const age = now - Date.parse(observedAt);
  if (age < 0) return 'clock mismatch';
  return age > ttl ? 'stale' : 'recent capture';
}
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function render(snapshot, fixture, now = Date.now()) {
  const e = escape;
  const status = fixture ? 'DEMO DATA · NOT FLEET TELEMETRY' : 'LOCAL FILE · UNVERIFIED · ' + freshness(snapshot.observedAt, now).toUpperCase();
  const list = (items, format) => items.length ? '<ul>'+items.map(format).join('')+'</ul>' : '<p>None in this snapshot.</p>';
  const nodes = list(snapshot.nodes, n => '<li><strong>'+e(n.label)+'</strong> · reported '+e(n.health)+
    list(n.services, s => '<li>'+e(s.label)+' · reported '+e(s.health)+'</li>')+'</li>');
  const queue = list(snapshot.queue, q => '<li><strong>'+e(q.title)+'</strong> · '+e(q.state)+'<br><small>'+e(q.evidence)+'</small></li>');
  const events = snapshot.events.slice().sort((a,b) => Date.parse(b.time)-Date.parse(a.time)).map(
    v => '<article><header><span>'+e(v.kind)+'</span><time>'+e(v.time)+'</time></header><p>'+e(v.text)+'</p><small>'+e(v.evidence)+'</small></article>').join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Warehouse War Room</title><style>'+
   'body{color:var(--vscode-foreground);background:var(--vscode-editor-background);font:15px var(--vscode-font-family);padding:18px} h1{margin:0} section,article{padding:12px;margin:12px 0;border:1px solid var(--vscode-panel-border);border-radius:6px} header{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap} small,time{color:var(--vscode-descriptionForeground)} .badge{color:var(--vscode-editorWarning-foreground);font-weight:700} ul{padding-left:24px} li{padding:4px} p{overflow-wrap:anywhere}</style></head><body>'+
   '<main><h1>Warehouse War Room</h1><p class="badge">'+e(status)+'</p><p>Observed '+e(snapshot.observedAt)+'<br>Source: '+e(snapshot.source)+'</p>'+
   '<section><h2>Fleet and services</h2>'+nodes+'</section><section><h2>Work and approvals</h2>'+queue+'</section>'+
   '<section><h2>Event blocks</h2>'+(events||'<p>No events in this snapshot.</p>')+'</section></main></body></html>';
}
module.exports = {MAX_BYTES, normalize, parseSnapshot, freshness, render};
