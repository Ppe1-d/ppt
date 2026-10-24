import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import Index from './pages/Index';
import ProjectsPage from './pages/ProjectsPage';
import NotFound from './pages/NotFound';
import LoginPage from './pages/LoginPage';
import AdminTemplatesPage from './pages/AdminTemplatesPage';
import { useAuth } from '@/contexts/AuthContext';

function RequireAuth({ children, adminOnly }: { children: ReactNode; adminOnly?: boolean }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (isAuthenticated === null) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-[#64748B]">正在验证登录状态…</div>;
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (adminOnly && user?.role !== 'admin') {
    return <div className="flex min-h-screen items-center justify-center text-sm text-[#EF4444]">需要管理员权限</div>;
  }
  return <>{children}</>;
}

const App = () => (
  <HashRouter>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<RequireAuth><Index /></RequireAuth>} />
      <Route path="/projects" element={<RequireAuth><ProjectsPage /></RequireAuth>} />
      <Route path="/admin/templates" element={<RequireAuth adminOnly><AdminTemplatesPage /></RequireAuth>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  </HashRouter>
);

export default App;
