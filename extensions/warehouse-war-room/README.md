# Warehouse War Room

An extension-first Code-OSS operations and coordination surface, not a replacement for the editor or the system policy authority.

- **Left:** keep native Explorer, Git and editor tooling.
- **Center:** run **Warehouse: Open War Room**. The static cockpit groups fleet observations, services, the work/approval queue and time-ordered event blocks. Run **Warehouse: Open Native Terminal** to open a terminal in a trusted workspace. No commands are typed into it.
- **Side:** the Warehouse tree starts in the Activity Bar. Use Code-OSS’s view-move UI to put it in the Secondary Side Bar. The extension does not patch the native layout or force a global preference.
- **Data:** clearly labeled demo first. **Warehouse: Load Local Observation Snapshot** reads one explicitly chosen local JSON file. See `fixture.json` for the v1 shape. Real files remain unverified; old captures and future timestamps are flagged. No service polling, execution, review actions, durable approvals or remote connections exist in this slice.

## Run

With a compatible VS Code or Code-OSS launcher, open an Extension Development Host using `code --extensionDevelopmentPath=/absolute/path/to/extension`. Then select the Warehouse icon or use the command palette. The `code` command may have a different name in a Code-OSS build.

`npm test` runs dependency-free model tests and an extension activation smoke test against a mocked VS Code API. This is not a full editor build or an actual Extension Development Host run.

## Component study

- [Code-OSS Tree View API](https://code.visualstudio.com/api/extension-guides/tree-view): used for native navigation rather than rebuilding the workbench.
- [Warp](https://github.com/warpdotdev/warp): reference for event blocks and transcript grouping only; no upstream code or bundled agent stack.
- [Zed](https://github.com/zed-industries/zed): docking reference; defer custom docking until native view movement is insufficient.
- [Ratatui](https://github.com/ratatui/ratatui) and [Lazygit](https://github.com/jesseduffield/lazygit): future terminal panes and compact navigation references. [Omarchy](https://github.com/omacom/omarchy) is a menu-curation reference only. No donor code is vendored in this commit.

## Next interface boundary

Attach a read-only exported observation feed and verify source identity, schema and staleness. Add explicit “not observed” status. Use an independently authorized broker if actions are ever added; attaching an observation or selecting a task never confers permission.
