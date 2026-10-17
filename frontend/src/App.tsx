import { HashRouter, Routes, Route } from 'react-router-dom';
import Index from './pages/Index';
import ProjectsPage from './pages/ProjectsPage';
import NotFound from './pages/NotFound';

const App = () => (
  <HashRouter>
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/projects" element={<ProjectsPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  </HashRouter>
);

export default App;
