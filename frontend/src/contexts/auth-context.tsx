'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { getCurrentUser, fetchAuthSession, signIn, signOut, AuthUser } from 'aws-amplify/auth';

export type UserRole = 'admin' | 'driver' | 'viewer';

export interface UserContext {
  userId: string;
  email: string;
  name: string;
  roles: UserRole[];
  agentId?: string;
}

interface AuthContextType {
  user: UserContext | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string>;
  hasRole: (roles: UserRole[]) => boolean;
  isAdmin: () => boolean;
  isDriver: () => boolean;
  isViewer: () => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserContext | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Small delay to ensure Amplify is fully configured
    const timer = setTimeout(() => {
      checkUser();
    }, 100);

    return () => clearTimeout(timer);
  }, []);

  const checkUser = async () => {
    try {
      const currentUser = await getCurrentUser();
      const session = await fetchAuthSession();

      // Extract user info from tokens
      const idToken = session.tokens?.idToken;
      if (idToken) {
        const payload = idToken.payload;

        // Extract roles from Cognito groups
        const cognitoGroups = (payload['cognito:groups'] as string[]) || [];
        const roles: UserRole[] = [];

        if (cognitoGroups.includes('admin')) roles.push('admin');
        if (cognitoGroups.includes('driver')) roles.push('driver');
        if (cognitoGroups.includes('viewer')) roles.push('viewer');

        setUser({
          userId: payload.sub as string,
          email: payload.email as string,
          name: (payload.name as string) || (payload.email as string),
          roles,
          agentId: (payload['custom:agentId'] as string) || undefined,
        });
      }
    } catch (error) {
      // Silently handle unauthenticated state
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (email: string, password: string) => {
    try {
      await signIn({
        username: email,
        password,
        options: {
          authFlowType: 'USER_PASSWORD_AUTH'
        }
      });
      await checkUser();
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  };

  const logout = async () => {
    try {
      await signOut();
      setUser(null);
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  };

  const getIdToken = async (): Promise<string> => {
    const session = await fetchAuthSession();
    return session.tokens?.idToken?.toString() || '';
  };

  const hasRole = (roles: UserRole[]): boolean => {
    if (!user) return false;
    return user.roles.some((role) => roles.includes(role));
  };

  const isAdmin = (): boolean => hasRole(['admin']);
  const isDriver = (): boolean => hasRole(['driver']);
  const isViewer = (): boolean => hasRole(['viewer']);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        getIdToken,
        hasRole,
        isAdmin,
        isDriver,
        isViewer,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
