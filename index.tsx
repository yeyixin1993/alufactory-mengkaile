import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// Load Simplified Chinese webfont on desktop; Japanese webfont loads on demand when language === 'jp'.
if (!window.matchMedia('(max-width: 768px), (pointer: coarse)').matches) {
  void import('@fontsource-variable/noto-sans-sc');
}
import './index.css';
import './components/DesignerAssistant.css';
import { applySiteTheme } from './config/siteTheme';

applySiteTheme();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
const workOrder = window.location.hash.match(/^#\/admin-work-order\/([0-9a-f-]{36})$/i);
const designPreview = window.location.hash.match(/^#\/(admin|fulfillment)-design-preview\/([0-9a-f-]{36})$/i);
const AdminWorkOrder = React.lazy(() => import('./components/AdminWorkOrder'));
const AdminDesignPreview = React.lazy(() => import('./components/AdminDesignPreview'));
root.render(
  <React.StrictMode>
    {workOrder ? (
      <React.Suspense fallback={<p role="status">正在加载工单…</p>}>
        <AdminWorkOrder orderId={workOrder[1]} />
      </React.Suspense>
    ) : designPreview ? (
      <React.Suspense fallback={<p role="status">正在加载设计器…</p>}>
        <AdminDesignPreview orderId={designPreview[2]} fulfillment={designPreview[1].toLowerCase() === 'fulfillment'} />
      </React.Suspense>
    ) : <App />}
  </React.StrictMode>
);

// The critical HTML loader is visible before the application bundle finishes
// downloading. Remove it only after React has committed and the browser has
// painted the first real application frame.
window.requestAnimationFrame(() => {
  window.requestAnimationFrame(() => {
    (window as any).__MENGKAILE_LOADING__?.complete?.();
  });
});
