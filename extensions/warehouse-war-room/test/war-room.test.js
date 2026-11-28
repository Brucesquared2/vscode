'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const {normalize, parseSnapshot, freshness, render, MAX_BYTES} = require('../model');
const fixture = require('../fixture.json');
test('fixture normalizes while snapshots cannot assert authorization in the projection', () => {
  const input = structuredClone(fixture);
  input.authorize = true;
  input.queue[0].run = 'never execute';
  const parsed = parseSnapshot(Buffer.from(JSON.stringify(input)));
  assert.equal(parsed.queue[0].state, 'waiting-approval');
  assert.equal(parsed.authorize, undefined);
  assert.equal(parsed.queue[0].run, undefined);
});
test('malformed snapshots, impossible dates, duplicate IDs and oversized input are rejected', () => {
  assert.throws(() => parseSnapshot(Buffer.alloc(MAX_BYTES+1)), /128 KiB/);
  assert.throws(() => parseSnapshot(Uint8Array.from([0xff])));
  assert.throws(() => normalize({...fixture, observedAt:'2026-02-30T12:00:00Z'}), /snapshot time/);
  assert.throws(() => normalize({...fixture,nodes:[fixture.nodes[0],fixture.nodes[0]]}), /Duplicate/);
  assert.throws(() => normalize({...fixture, queue:[{...fixture.queue[0],state:'grant'}]}), /queue state/);
});
test('freshness never presents an old or future observation as current', () => {
  const n = Date.parse(fixture.observedAt);
  assert.equal(freshness(fixture.observedAt, n-1), 'clock mismatch');
  assert.equal(freshness(fixture.observedAt, n+299999), 'recent capture');
  assert.equal(freshness(fixture.observedAt, n+300001), 'stale');
});
test('static view labels provenance and HTML-escapes all source strings', () => {
  const input = structuredClone(fixture);
  input.source = '<script>alert(1)</script>';
  input.events[0].evidence = '<img src=x onerror=fail()>';
  const html=render(normalize(input), false, Date.parse(fixture.observedAt)+400000);
  assert.match(html, /UNVERIFIED · STALE/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script|<img/i);
  assert.match(render(normalize(input), true), /NOT FLEET TELEMETRY/);
});
test('extension activates native commands and view; only explicit trusted terminal launches', async () => {
  const commands=new Map(); let options, callbacks, errors=0, launches=0, reads=0, renderer, selected=[];
  const visiblePanel={webview:{html:''},onDidDispose(){},reveal(){},dispose(){}};
  const disposable=()=>({dispose(){}});
  const stub={
    EventEmitter:class {event=()=>{};fire(){};dispose(){}},
    workspace:{isTrusted:false,fs:{stat:async()=>({type:1,size:1000}),readFile:async()=>{reads++;return Buffer.from(JSON.stringify(fixture));}}},
    FileType:{File:1},ViewColumn:{One:1},TreeItemCollapsibleState:{None:0,Collapsed:1},
    commands:{registerCommand(id,cb){commands.set(id,cb);return disposable();}},
    window:{registerTreeDataProvider(_,provider){callbacks=provider;return disposable();},
      createWebviewPanel(_id,_label,_col,opts){options=opts;renderer=visiblePanel.webview;return visiblePanel;},
      showOpenDialog:async()=>selected,showWarningMessage(){},showErrorMessage(){errors++;},
      createTerminal(){launches++;return {show(){}};}
    }
  };
  const original=Module._load;
  let ext; try {Module._load=function(id,...args){return id==='vscode'?stub:original.call(this,id,...args);};ext=require('../extension');}
  finally {Module._load=original;}
  const context={subscriptions:[]};
  ext.activate(context);
  try {
    assert.equal(callbacks.getChildren().length,4);
    assert.equal(reads,0);
    commands.get('warehouseWarRoom.open')();
    assert.equal(options.enableScripts,false);
    assert.deepEqual(options.localResourceRoots,[]);
    assert.match(renderer.html,/NOT FLEET TELEMETRY/);
    selected=[{scheme:'https'}];
    await commands.get('warehouseWarRoom.load')();
    assert.equal(errors,1);
    assert.equal(reads,0);
    selected=[{scheme:'file'}];
    await commands.get('warehouseWarRoom.load')();
    assert.equal(reads,1);
    assert.match(renderer.html,/LOCAL FILE · UNVERIFIED/);
    commands.get('warehouseWarRoom.terminal')();
    assert.equal(launches,0);
    stub.workspace.isTrusted=true;
    commands.get('warehouseWarRoom.terminal')();
    assert.equal(launches,1);
  } finally {context.subscriptions.forEach(d=>d.dispose());}
});
