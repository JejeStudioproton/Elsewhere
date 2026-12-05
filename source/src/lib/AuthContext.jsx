import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/supabaseClient';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [appPublicSettings] = useState(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsLoadingAuth(false);
      setAuthChecked(true);
      return undefined;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setAuthError({ type: 'unknown', message: error.message });
      const currentUser = data?.session?.user ?? null;
      setUser(currentUser);
      setIsAuthenticated(Boolean(currentUser));
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }).catch((error) => {
      if (!mounted) return;
      setAuthError({ type: 'unknown', message: error?.message || 'Could not load session' });
      setIsLoadingAuth(false);
      setAuthChecked(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      setIsAuthenticated(Boolean(currentUser));
      setIsLoadingAuth(false);
      setAuthChecked(true);
      setAuthError(null);
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const checkUserAuth = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setUser(null);
      setIsAuthenticated(false);
      setIsLoadingAuth(false);
      setAuthChecked(true);
      return null;
    }
    setIsLoadingAuth(true);
    const { data, error } = await supabase.auth.getUser();
    const currentUser = error ? null : data?.user ?? null;
    setUser(currentUser);
    setIsAuthenticated(Boolean(currentUser));
    setIsLoadingAuth(false);
    setAuthChecked(true);
    if (error && error.name !== 'AuthSessionMissingError') {
      setAuthError({ type: 'unknown', message: error.message });
    } else {
      setAuthError(null);
    }
    return currentUser;
  }, []);

  const logout = useCallback(async (shouldRedirect = true) => {
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setIsAuthenticated(false);
    setAuthChecked(true);
    if (shouldRedirect) window.location.assign(import.meta.env.BASE_URL + 'login');
  }, []);

  const navigateToLogin = useCallback(() => {
    const returnTo = window.location.pathname + window.location.search + window.location.hash;
    const base = import.meta.env.BASE_URL || '/';
    const target = base + 'login';
    window.location.assign(returnTo && returnTo !== base ? target + '?returnTo=' + encodeURIComponent(returnTo) : target);
  }, []);

  const checkAppState = useCallback(async () => {
    setIsLoadingPublicSettings(false);
    return checkUserAuth();
  }, [checkUserAuth]);

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings,
      authError,
      appPublicSettings,
      authChecked,
      isSupabaseConfigured,
      logout,
      navigateToLogin,
      checkUserAuth,
      checkAppState,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
