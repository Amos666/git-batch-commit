import { useEffect, useState } from 'react';
import type { PushPreviewCommit, PushPreviewEntry } from '../../../protocol/models';
import { STRINGS } from '../../strings/en';
import { usePanelStore } from '../../state/StoreContext';
import { pushTargetFor } from '../../state/slices/branch';
import type { Dialog } from '../../state/types';
import { Icon } from '../../theme/icons/Icon';
import { Checkbox, SplitButton } from '../primitives';

const D = STRINGS.dialogs;
const A = STRINGS.actions;

type PushDialog = Extract<Dialog, { kind: 'push' }>;

function Btn({
  label,
  onClick,
  primary,
  danger,
  disabled,
  testId,
}: {
  label: string;
  onClick: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  const busy = usePanelStore((s) => s.dialogBusy);
  return (
    <button
      type="button"
      className={`gbc-btn${primary ? ' gbc-btn-primary' : ''}${danger ? ' gbc-btn-danger' : ''}`}
      disabled={disabled || busy}
      data-testid={testId}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

/** IDEA's Push Commits window, rendered full-size in the editor area. */
export function PushPanel({ dialog, onClose }: { dialog: PushDialog; onClose: () => void }) {
  const repos = usePanelStore((s) => s.repos);
  const operations = usePanelStore((s) => s.operations);
  const dialogBusy = usePanelStore((s) => s.dialogBusy);
  const dialogError = usePanelStore((s) => s.dialogError);
  const confirmPush = usePanelStore((s) => s.confirmPush);
  const togglePushRepo = usePanelStore((s) => s.togglePushRepo);
  const togglePushExpand = usePanelStore((s) => s.togglePushExpand);
  const setPushRemote = usePanelStore((s) => s.setPushRemote);
  const setPushBranch = usePanelStore((s) => s.setPushBranch);
  const setPushTags = usePanelStore((s) => s.setPushTags);
  const requestForcePush = usePanelStore((s) => s.requestForcePush);
  const cancelForcePush = usePanelStore((s) => s.cancelForcePush);
  const confirmForcePush = usePanelStore((s) => s.confirmForcePush);
  const retryPushRepo = usePanelStore((s) => s.retryPushRepo);
  const selectPushFiles = usePanelStore((s) => s.selectPushFiles);
  const loadPushBranches = usePanelStore((s) => s.loadPushBranches);
  const cancelRemaining = usePanelStore((s) => s.cancelRemaining);
  const [targetEdit, setTargetEdit] = useState<string | null>(null);
  const selected = dialog.repoIds.filter((id) => dialog.checked[id]);
  const results = Object.values(dialog.results);
  const pushed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;

  return (
    <>
      <div className="gbc-editor-head">
        <span className="gbc-dialog-title">{dialog.forceConfirm ? D.forcePushTitle : D.pushTitle}</span>
        <button
          type="button"
          className="gbc-banner-close"
          aria-label={A.close}
          data-testid="push-close"
          disabled={dialogBusy}
          onClick={onClose}
        >
          <Icon name="close" size={12} />
        </button>
      </div>
      <div className="gbc-editor-body">
        {dialog.forceConfirm ? (
          <p data-testid="forcepush-confirm">{D.forcePushBody(selected.map((id) => repos[id]?.repo.name ?? id).join(', '))}</p>
        ) : (
          <>
            <div className="gbc-pushpanes">
              <ul className="gbc-pushlist" data-testid="push-repos">
                {dialog.repoIds.map((id) => {
                  const status = repos[id];
                  if (!status) {
                    return null;
                  }
                  const entry = dialog.preview[id];
                  const { branch } = status;
                  const ahead = entry?.ahead ?? branch.ahead;
                  const result = dialog.results[id];
                  const pushing = operations[id]?.phase === 'pushing';
                  const expanded = !!dialog.expanded[id];
                  const remotes = entry?.remotes ?? [];
                  const target = pushTargetFor(dialog, id, status, entry);
                  const editingTarget = targetEdit === id;
                  return (
                    <li key={id} data-repo={id} data-testid="push-repo">
                      <div className="gbc-pushrow">
                        <button
                          type="button"
                          className="gbc-chevron"
                          data-testid="push-expand"
                          aria-label={status.repo.name}
                          onClick={() => togglePushExpand(id)}
                        >
                          <Icon name={expanded ? 'chevronDown' : 'chevronRight'} size={12} />
                        </button>
                        <Checkbox
                          checked={!!dialog.checked[id]}
                          onChange={() => togglePushRepo(id)}
                          label={status.repo.name}
                          testId="push-check"
                          disabled={dialogBusy}
                        />
                        <button
                          type="button"
                          className={dialog.selected?.repoId === id && !dialog.selected.hash ? 'gbc-repo-name gbc-pushsel-on' : 'gbc-repo-name'}
                          data-testid="push-repo-select"
                          onClick={() => selectPushFiles(id)}
                        >
                          {status.repo.name}
                        </button>
                        <span className="gbc-pushref">
                          {branch.name}
                          {' → '}
                          <button
                            type="button"
                            className={editingTarget ? 'gbc-pushtarget gbc-pushtarget-on' : 'gbc-pushtarget'}
                            data-testid="push-target"
                            title={D.pushTargetEdit}
                            disabled={dialogBusy}
                            onClick={() => setTargetEdit(id)}
                          >
                            {target.remote ? `${target.remote}/${target.branch}` : D.pushChooseRemote}
                          </button>
                        </span>
                        {ahead !== undefined && ahead > 0 && <span className="gbc-ahead">↑{ahead}</span>}
                        <span className="gbc-pushstate" data-testid="push-state">
                          {pushing ? (
                            <span className="gbc-spinner" aria-hidden />
                          ) : result?.ok ? (
                            <Icon name="check" size={12} />
                          ) : result ? (
                            <Icon name="close" size={12} />
                          ) : null}
                        </span>
                      </div>
                      {editingTarget && (
                        <PushTargetEditor
                          id={id}
                          target={target}
                          remotes={remotes}
                          busy={dialogBusy}
                          options={dialog.branchOptions[id]}
                          onRemote={(r) => setPushRemote(id, r)}
                          onBranch={(b) => setPushBranch(id, b)}
                          onDone={() => setTargetEdit(null)}
                          onLoad={(remote) => loadPushBranches(id, remote)}
                        />
                      )}
                      {!branch.upstream && <div className="gbc-push-note">{D.pushNoUpstream}</div>}
                      {expanded && (
                        <ul className="gbc-pushcommits" data-testid="push-commits">
                          {dialog.previewLoading && !entry ? (
                            <li className="gbc-pushcommit-muted">{D.pushLoading}</li>
                          ) : entry?.previewUnavailable ? (
                            <li className="gbc-pushcommit-muted">{D.pushPreviewUnavailable}</li>
                          ) : entry && entry.commits.length > 0 ? (
                            <>
                              {entry.commits.slice(0, 10).map((c) => (
                                <li
                                  key={c.hash}
                                  className={
                                    dialog.selected?.repoId === id && dialog.selected.hash === c.hash
                                      ? 'gbc-pushcommit gbc-pushsel-on'
                                      : 'gbc-pushcommit'
                                  }
                                  data-testid="push-commit"
                                  tabIndex={0}
                                  onClick={() => selectPushFiles(id, c.hash)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      selectPushFiles(id, c.hash);
                                    }
                                  }}
                                >
                                  <span className="gbc-pushcommit-hash">{c.hash.slice(0, 7)}</span>
                                  <span className="gbc-pushcommit-msg">{c.message.split('\n')[0]}</span>
                                  {c.authorName && (
                                    <span className="gbc-pushcommit-author">
                                      {c.authorName}
                                      {isOtherAuthor(entry, c) ? '*' : ''}
                                    </span>
                                  )}
                                </li>
                              ))}
                              {entry.commits.length > 10 && (
                                <li className="gbc-pushcommit-muted">{D.pushMore(entry.commits.length - 10)}</li>
                              )}
                            </>
                          ) : (
                            <li className="gbc-pushcommit-muted">{D.pushNoCommits}</li>
                          )}
                        </ul>
                      )}
                      {result && !result.ok && (
                        <div className="gbc-pusherror" data-testid="push-error">
                          <span>{result.skipped === 'cancelled' ? STRINGS.errors.CANCELLED : (result.error?.message ?? STRINGS.errors.GENERIC)}</span>
                          {!dialogBusy && (
                            <button type="button" className="gbc-btn gbc-btn-sm" data-testid="push-retry" onClick={() => void retryPushRepo(id)}>
                              {A.retry}
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <PushFilesPane dialog={dialog} />
            </div>
            {results.length > 0 && (
              <div className="gbc-pushsummary" data-testid="push-summary">
                {D.pushSummary(pushed, failed)}
              </div>
            )}
          </>
        )}
      </div>
      {dialogError && (
        <div className="gbc-editor-error" role="alert" data-testid="push-dialog-error">
          {dialogError}
        </div>
      )}
      <div className="gbc-editor-foot">
        {dialog.forceConfirm ? (
          <>
            <span className="gbc-toolbar-spacer" />
            <Btn label={A.cancel} onClick={cancelForcePush} />
            <Btn label={D.forcePush} primary danger testId="push-force-confirm" onClick={() => void confirmForcePush()} />
          </>
        ) : (
          <>
            <label className="gbc-pushtags">
              <span>{D.pushTagsLabel}</span>
              <select
                className="gbc-input gbc-select"
                data-testid="push-tags"
                value={dialog.tags ? 'all' : 'none'}
                disabled={dialogBusy}
                onChange={(e) => setPushTags(e.target.value === 'all')}
              >
                <option value="none">{D.pushTagsNone}</option>
                <option value="all">{D.pushTagsAll}</option>
              </select>
            </label>
            <span className="gbc-toolbar-spacer" />
            {dialogBusy ? (
              <button type="button" className="gbc-btn" data-testid="push-cancel-remaining" onClick={cancelRemaining}>
                {A.cancelRemaining}
              </button>
            ) : (
              <Btn label={A.cancel} testId="push-cancel" onClick={onClose} />
            )}
            <SplitButton
              label={A.push}
              testId="push-confirm"
              busy={dialogBusy}
              disabled={selected.length === 0}
              onClick={() => void confirmPush()}
              menu={[{ label: D.forcePush, disabled: selected.length === 0, onClick: requestForcePush }]}
            />
          </>
        )}
      </div>
    </>
  );
}

function PushTargetEditor({
  id,
  target,
  remotes,
  busy,
  options,
  onRemote,
  onBranch,
  onDone,
  onLoad,
}: {
  id: string;
  target: { remote: string; branch: string };
  remotes: string[];
  busy: boolean;
  options: { remote: string; branches: string[] } | undefined;
  onRemote: (remote: string) => void;
  onBranch: (branch: string) => void;
  onDone: () => void;
  onLoad: (remote: string) => void;
}) {
  useEffect(() => {
    if (target.remote) {
      onLoad(target.remote);
    }
    // reload only on remote change; onLoad/onRemote/onBranch are stable store actions
  }, [id, target.remote]);
  const loaded = !!options && options.remote === target.remote;
  const branches = loaded ? options.branches : [];
  const query = target.branch.trim();
  const lower = query.toLowerCase();
  const matches = lower ? branches.filter((b) => b.toLowerCase().includes(lower)) : branches;
  const exact = !!query && branches.some((b) => b.toLowerCase() === lower);
  const showList = loaded && (matches.length > 0 || (!!query && !exact));
  return (
    <div className="gbc-pushtarget-edit" data-testid="push-target-edit">
      <label className="gbc-pushtarget-field">
        <span>{D.pushTargetRemote}</span>
        <select
          className="gbc-input gbc-select gbc-pushremote"
          data-testid="push-remote"
          value={target.remote}
          disabled={busy || remotes.length === 0}
          onChange={(e) => onRemote(e.target.value)}
        >
          {!target.remote && (
            <option value="" disabled>
              {D.pushChooseRemote}
            </option>
          )}
          {target.remote && !remotes.includes(target.remote) && (
            <option value={target.remote}>{target.remote}</option>
          )}
          {remotes.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>
      <div className="gbc-pushtarget-field gbc-branchcombo">
        <span>{D.pushTargetBranch}</span>
        <input
          className="gbc-input gbc-pushbranch"
          data-testid="push-branch"
          value={target.branch}
          disabled={busy}
          onChange={(e) => onBranch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') {
              onDone();
            }
          }}
        />
        {showList && (
          <ul className="gbc-branchlist" data-testid="push-branch-list">
            {matches.map((b) => (
              <li key={b}>
                <button type="button" data-testid="push-branch-option" onClick={() => onBranch(b)}>
                  {b}
                </button>
              </li>
            ))}
            {!!query && !exact && (
              <li>
                <button type="button" className="gbc-branchnew" data-testid="push-branch-new" onClick={onDone}>
                  {D.pushBranchNew(query)}
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
      <button
        type="button"
        className="gbc-btn gbc-btn-sm"
        data-testid="push-target-done"
        onClick={onDone}
      >
        {D.pushTargetDone}
      </button>
    </div>
  );
}

function PushFilesPane({ dialog }: { dialog: PushDialog }) {
  const repos = usePanelStore((s) => s.repos);
  const openPushFileDiff = usePanelStore((s) => s.openPushFileDiff);
  const sel = dialog.selected;
  const files = dialog.files;
  const repoName = sel ? (repos[sel.repoId]?.repo.name ?? sel.repoId) : '';
  const header = sel
    ? sel.hash
      ? `${repoName} · ${sel.hash.slice(0, 7)}`
      : `${repoName} · ${repos[sel.repoId]?.branch.name ?? ''}`
    : D.pushFilesHint;
  return (
    <div className="gbc-pushfiles" data-testid="push-files">
      <div className="gbc-pushfiles-head" data-testid="push-files-head">
        <span className="gbc-pushfiles-title">{header}</span>
        {files && !dialog.filesLoading && (
          <span className="gbc-pushfiles-count">{D.pushFilesCount(files.files.length)}</span>
        )}
      </div>
      {dialog.filesLoading ? (
        <div className="gbc-pushcommit-muted" data-testid="push-files-loading">{D.pushFilesLoading}</div>
      ) : dialog.filesError ? (
        <div className="gbc-pushcommit-muted" data-testid="push-files-error">{dialog.filesError}</div>
      ) : !sel ? null : files && files.files.length > 0 ? (
        <ul className="gbc-pushfilelist">
          {files.files.map((f) => {
            const display = f.renamePath ?? f.path;
            const renamed = f.origPath !== undefined && f.origPath !== display;
            return (
              <li
                key={f.path}
                className="gbc-pushfile"
                data-testid="push-file"
                tabIndex={0}
                title={display}
                onDoubleClick={() => void openPushFileDiff(f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    void openPushFileDiff(f);
                  }
                }}
              >
                <span className={`gbc-pushfile-status gbc-pushfile-${statusLetter(f.status)}`}>{statusLetter(f.status)}</span>
                <span className="gbc-pushfile-path">{display}</span>
                {renamed && <span className="gbc-pushfile-orig">← {f.origPath}</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="gbc-pushcommit-muted" data-testid="push-files-empty">{D.pushFilesEmpty}</div>
      )}
    </div>
  );
}

function statusLetter(status: number | undefined): string {
  switch (status) {
    case 1:
      return 'A';
    case 2:
    case 6:
      return 'D';
    case 3:
      return 'R';
    case 4:
      return 'C';
    case 11:
      return 'T';
    default:
      return 'M';
  }
}

function isOtherAuthor(entry: PushPreviewEntry | undefined, commit: PushPreviewCommit): boolean {
  const self = entry?.selfAuthor;
  if (!self) {
    return false;
  }
  if (self.email && commit.authorEmail) {
    return self.email.toLowerCase() !== commit.authorEmail.toLowerCase();
  }
  if (self.name && commit.authorName) {
    return self.name !== commit.authorName;
  }
  return false;
}
