import { useState } from 'react';
import Navbar from './components/Navbar';
import Login from './Login';
import Dashboard from './Dashboard';
import POS from './POS';
import Inventory from './Inventory';
import Reports from './Reports';
import Invoices from './Invoices';
import Analytics from './Analytics';
import Settings from './Settings';

const PAGES = {
  dashboard: Dashboard,
  pos: POS,
  inventory: Inventory,
  reports: Reports,
  invoices: Invoices,
  analytics: Analytics,
  settings: Settings,
};

const AUTH_STORAGE_KEY = 'retailsuite_auth_user';

function readStoredUser() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function App() {
  const [user, setUser] = useState(readStoredUser);
  const [activePage, setActivePage] = useState('dashboard');
  const [menuOpen, setMenuOpen] = useState(false);

  function handleAuthSuccess(authenticatedUser) {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authenticatedUser));
    setUser(authenticatedUser);
  }

  function handleLogout() {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setUser(null);
    setActivePage('dashboard');
  }

  function handleNavigate(page) {
    setActivePage(page);
    setMenuOpen(false);
  }

  if (!user) {
    return <Login onAuthSuccess={handleAuthSuccess} />;
  }

  const ActivePageComponent = PAGES[activePage];

  return (
    <div className="w-full min-h-screen bg-slate-50 notranslate" translate="no">
      <Navbar
        activePage={activePage}
        onNavigate={handleNavigate}
        menuOpen={menuOpen}
        setMenuOpen={setMenuOpen}
        user={user}
        onLogout={handleLogout}
      />

      <ActivePageComponent user={user} onNavigate={handleNavigate} />
    </div>
  );
}

export default App;
