import React from 'react';
import Sidebar from './components/Sidebar';
import Upload from './pages/Upload';
import Dashboard from './pages/Dashboard';
import Trends from './pages/Trends';
import RootCause from './pages/RootCause';
import Explorer from './pages/Explorer';
import useStore from './store/useStore';

function App() {
  const currentStep = useStore(state => state.currentStep);

  const renderContent = () => {
    switch (currentStep) {
      case 'Upload': return <Upload />;
      case 'Dashboard': return <Dashboard />;
      case 'Trends': return <Trends />;
      case 'Root Cause': return <RootCause />;
      case 'Explorer': return <Explorer />;
      default: return <Upload />;
    }
  };

  return (
    <div className="flex h-screen w-full bg-navy text-slate-200 overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto overflow-x-hidden p-8">
        {renderContent()}
      </main>
    </div>
  );
}

export default App;
