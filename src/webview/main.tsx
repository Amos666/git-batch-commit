import { createRoot } from 'react-dom/client';
import { Root } from './App';
import { createStore } from './state/createStore';
import type { ViewMode } from './state/types';
import { createVscodeTransport } from './transport/vscodeTransport';
import { installTheme } from './theme/tokens';
import { STYLES } from './theme/styles';

installTheme();
const style = document.createElement('style');
style.textContent = STYLES;
document.head.appendChild(style);

const container = document.getElementById('root');
if (container) {
  const view = container.dataset.view;
  const viewMode: ViewMode = view === 'push' ? 'editor-push' : view === 'commitEditor' ? 'editor-commit' : 'sidebar';
  const instance = createStore(createVscodeTransport(), viewMode);
  createRoot(container).render(
    <Root
      instance={instance}
      view={view === 'log' ? 'log' : view === 'push' ? 'push' : view === 'commitEditor' ? 'commitEditor' : 'commit'}
      scope={{
        checkedIds: (container.dataset.checked ?? '').split(',').filter(Boolean),
        includeAhead: container.dataset.includeAhead !== 'false',
      }}
    />,
  );
}
