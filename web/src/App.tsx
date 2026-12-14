import { useState } from 'react';
import { Layout, NavTab } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DashboardPage } from './pages/DashboardPage';
import { ItemMasterPage } from './pages/ItemMasterPage';
import { LoginPage } from './pages/LoginPage';
import { OrganisationPage } from './pages/OrganisationPage';

<<<<<<< HEAD
const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

export default function App() {
  const [health, setHealth] = useState("checking...");

  useEffect(() => {
    fetch(`${API_URL}/api/v1/health`)
      .then(async (r) => {
        const text = await r.text();
        setHealth(r.ok ? text : `API error ${r.status}: ${text}`);
      })
      .catch(() => setHealth("API unreachable"));
  }, []);
=======
function AppContent() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('overview');

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>
        Loading StockRoom...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }
>>>>>>> origin/main

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab}>
      {activeTab === 'overview' && <DashboardPage onNavigate={setActiveTab} />}
      {activeTab === 'items' && <ItemMasterPage />}
      {activeTab === 'organisation' && <OrganisationPage />}
    </Layout>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
