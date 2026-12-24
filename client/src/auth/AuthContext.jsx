import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  getCurrentUser,
  googleLoginAccount,
  loginAccount,
  logoutAccount,
  registerAccount,
} from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [initializationError, setInitializationError] = useState('');

  const refreshUser = useCallback(async (signal) => {
    try {
      const currentUser = await getCurrentUser(signal);
      setUser(currentUser);
      setInitializationError('');
    } catch (error) {
      if (signal?.aborted) return;
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        setUser(null);
        setInitializationError('');
      } else {
        setInitializationError('We could not verify your session. Check your connection and try again.');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refreshUser(controller.signal);
    return () => controller.abort();
  }, [refreshUser]);

  const login = useCallback(async (credentials) => {
    const authenticatedUser = await loginAccount(credentials);
    setUser(authenticatedUser);
    setInitializationError('');
    return authenticatedUser;
  }, []);

  const loginWithGoogle = useCallback(async (credentials) => {
    const result = await googleLoginAccount(credentials);
    if (result.user) setUser(result.user);
    setInitializationError('');
    return result;
  }, []);

  const register = useCallback(async (details) => {
    const result = await registerAccount(details);
    setUser(result.user || null);
    setInitializationError('');
    return result;
  }, []);

  const logout = useCallback(async () => {
    await logoutAccount();
    setUser(null);
    setInitializationError('');
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    initializationError,
    login,
    loginWithGoogle,
    register,
    logout,
    refreshUser,
  }), [user, loading, initializationError, login, loginWithGoogle, register, logout, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}
