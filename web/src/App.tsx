import { useState } from 'react';
import { Layout, NavTab } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CountsPage } from './pages/CountsPage';
import { DashboardPage } from './pages/DashboardPage';
import { ItemMasterPage } from './pages/ItemMasterPage';
import { LoginPage } from './pages/LoginPage';
import { OrganisationPage } from './pages/OrganisationPage';
import { RecallsPage } from './pages/RecallsPage';
import { ReceivingPage } from './pages/ReceivingPage';
import { StockPage } from './pages/StockPage';
import { TransfersPage } from './pages/TransfersPage';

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
      {activeTab === 'stock' && <StockPage />}
      {activeTab === 'receiving' && <ReceivingPage />}
      {activeTab === 'transfers' && <TransfersPage />}
      {activeTab === 'counts' && <CountsPage />}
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
