import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PushPreviewEntry, PushRunRequest, PushRunResult, RepoStatus } from '../../src/protocol/models';
import { createStore } from '../../src/webview/state/createStore';
import type { PanelStoreInstance } from '../../src/webview/state/createStore';
import { createMemoryTransport } from '../../src/webview/transport/memoryTransport';
import type { MemoryTransport } from '../../src/webview/transport/memoryTransport';

function status(id: string, ahead: number): RepoStatus {
  return {
    repo: { id, rootUri: `file:///${id}`, rootPath: `/${id}`, name: id, kind: 'repository' },
    branch: { name: 'main', detached: false, upstream: 'origin/main', ahead },
    changes: [],
    seq: 1,
  };
}

function previewEntry(repoId: string): PushPreviewEntry {
  return {
    repoId,
    branch: 'main',
    upstream: 'origin/main',
    ahead: 1,
    remotes: ['origin'],
    commits: [{ hash: 'a'.repeat(40), message: 'outgoing' }],
    hasMore: false,
  };
}

describe('Push in the editor area', () => {
  let transport: MemoryTransport;
  let instance: PanelStoreInstance;
  const pushRun = vi.fn<(params: PushRunRequest) => Promise<PushRunResult[]>>();
  const openEditor = vi.fn<(params: { view: 'push' | 'commit'; checkedIds?: string[]; includeAhead?: boolean }) => Promise<void>>();

  const build = (viewMode: 'sidebar' | 'editor-push' | 'editor-commit'): PanelStoreInstance => {
    instance = createStore(transport, viewMode);
    instance.store.setState({
      repos: { r1: status('r1', 2), r2: status('r2', 0) },
      repoOrder: ['r1', 'r2'],
      lastError: null,
    });
    return instance;
  };

  beforeEach(() => {
    pushRun.mockReset();
    pushRun.mockImplementation(async (params) => params.repoIds.map((repoId) => ({ repoId, ok: true })));
    openEditor.mockReset();
    openEditor.mockImplementation(async () => {});
    transport = createMemoryTransport({
      'push.run': pushRun,
      'ui.openEditor': openEditor,
      'push.preview': async (params) => params.repoIds.map(previewEntry),
    });
  });

  const dialog = () => {
    const d = instance.store.getState().dialog;
    if (d?.kind !== 'push') {
      throw new Error('push dialog not open');
    }
    return d;
  };

  it('defaults to the sidebar view mode', () => {
    build('sidebar');
    expect(instance.store.getState().viewMode).toBe('sidebar');
  });

  it('openPushEditor asks the host to open the push panel with the scope', async () => {
    build('sidebar');
    instance.store.getState().openPushEditor(['r1', 'r2']);
    await vi.waitFor(() => expect(openEditor).toHaveBeenCalledTimes(1));
    expect(openEditor).toHaveBeenCalledWith({ view: 'push', checkedIds: ['r1', 'r2'], includeAhead: true });
    expect(instance.store.getState().dialog).toBeNull();
  });

  it('openPushEditor forwards includeAhead=false and a failure becomes lastError', async () => {
    build('sidebar');
    instance.store.getState().openPushEditor(['r2'], false);
    await vi.waitFor(() => expect(openEditor).toHaveBeenCalledWith({ view: 'push', checkedIds: ['r2'], includeAhead: false }));

    openEditor.mockRejectedValueOnce({ code: 'GENERIC', message: 'no panel', actions: [] });
    instance.store.getState().openPushEditor([]);
    await vi.waitFor(() => expect(instance.store.getState().lastError?.message).toBe('no panel'));
  });

  it('push.scope re-scopes an open editor-push panel', async () => {
    build('editor-push');
    const off = instance.subscribeEvents();
    transport.emit('push.scope', { checkedIds: ['r2'], includeAhead: false });
    expect(dialog().checked).toEqual({ r1: false, r2: true });
    transport.emit('push.scope', { checkedIds: [], includeAhead: true });
    expect(dialog().checked).toEqual({ r1: true, r2: false });
    off();
  });

  it('push.scope is ignored outside the editor-push view', () => {
    build('sidebar');
    const off = instance.subscribeEvents();
    transport.emit('push.scope', { checkedIds: ['r2'], includeAhead: false });
    expect(instance.store.getState().dialog).toBeNull();
    off();
  });

  it('editor views ignore global ui.command fan-out', () => {
    build('editor-commit');
    const off = instance.subscribeEvents();
    transport.emit('ui.command', { command: 'toggleOptions' });
    expect(instance.store.getState().optionsOpen).toBe(false);
    off();
  });

  it('a fully successful push sets pushCompleted so the tab can close', async () => {
    build('editor-push');
    instance.store.getState().requestPush(['r1', 'r2']);
    expect(instance.store.getState().pushCompleted).toBe(false);
    await vi.waitFor(() => expect(dialog().previewLoading).toBe(false));
    await instance.store.getState().confirmPush();
    expect(instance.store.getState().pushCompleted).toBe(true);
    expect(instance.store.getState().dialog).toBeNull();
  });

  it('a failed repo keeps the panel open and leaves pushCompleted false', async () => {
    pushRun.mockImplementation(async (params) =>
      params.repoIds.map((repoId) =>
        repoId === 'r1'
          ? { repoId, ok: false, error: { code: 'PUSH_REJECTED', message: 'rejected', actions: [] } }
          : { repoId, ok: true },
      ),
    );
    build('editor-push');
    instance.store.getState().requestPush(['r1', 'r2']);
    await vi.waitFor(() => expect(dialog().previewLoading).toBe(false));
    await instance.store.getState().confirmPush();
    expect(instance.store.getState().pushCompleted).toBe(false);
    expect(dialog().results.r1?.ok).toBe(false);

    pushRun.mockImplementation(async (params) => params.repoIds.map((repoId) => ({ repoId, ok: true })));
    await instance.store.getState().retryPushRepo('r1');
    expect(instance.store.getState().pushCompleted).toBe(true);
  });
});
