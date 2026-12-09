import { createRoot } from 'react-dom/client';
import { Root } from '../App';
import { createStore } from '../state/createStore';
import type { ViewMode } from '../state/types';
import { createMemoryTransport } from '../transport/memoryTransport';
import { installTheme } from '../theme/tokens';
import { STYLES } from '../theme/styles';

// Standalone dev harness: no acquireVsCodeApi, fixtures back every method.
installTheme();
const style = document.createElement('style');
style.textContent = STYLES;
document.head.appendChild(style);

const container = document.getElementById('root');
if (container) {
  const mode = container.dataset.view;
  const view = mode === 'log' || mode === 'push' || mode === 'commitEditor' ? mode : 'commit';
  const viewMode: ViewMode = mode === 'push' ? 'editor-push' : mode === 'commitEditor' ? 'editor-commit' : 'sidebar';
  const checkedIds = (container.dataset.checked ?? '').split(',').filter(Boolean);
  const includeAhead = container.dataset.includeAhead !== 'false';
  const instance = createStore(createMemoryTransport(), viewMode);
  createRoot(container).render(<Root instance={instance} view={view} scope={{ checkedIds, includeAhead }} />);
}
