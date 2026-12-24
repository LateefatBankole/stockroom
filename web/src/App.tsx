import { useState } from 'react';
import { Layout, NavTab } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DashboardPage } from './pages/DashboardPage';
import { ItemMasterPage } from './pages/ItemMasterPage';
import { LoginPage } from './pages/LoginPage';
import { OrganisationPage } from './pages/OrganisationPage';
import { RecallsPage } from './pages/RecallsPage';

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

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab}>
      {activeTab === 'overview' && <DashboardPage onNavigate={setActiveTab} />}
      {activeTab === 'items' && <ItemMasterPage />}
      {activeTab === 'recalls' && <RecallsPage />}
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
