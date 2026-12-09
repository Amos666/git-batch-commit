// Commit tool window in the editor area: view-title action opens it, two columns render,
// and a commit from the editor window lands in the repository.
// Run via: xvfb-run -a node test/manual-run/launch.mjs commit-editor-smoke.mjs
import { check, clickTestId, finish, openView, panel, setInput, shot, sleep, workbench } from './lib/cdp.mjs';

const wb = await workbench();
await openView(wb, 'Commit');
const sidebar = await panel('commit-panel');

async function waitFor(fn, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(300);
  }
  return false;
}
async function waitPanel(testId, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      return await panel(testId);
    } catch {
      await sleep(400);
    }
  }
  return null;
}

// the Commit view title bar contributes "Open Commit Tool Window in Editor"
const clicked = await wb.eval(`(() => {
  const header = Array.from(document.querySelectorAll('.pane-header')).find(h => (h.querySelector('.title')?.textContent || '').trim() === 'Commit');
  const btn = header && Array.from(header.querySelectorAll('.actions-container .action-label, a.action-label'))
    .find(a => (a.getAttribute('aria-label') || a.title || '').includes('Open Commit Tool Window in Editor'));
  if (!btn) return false;
  btn.click();
  return true;
})()`);
check('view title bar offers Open Commit Tool Window in Editor', clicked);
const editor = await waitPanel('commit-editor');
check('Commit tool window opens in the editor area', !!editor);
if (!editor) {
  finish('COMMIT-EDITOR-SMOKE');
}
const { cdp, ev } = editor;

check('editor window has no tab bar', await ev(`(doc) => !doc.querySelector('[data-testid="tabbar"]')`));
check('left column holds the change tree', await ev(`(doc) => !!doc.querySelector('.gbc-editor-left [data-testid="change-tree"]')`));
check('right column holds message + commit actions', await ev(
  `(doc) => !!doc.querySelector('.gbc-editor-right [data-testid="commit-message"]') && !!doc.querySelector('.gbc-editor-right [data-testid="commit-push-button"]')`,
));
check('file rows rendered', await waitFor(() => ev(`(doc) => doc.querySelectorAll('[data-testid="file-row"]').length >= 3`)));
await shot(wb, 'ce1-commit-editor');

// repoB fixture ships a failing pre-commit hook: disable Run Git hooks in this window
await clickTestId(ev, 'message-options');
check('options panel opens', await waitFor(() => ev(`(doc) => !!doc.querySelector('[data-testid="options-panel"]')`)));
await ev(`(doc) => { const c = doc.querySelector('[data-testid="option-runhooks"]'); if (c && c.checked) c.click(); }`);
await sleep(400);
await setInput(ev, '[data-testid="commit-message"]', 'commit editor smoke');
check('commit button enabled with a message', await waitFor(() => ev(`(doc) => {
  const b = doc.querySelector('[data-testid="commit-button"]');
  return !!b && !b.disabled;
}`)));
await shot(wb, 'ce2-commit-editor-ready');
await clickTestId(ev, 'commit-button');
check('commit from the editor window clears the included files', await waitFor(() => ev(
  `(doc) => Array.from(doc.querySelectorAll('[data-testid="file-row"]')).every(r => r.dataset.included !== 'true')`,
), 25000));
await shot(wb, 'ce3-after-commit');

// the sidebar panel keeps working next to the editor window
check('sidebar panel still renders its tabs', await sidebar.ev(`(doc) => !!doc.querySelector('[data-testid="tabbar"]')`));

cdp.ws.close();
sidebar.cdp.ws.close();
wb.ws.close();
finish('COMMIT-EDITOR-SMOKE');
