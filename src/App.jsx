import { useState, useEffect, lazy, Suspense } from 'react';
import { useAuth } from './context/AuthContext.jsx';
import Login from './pages/Login.jsx';
import Layout from './components/Layout.jsx';
import Dashboard    from './pages/Dashboard.jsx';
// Chargées à la demande : Motion, Radix et dnd-kit ne pèsent que sur ces pages
const Portefeuille  = lazy(() => import('./pages/Portefeuille.jsx'));
const Diligences    = lazy(() => import('./pages/Diligences.jsx'));
import Partenariats from './pages/Partenariats.jsx';
import Audiences    from './pages/Audiences.jsx';
import SuiviEval    from './pages/SuiviEval.jsx';
import Equipe       from './pages/Equipe.jsx';
import Calendrier   from './pages/Calendrier.jsx';
import Administration from './pages/Administration.jsx';
import AccountModal from './components/AccountModal.jsx';
import { dashboardApi } from './api.js';
import { hasPerm, ADMIN_PERMS } from './permissions.js';
import { Spinner } from './components/UI.jsx';
import { T } from './theme.js';

const VIEWS = {
  dashboard: Dashboard, portefeuille: Portefeuille,
  diligences: Diligences, partenariats: Partenariats,
  audiences: Audiences, se: SuiviEval,
  equipe: Equipe,
  calendrier: Calendrier,
  admin: Administration,
};

export default function App() {
  const { user, loading } = useAuth();
  const [view, setView]   = useState('dashboard');
  const [alerts, setAlerts] = useState(null);

  useEffect(() => {
    if (!user) return;
    dashboardApi.alerts().then(setAlerts).catch(() => {});
    const t = setInterval(() => dashboardApi.alerts().then(setAlerts).catch(() => {}), 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [user]);

  if (loading) return (
    <div style={{ minHeight: '100vh', background: T.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center' }}>
        <Spinner size={40} />
        <p style={{ fontFamily: 'DM Sans', color: T.textDim, marginTop: 16, fontSize: 13 }}>Chargement…</p>
      </div>
    </div>
  );

  if (!user) return <Login />;

  const V = (view === 'admin' && !hasPerm(user, ...ADMIN_PERMS)) ? Dashboard : (VIEWS[view] || Dashboard);
  return (
    <Layout view={view} setView={setView} alerts={alerts}>
      <Suspense fallback={<div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}><Spinner size={36} /></div>}>
        <V />
      </Suspense>
      {user.must_change_password
        ? <AccountModal open forced="password" onClose={() => window.location.reload()} />
        : user.mfa_setup_required
          ? <AccountModal open forced="mfa" onClose={() => window.location.reload()} />
          : null}
    </Layout>
  );
}
