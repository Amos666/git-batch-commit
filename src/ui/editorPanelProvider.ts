import * as crypto from 'node:crypto';
import * as vscode from 'vscode';
import type { EditorView, PushScope } from '../protocol/messages';
import type { Backend } from './backend';
import { MessageGateway } from './messageGateway';

const VIEW_TYPES: Record<EditorView, string> = {
  push: 'gitBatchCommit.pushPanel',
  commit: 'gitBatchCommit.commitEditor',
};

const TITLES: Record<EditorView, string> = {
  push: 'Push Commits',
  commit: 'Commit',
};

const DEFAULT_SCOPE: PushScope = { checkedIds: [], includeAhead: true };

/** Push and Commit tool windows in the editor area (IDEA opens both as full-size windows). */
export class EditorPanelProvider implements vscode.Disposable {
  private readonly panels = new Map<EditorView, { panel: vscode.WebviewPanel; gateway: MessageGateway }>();

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly backend: Backend,
    private readonly log: (line: string) => void = () => {},
  ) {}

  open(view: EditorView, scope: PushScope = DEFAULT_SCOPE): void {
    const existing = this.panels.get(view);
    if (existing) {
      existing.panel.reveal(vscode.ViewColumn.Active);
      if (view === 'push') {
        existing.gateway.emit('push.scope', scope);
      }
      return;
    }
    const panel = vscode.window.createWebviewPanel(VIEW_TYPES[view], TITLES[view], vscode.ViewColumn.Active, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist')],
    });
    const gateway = new MessageGateway((msg) => panel.webview.postMessage(msg), this.log);
    const attached = this.backend.attach(gateway, { editor: true });
    panel.webview.html = this.renderHtml(panel.webview, view, scope);
    const receiver = panel.webview.onDidReceiveMessage((msg) => void gateway.handle(msg));
    panel.onDidDispose(() => {
      receiver.dispose();
      attached.dispose();
      gateway.dispose();
      this.panels.delete(view);
    });
    this.panels.set(view, { panel, gateway });
  }

  close(view: EditorView): void {
    this.panels.get(view)?.panel.dispose();
  }

  private renderHtml(webview: vscode.Webview, view: EditorView, scope: PushScope): string {
    const nonce = crypto.randomBytes(16).toString('hex');
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview.js'));
    const csp = [
      `default-src 'none'`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `script-src 'nonce-${nonce}'`,
      `font-src ${webview.cspSource}`,
      `img-src ${webview.cspSource} data:`,
    ].join('; ');
    const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const attrs =
      view === 'push'
        ? ` data-view="push" data-checked="${esc(scope.checkedIds.join(','))}" data-include-ahead="${scope.includeAhead}"`
        : ' data-view="commitEditor"';
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  html, body { margin: 0; padding: 0; height: 100%; }
  body { font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); background: var(--vscode-editor-background); }
  #root { height: 100%; }
</style>
</head>
<body>
<div id="root"${attrs}></div>
<script nonce="${nonce}" src="${scriptUri.toString()}"></script>
</body>
</html>`;
  }

  dispose(): void {
    for (const { panel } of this.panels.values()) {
      panel.dispose();
    }
    this.panels.clear();
  }
}
