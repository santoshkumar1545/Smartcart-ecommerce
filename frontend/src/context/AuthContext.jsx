import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/client';
import { useAccessibility } from './AccessibilityContext';
import { useTheme } from './ThemeContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const { setTheme } = useTheme();
  const { setVoiceEnabled } = useAccessibility();

  const fetchProfile = useCallback(async () => {
    const token = localStorage.getItem('smartcart_access_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get('/users/me');
      setUser(data);
      if (data.theme_preference === 'dark' || data.theme_preference === 'light') {
        setTheme(data.theme_preference);
      }
      if (typeof data.voice_assist_enabled === 'boolean') {
        setVoiceEnabled(data.voice_assist_enabled);
        localStorage.setItem('smartcart_voice_assist', String(data.voice_assist_enabled));
      }
      return data;
    } catch {
      localStorage.removeItem('smartcart_access_token');
      localStorage.removeItem('smartcart_refresh_token');
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [setTheme, setVoiceEnabled]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const setSessionTokens = async (tokenResponse) => {
    localStorage.setItem('smartcart_access_token', tokenResponse.access_token);
    localStorage.setItem('smartcart_refresh_token', tokenResponse.refresh_token);
    const fullUser = await fetchProfile();
    return { ...tokenResponse, fullUser };
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    return setSessionTokens(data);
  };

  const login = async (payload) => {
    const { data } = await api.post('/auth/login', payload);
    return setSessionTokens(data);
  };

  const googleLogin = async (payload) => {
    const { data } = await api.post('/auth/google', payload);
    return setSessionTokens(data);
  };

  const logout = async () => {
    try {
      if (localStorage.getItem('smartcart_access_token')) {
        await api.post('/auth/logout');
      }
    } catch {
      // ignore logout network errors
    } finally {
      localStorage.removeItem('smartcart_access_token');
      localStorage.removeItem('smartcart_refresh_token');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        refreshUser: fetchProfile,
        register,
        login,
        googleLogin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
