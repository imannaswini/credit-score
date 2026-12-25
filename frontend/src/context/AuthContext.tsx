import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ApiEmployeePublic,
  AuthTokenResponse,
  EmployeeLoginPayload,
  getCurrentEmployeeProfile,
  isEligibleActiveEmployee,
  loginEmployee,
  logoutEmployee,
  refreshAuthSession,
  registerDefaultHeaderProvider,
  registerUnauthorizedRefreshHandler,
} from '../api';

const REFRESH_STORAGE_KEY = 'avenor_employee_refresh_token';

function readStoredRefreshToken(): string | null {
  try {
    return window.sessionStorage.getItem(REFRESH_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredRefreshToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(REFRESH_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(REFRESH_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or restricted-context failures cleanly.
  }
}

export interface AuthContextValue {
  employee: ApiEmployeePublic | null;
  isAuthenticated: boolean;
  isActiveEmployee: boolean;
  isInitializing: boolean;
  login: (payload: EmployeeLoginPayload) => Promise<ApiEmployeePublic>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  reloadProfile: () => Promise<ApiEmployeePublic | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [employee, setEmployee] = useState<ApiEmployeePublic | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(() =>
    Boolean(readStoredRefreshToken())
  );

  // Keep short-lived JWT access token purely in memory; never persist to browser storage.
  const accessTokenRef = useRef<string | null>(null);
  const refreshTokenRef = useRef<string | null>(readStoredRefreshToken());
  const inflightRefreshRef = useRef<Promise<boolean> | null>(null);

  const clearSessionState = useCallback(() => {
    accessTokenRef.current = null;
    refreshTokenRef.current = null;
    writeStoredRefreshToken(null);
    setEmployee(null);
  }, []);

  const applyTokenResponse = useCallback((tokens: AuthTokenResponse): ApiEmployeePublic => {
    accessTokenRef.current = tokens.access_token;
    refreshTokenRef.current = tokens.refresh_token;
    writeStoredRefreshToken(tokens.refresh_token);
    setEmployee(tokens.employee);
    return tokens.employee;
  }, []);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    if (inflightRefreshRef.current) {
      return inflightRefreshRef.current;
    }

    const activeRefreshToken = refreshTokenRef.current ?? readStoredRefreshToken();
    if (!activeRefreshToken) {
      clearSessionState();
      return false;
    }

    const refreshPromise = (async () => {
      try {
        const tokens = await refreshAuthSession(activeRefreshToken);
        applyTokenResponse(tokens);
        return true;
      } catch {
        clearSessionState();
        return false;
      } finally {
        inflightRefreshRef.current = null;
      }
    })();

    inflightRefreshRef.current = refreshPromise;
    return refreshPromise;
  }, [applyTokenResponse, clearSessionState]);

  useEffect(() => {
    registerDefaultHeaderProvider((): Record<string, string> => {
      if (!accessTokenRef.current) {
        return {};
      }
      return { Authorization: `Bearer ${accessTokenRef.current}` };
    });
    registerUnauthorizedRefreshHandler(refreshSession);

    return () => {
      registerDefaultHeaderProvider(null);
      registerUnauthorizedRefreshHandler(null);
    };
  }, [refreshSession]);

  useEffect(() => {
    let active = true;
    const storedRefresh = readStoredRefreshToken();
    if (!storedRefresh) {
      setIsInitializing(false);
      return;
    }

    (async () => {
      const ok = await refreshSession();
      if (ok && active) {
        try {
          const freshProfile = await getCurrentEmployeeProfile();
          if (active) {
            setEmployee(freshProfile);
          }
        } catch {
          if (active) {
            clearSessionState();
          }
        }
      }
      if (active) {
        setIsInitializing(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [clearSessionState, refreshSession]);

  const login = useCallback(
    async (payload: EmployeeLoginPayload): Promise<ApiEmployeePublic> => {
      const tokens = await loginEmployee(payload);
      return applyTokenResponse(tokens);
    },
    [applyTokenResponse]
  );

  const logout = useCallback(async (): Promise<void> => {
    const accessToken = accessTokenRef.current;
    const refreshToken = refreshTokenRef.current;
    clearSessionState();

    if (!accessToken && !refreshToken) {
      return;
    }

    try {
      await logoutEmployee({ accessToken, refreshToken });
    } catch {
      // Local credentials are already cleared even if backend network call fails.
    }
  }, [clearSessionState]);

  const reloadProfile = useCallback(async (): Promise<ApiEmployeePublic | null> => {
    if (!accessTokenRef.current) {
      const refreshed = await refreshSession();
      if (!refreshed) {
        return null;
      }
    }
    try {
      const profile = await getCurrentEmployeeProfile();
      setEmployee(profile);
      return profile;
    } catch {
      return null;
    }
  }, [refreshSession]);

  const isAuthenticated = Boolean(employee && accessTokenRef.current);
  const isActiveEmployee = Boolean(
    isAuthenticated && isEligibleActiveEmployee(employee)
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      employee,
      isAuthenticated,
      isActiveEmployee,
      isInitializing,
      login,
      logout,
      refreshSession,
      reloadProfile,
    }),
    [
      employee,
      isAuthenticated,
      isActiveEmployee,
      isInitializing,
      login,
      logout,
      refreshSession,
      reloadProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
