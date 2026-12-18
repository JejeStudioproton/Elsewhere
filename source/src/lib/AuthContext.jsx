import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/supabaseClient';

const AuthContext = createContext(null);

const getErrorMessage = (error, fallback) =>
  typeof error?.message === 'string' && error.message.trim()
    ? error.message
    : fallback;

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
    const applySession = (session) => {
      if (!mounted) return;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      setIsAuthenticated(Boolean(currentUser));
      setIsLoadingAuth(false);
      setAuthChecked(true);
      setAuthError(null);
    };

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!mounted) return;
        applySession(data?.session);
        if (error) {
          setAuthError({ type: 'unknown', message: getErrorMessage(error, 'Could not load session') });
        }
      })
      .catch((error) => {
        if (!mounted) return;
        setUser(null);
        setIsAuthenticated(false);
        setAuthError({ type: 'unknown', message: getErrorMessage(error, 'Could not load session') });
        setIsLoadingAuth(false);
        setAuthChecked(true);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session);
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
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error && error.name !== 'AuthSessionMissingError') {
        setAuthError({ type: 'unknown', message: getErrorMessage(error, 'Could not verify session') });
      } else {
        setAuthError(null);
      }

      const currentUser = error ? null : data?.user ?? null;
      setUser(currentUser);
      setIsAuthenticated(Boolean(currentUser));
      return currentUser;
    } catch (error) {
      setUser(null);
      setIsAuthenticated(false);
      setAuthError({ type: 'unknown', message: getErrorMessage(error, 'Could not verify session') });
      return null;
    } finally {
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }
  }, []);

  const logout = useCallback(async (shouldRedirect = true) => {
    try {
      if (supabase) {
        const { error } = await supabase.auth.signOut();
        if (error) {
          setAuthError({ type: 'unknown', message: getErrorMessage(error, 'Could not sign out cleanly') });
        } else {
          setAuthError(null);
        }
      }
    } catch (error) {
      setAuthError({ type: 'unknown', message: getErrorMessage(error, 'Could not sign out cleanly') });
    } finally {
      setUser(null);
      setIsAuthenticated(false);
      setAuthChecked(true);
      setIsLoadingAuth(false);
      if (shouldRedirect) {
        const base = import.meta.env.BASE_URL || '/';
        window.location.assign(base + 'login');
      }
    }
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
