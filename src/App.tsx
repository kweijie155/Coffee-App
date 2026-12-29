import { Component, useState, type CSSProperties, type ErrorInfo, type ReactNode } from 'react';
import { HashRouter, NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { DataProvider, useData } from './app/data';
import { setupLeft } from './app/setup';
import { Basket } from './screens/Basket';
import { BagForm } from './screens/BagForm';
import { Beans } from './screens/Beans';
import { Coffee } from './screens/Coffee';
import { DialIn } from './screens/DialIn';
import { BrewDetails } from './screens/BrewDetails';
import { BrewForm } from './screens/BrewForm';
import { BrewTimer } from './screens/BrewTimer';
import { ClaudeSetup } from './screens/ClaudeSetup';
import { EXPORT_FAILED, exportNow } from './screens/exportNow';
import { History } from './screens/History';
import { Month } from './screens/Month';
import { Places } from './screens/Places';
import { Recipes } from './screens/Recipes';
import { Settings } from './screens/Settings';
import { Setup } from './screens/Setup';
import { ShotDetails } from './screens/ShotDetails';
import { ShotForm } from './screens/ShotForm';
import { TasteCheck } from './screens/TasteCheck';
import { Timer } from './screens/Timer';
import { Upkeep } from './screens/Upkeep';
import { Banner, Technical, useWay } from './ui/bits';
import { Icon, type IconName } from './ui/Icon';
import { landed } from './ui/opening';
import { ScreenChange } from './ui/ScreenChange';

const TABS: [string, string, IconName][] = [['/', 'Dial in', 'dial'], ['/bags', 'Beans', 'bags'], ['/history', 'History', 'history'], ['/settings', 'Settings', 'settings']];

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
      <DataProvider after={landed}>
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
              <Route index element={<DialIn />} />
              <Route path="/bags" element={<Beans />} />
              <Route path="/bags/new" element={<BagForm />} />
              <Route path="/bags/places" element={<Places />} />
              <Route path="/bags/:id" element={<Coffee />} />
              <Route path="/bags/:id/edit" element={<BagForm />} />
              <Route path="/bags/:id/recipes" element={<Recipes />} />
              <Route path="/shots/:id" element={<ShotDetails />} />
              <Route path="/brews/:id" element={<BrewDetails />} />
              <Route path="/history" element={<History />} />
              <Route path="/history/:month" element={<Month />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/basket" element={<Basket />} />
              <Route path="/settings/taste" element={<TasteCheck />} />
              <Route path="/settings/upkeep" element={<Upkeep />} />
              <Route path="/settings/claude" element={<ClaudeSetup />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </HashRouter>
      </DataProvider>
    </ErrorBoundary>
  );
}

// Recipes need to know the gear, so setup comes first. What K entered before is
// kept, and questions it answers are skipped.
function NeedsSetup({ children }: { children: ReactNode }) {
  const { settings } = useData();
  return setupLeft(settings).length > 0 ? <Navigate to="/setup" replace /> : children;
}

function Tabs({ update }: { update: ReactNode }) {
  const { pathname } = useLocation();
  const now = TABS.findIndex(([to]) => (to === '/' ? pathname === to : pathname.startsWith(to)));
  const [at, setAt] = useState(Math.max(0, now));
  if (now >= 0 && now !== at) setAt(now); // on a shot's page, the tab K came from stays lit
  const way = useWay(at);
  return (
    <>
      {update}
      <Outlet />
      <nav className="tabs" aria-label="Main">
        <i className="tab-pill" data-way={way} style={{ '--at': at } as CSSProperties} />
        {TABS.map(([to, label, icon], i) => <NavLink key={to} to={to} end={to === '/'} className={i === at ? 'active' : ''}><Icon name={icon} />{label}</NavLink>)}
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
        <p>This screen could not be shown. Opening the app again may fix it, and deletes nothing. If it keeps happening, save a backup.</p>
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
