'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest, getStoredToken, setStoredToken } from '@/lib/api';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  tenantId: string;
}

export interface AuthTenant {
  id: string;
  name: string;
  slug: string;
  tagline?: string | null;
  primaryColor?: string;
  currency?: string;
  defaultLanguage?: string;
  simulationMode: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  tenant: AuthTenant | null;
  loading: boolean;
  refreshSession: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    storeName: string;
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    city?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tenant, setTenant] = useState<AuthTenant | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshSession = useCallback(async () => {
    try {
      const token = getStoredToken();
      if (!token) {
        // Still attempt cookie-based session check once
        const res = await apiRequest<{ user: AuthUser; tenant: AuthTenant }>('/auth/me');
        setUser(res.data.user);
        setTenant(res.data.tenant);
        return;
      }
      const res = await apiRequest<{ user: AuthUser; tenant: AuthTenant }>('/auth/me');
      setUser(res.data.user);
      setTenant(res.data.tenant);
    } catch {
      setUser(null);
      setTenant(null);
      setStoredToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: AuthUser; tenant: AuthTenant }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.data.token);
    setUser(res.data.user);
    setTenant(res.data.tenant);
  }, []);

  const register = useCallback(
    async (payload: {
      storeName: string;
      fullName: string;
      email: string;
      password: string;
      phone?: string;
      city?: string;
    }) => {
      const res = await apiRequest<{ token: string; user: AuthUser; tenant: AuthTenant }>(
        '/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      setStoredToken(res.data.token);
      setUser(res.data.user);
      setTenant(res.data.tenant);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout error
    }
    setStoredToken(null);
    setUser(null);
    setTenant(null);
    router.push('/login');
  }, [router]);

  return (
    <AuthContext.Provider value={{ user, tenant, loading, refreshSession, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
