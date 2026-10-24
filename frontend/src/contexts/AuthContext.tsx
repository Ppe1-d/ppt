import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { api, type AuthUser } from '@/lib/api';
import { registerTheme } from '@shared/lib/themes';

interface AuthContextType {
  isAuthenticated: boolean | null;
  user: AuthUser | null;
  login: (token: string, user: AuthUser) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(() =>
    localStorage.getItem('token') ? null : false,
  );
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    api.auth
      .me()
      .then((result) => {
        setUser(result.user);
        setIsAuthenticated(true);
        return api.templates.listThemes().then((templates) => {
          templates.filter((item) => item.enabled).forEach((item) => registerTheme(item.theme));
        });
      })
      .catch(() => {
        localStorage.removeItem('token');
        setUser(null);
        setIsAuthenticated(false);
      });
  }, []);

  const login = (token: string, nextUser: AuthUser) => {
    localStorage.setItem('token', token);
    setUser(nextUser);
    setIsAuthenticated(true);
    api.templates
      .listThemes()
      .then((templates) => templates.filter((item) => item.enabled).forEach((item) => registerTheme(item.theme)))
      .catch(() => undefined);
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
    setIsAuthenticated(false);
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated, user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
