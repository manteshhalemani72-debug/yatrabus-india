import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../api/client';

export type UserRole = 'PASSENGER' | 'ADMIN';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  gender: Gender | null;
  city: string | null;
  createdAt: string;
  updatedAt: string;
}

interface RegisterInput {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  gender?: Gender;
  city?: string;
}

interface UpdateProfileInput {
  fullName?: string;
  phone?: string;
  gender?: Gender | null;
  city?: string | null;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => void;
  updateProfile: (input: UpdateProfileInput) => Promise<User>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshUser = useCallback(async () => {
    const existing = getStoredToken();
    if (!existing) {
      setUser(null);
      setToken(null);
      setIsLoading(false);
      return;
    }

    try {
      const res = await apiRequest<{ success: true; data: { user: User } }>('/auth/me');
      setUser(res.data.user);
      setToken(existing);
    } catch {
      setStoredToken(null);
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{
      success: true;
      data: { token: string; user: User };
    }>('/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const res = await apiRequest<{
      success: true;
      data: { token: string; user: User };
    }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(input),
    });
    setStoredToken(res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const updateProfile = useCallback(async (input: UpdateProfileInput) => {
    const res = await apiRequest<{ success: true; data: { user: User } }>(
      '/auth/profile',
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, token, isLoading, login, register, logout, updateProfile, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
