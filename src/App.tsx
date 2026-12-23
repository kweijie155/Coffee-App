import { Component, useLayoutEffect, useRef, type ErrorInfo, type ReactNode } from 'react';
import { HashRouter, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigationType } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { DataProvider, useData } from './app/data';
import { moveBetween, takeBackTap } from './app/move';
import { scrollArea } from './app/scroll';
import { setupLeft } from './app/setup';
import { Basket } from './screens/Basket';
import { BagDetails, Bags } from './screens/Bags';
import { BagForm } from './screens/BagForm';
import { BrewDetails } from './screens/BrewDetails';
import { BrewForm } from './screens/BrewForm';
import { BrewTimer } from './screens/BrewTimer';
import { EXPORT_FAILED, exportNow } from './screens/exportNow';
import { History } from './screens/History';
import { Settings } from './screens/Settings';
import { Setup } from './screens/Setup';
import { ShotDetails } from './screens/ShotDetails';
import { ShotForm } from './screens/ShotForm';
import { TasteCheck } from './screens/TasteCheck';
import { Timer } from './screens/Timer';
import { Today } from './screens/Today';
import { Banner, Technical } from './ui/bits';
import { Icon, type IconName } from './ui/Icon';

const TABS: [string, string, IconName][] = [['/', 'Today', 'today'], ['/bags', 'Bags', 'bags'], ['/history', 'History', 'history'], ['/settings', 'Settings', 'settings']];

// GitHub Pages can't send every address to index.html, so the page address
// lives after a "#", as in /#/bags.
export function App() {
  // Called here, not on one screen, so the app is saved for offline use from the
  // first screen K sees, setup included.
  const { needRefresh: [waiting], updateServiceWorker } = useRegisterSW();
  const update = waiting && (
    <div className="page update">
      <Banner><span>A new version is ready.</span><button type="button" className="button small" onClick={() => void updateServiceWorker(true)}>Update</button></Banner>
    </div>
  );
  return (
    <ErrorBoundary>
      <DataProvider>
        <HashRouter>
          <ScreenChange />
          <Routes>
            <Route path="/setup" element={<>{update}<Setup /></>} />
            <Route path="/timer" element={<NeedsSetup><Timer /></NeedsSetup>} />
            <Route path="/brew" element={<NeedsSetup><BrewTimer /></NeedsSetup>} />
            {/* No tab bar while logging: it sat right under Save shot. */}
            <Route path="/shots/new" element={<NeedsSetup><ShotForm /></NeedsSetup>} />
            <Route path="/shots/:id/edit" element={<NeedsSetup><ShotForm /></NeedsSetup>} />
            <Route path="/brews/new" element={<NeedsSetup><BrewForm /></NeedsSetup>} />
            <Route path="/brews/:id/edit" element={<NeedsSetup><BrewForm /></NeedsSetup>} />
            <Route element={<NeedsSetup><Tabs update={update} /></NeedsSetup>}>
              <Route index element={<Today />} />
              <Route path="/bags" element={<Bags />} />
              <Route path="/bags/new" element={<BagForm />} />
              <Route path="/bags/:id" element={<BagDetails />} />
              <Route path="/bags/:id/edit" element={<BagForm />} />
              <Route path="/shots/:id" element={<ShotDetails />} />
              <Route path="/brews/:id" element={<BrewDetails />} />
              <Route path="/history" element={<History />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/basket" element={<Basket />} />
              <Route path="/settings/taste" element={<TasteCheck />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </HashRouter>
      </DataProvider>
    </ErrorBoundary>
  );
}

// A new screen starts at its top, and going back finds a long list where it was
// left. It also slides in, from the side it belongs to (styles.css).
function ScreenChange() {
  const { pathname, key } = useLocation();
  const how = useNavigationType();
  const last = useRef<string | null>(null);
  const places = useRef(new Map<string, number>()); // how far each visit was scrolled
  useLayoutEffect(() => {
    const area = scrollArea();
    area.scrollTop = how === 'POP' ? (places.current.get(key) ?? 0) : 0;
    const keep = () => places.current.set(key, area.scrollTop);
    area.addEventListener('scroll', keep, { passive: true });
    return () => area.removeEventListener('scroll', keep);
  }, [key, how]);
  useLayoutEffect(() => {
    if (last.current === pathname) return;
    const tapped = takeBackTap();
    document.documentElement.dataset.move = moveBetween(last.current, pathname, how === 'POP' && !tapped);
    last.current = pathname;
  }, [pathname, how]);
  return null;
}

// Recipes need to know the gear, so setup comes first. What K entered before is
// kept, and questions it answers are skipped.
function NeedsSetup({ children }: { children: ReactNode }) {
  const { settings } = useData();
  return setupLeft(settings).length > 0 ? <Navigate to="/setup" replace /> : children;
}

function Tabs({ update }: { update: ReactNode }) {
  return (
    <>
      {update}
      <Outlet />
      <nav className="tabs" aria-label="Main">
        {TABS.map(([to, label, icon]) => <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} />{label}</NavLink>)}
      </nav>
    </>
  );
}

// If a screen breaks, K can start it again, or try to get the data out. It can't
// know what broke, so it makes no promise about the data.
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null; exported: string | null }> {
  state = { error: null as Error | null, exported: null as string | null };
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
        <p>This screen could not be shown. Opening the app again usually helps, and doesn't delete anything. If it happens again, save a backup first.</p>
        <div className="buttons">
          <button type="button" className="button primary" onClick={() => { location.hash = '#/'; location.reload(); }}>Open the app again</button>
          <button type="button" className="button" onClick={() => void exportNow().then((r) => this.setState({ exported: { saved: 'Backup saved.', cancelled: 'Backup cancelled.', failed: EXPORT_FAILED }[r] }))}>Save a backup</button>
        </div>
        {this.state.exported && <p role="status">{this.state.exported}</p>}
        <Technical error={this.state.error} />
      </main>
    );
  }
}
