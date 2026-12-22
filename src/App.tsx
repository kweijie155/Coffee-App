import { Component, type ErrorInfo, type ReactNode } from 'react';
import { HashRouter, NavLink, Navigate, Outlet, Route, Routes } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { DataProvider } from './app/data';
import { BagDetails, Bags } from './screens/Bags';
import { BagForm } from './screens/BagForm';
import { exportNow } from './screens/exportNow';
import { History } from './screens/History';
import { Settings } from './screens/Settings';
import { ShotDetails } from './screens/ShotDetails';
import { ShotForm } from './screens/ShotForm';
import { Timer } from './screens/Timer';
import { Today } from './screens/Today';
import { Banner } from './ui/bits';
import { Icon, type IconName } from './ui/Icon';

const TABS: [string, string, IconName][] = [['/', 'Today', 'today'], ['/bags', 'Bags', 'bags'], ['/history', 'History', 'history'], ['/settings', 'Settings', 'settings']];

// GitHub Pages can't send every address to index.html, so the page address
// lives after a "#", as in /#/bags.
export function App() {
  return (
    <ErrorBoundary>
      <DataProvider>
        <HashRouter>
          <Routes>
            <Route path="/timer" element={<Timer />} />
            <Route element={<Tabs />}>
              <Route index element={<Today />} />
              <Route path="/bags" element={<Bags />} />
              <Route path="/bags/new" element={<BagForm />} />
              <Route path="/bags/:id" element={<BagDetails />} />
              <Route path="/bags/:id/edit" element={<BagForm />} />
              <Route path="/shots/new" element={<ShotForm />} />
              <Route path="/shots/:id" element={<ShotDetails />} />
              <Route path="/shots/:id/edit" element={<ShotForm />} />
              <Route path="/history" element={<History />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </HashRouter>
      </DataProvider>
    </ErrorBoundary>
  );
}

function Tabs() {
  const { needRefresh: [waiting], updateServiceWorker } = useRegisterSW();
  return (
    <>
      {waiting && (
        <div className="page update">
          <Banner><span>A new version is ready.</span><button type="button" className="button small" onClick={() => void updateServiceWorker(true)}>Update</button></Banner>
        </div>
      )}
      <Outlet />
      <nav className="tabs" aria-label="Main">
        {TABS.map(([to, label, icon]) => <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} />{label}</NavLink>)}
      </nav>
    </>
  );
}

// If a screen breaks, K can still get their data out.
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="page">
        <h1>Something went wrong</h1>
        <p>Your data is still on this phone. Save a backup, then open the app again.</p>
        <p className="hint">{this.state.error.message}</p>
        <div className="buttons">
          <button type="button" className="button primary" onClick={() => void exportNow()}>Save a backup</button>
          <button type="button" className="button" onClick={() => { location.hash = '#/'; location.reload(); }}>Open the app again</button>
        </div>
      </main>
    );
  }
}
