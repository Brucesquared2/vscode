'use strict';
const vscode = require('vscode');
const {MAX_BYTES, normalize, parseSnapshot, freshness, render} = require('./model');
const demo = normalize(require('./fixture.json'));
function activate(context) {
  let snapshot = demo, fixture = true, panel;
  const changes = new vscode.EventEmitter();
  const make = (label, children = [], description) => ({
    children, item: {label, description, collapsibleState: children.length ?
      vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None}
  });
  const provider = {
    onDidChangeTreeData: changes.event,
    getTreeItem: n => n.item,
    getChildren: n => n ? n.children : [
      make(fixture ? 'Demo data · not fleet telemetry' : 'Local file · unverified',
        [], fixture ? undefined : freshness(snapshot.observedAt)),
      make('Fleet', snapshot.nodes.map(node => make(node.label,
        node.services.map(s => make(s.label, [], 'reported ' + s.health)), 'reported ' + node.health))),
      make('Work and approvals', snapshot.queue.map(q => make(q.title, [], q.state))),
      make('Events', snapshot.events.slice().sort((a,b) => Date.parse(b.time)-Date.parse(a.time))
        .map(e => make(e.text, [], e.kind + ' · ' + e.time)))
    ]
  };
  function refresh() {
    changes.fire(undefined);
    if (panel) panel.webview.html = render(snapshot, fixture);
  }
  function open() {
    if (panel) { panel.reveal(vscode.ViewColumn.One); return; }
    panel = vscode.window.createWebviewPanel('warehouseWarRoom', 'Warehouse War Room', vscode.ViewColumn.One,
      {enableScripts: false, localResourceRoots: []});
    panel.onDidDispose(() => { panel = undefined; }, null, context.subscriptions);
    refresh();
  }
  async function load() {
    const picks = await vscode.window.showOpenDialog({canSelectMany:false, canSelectFiles:true, canSelectFolders:false,
      filters:{'Observation snapshots':['json']}, openLabel:'Load snapshot'});
    if (!picks || !picks[0]) return;
    const uri = picks[0];
    try {
      if (uri.scheme !== 'file') throw new Error('Only explicitly selected local files are supported');
      const meta = await vscode.workspace.fs.stat(uri);
      if (!(meta.type & vscode.FileType.File) || meta.size > MAX_BYTES) throw new Error('Expected a local file no larger than 128 KiB');
      snapshot = parseSnapshot(await vscode.workspace.fs.readFile(uri));
      fixture = false;
      open();
      refresh();
    } catch {
      vscode.window.showErrorMessage('Warehouse: snapshot rejected. Current view retained. Use a local warehouse-observation/v1 JSON file under 128 KiB.');
    }
  }
  const tick = setInterval(() => {if (!fixture) refresh();}, 60_000);
  context.subscriptions.push(changes, {dispose: () => clearInterval(tick)},
    {dispose: () => panel?.dispose()},
    vscode.window.registerTreeDataProvider('warehouseWarRoom.assets', provider),
    vscode.commands.registerCommand('warehouseWarRoom.open', open),
    vscode.commands.registerCommand('warehouseWarRoom.load', load),
    vscode.commands.registerCommand('warehouseWarRoom.fixture', () => {snapshot = demo; fixture = true; refresh();}),
    vscode.commands.registerCommand('warehouseWarRoom.terminal', () => {
      if (!vscode.workspace.isTrusted) {
        vscode.window.showWarningMessage('Warehouse: terminal requires a trusted workspace.');
        return;
      }
      vscode.window.createTerminal({name:'Warehouse'}).show();
    }));
}
module.exports = {activate};
