import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { ManagementUser } from "@shared/types";
import { api, getToken, setToken } from "./api";

type AuthState = {
  user: ManagementUser | null;
  status: "loading" | "anonymous" | "authenticated";
  login: (username: string, password: string) => Promise<ManagementUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ManagementUser | null>(null);
  const [status, setStatus] = useState<"loading" | "anonymous" | "authenticated">("loading");

  const refresh = useCallback(async () => {
    try {
      const me = await api<ManagementUser>("/api/v1/management/me");
      setUser(me);
      setStatus("authenticated");
    } catch {
      setToken(null);
      setUser(null);
      setStatus("anonymous");
    }
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setStatus("anonymous");
      return;
    }
    void refresh();
  }, [refresh]);

  const login = useCallback(async (username: string, password: string) => {
    const response = await api<{ token: string; user: ManagementUser }>(
      "/api/v1/management/login",
      { method: "POST", body: { username, password }, auth: false },
    );
    setToken(response.token);
    setUser(response.user);
    setStatus("authenticated");
    return response.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/api/v1/management/logout", { method: "POST" });
    } catch {
      /* session may already be gone */
    }
    setToken(null);
    setUser(null);
    setStatus("anonymous");
  }, []);

  const value = useMemo(
    () => ({ user, status, login, logout, refresh }),
    [user, status, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
