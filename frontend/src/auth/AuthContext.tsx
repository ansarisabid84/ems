import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { api, clearTokens, getTokens, setTokens, themeStorageKey } from "../api/client";
import { Me } from "../api/types";

interface AuthState {
  user: Me | null;
  loading: boolean;
  login: (schoolId: number, identifier: string, password: string) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
  theme: "light" | "dark";
  toggleTheme: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem(themeStorageKey);
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(themeStorageKey, theme);
  }, [theme]);

  // Apply the institution's brand colour across the whole UI
  const accent = user?.school?.accent_color;
  useEffect(() => {
    const root = document.documentElement.style;
    if (accent && /^#[0-9a-fA-F]{6}$/.test(accent)) {
      root.setProperty("--accent", theme === "dark" ? `color-mix(in srgb, ${accent} 68%, white)` : accent);
      root.setProperty("--accent-2", `color-mix(in srgb, ${accent} 55%, #8b5cf6)`);
      root.setProperty("--accent-soft", `color-mix(in srgb, ${accent} 16%, transparent)`);
    } else {
      ["--accent", "--accent-2", "--accent-soft"].forEach((k) => root.removeProperty(k));
    }
  }, [accent, theme]);

  const refreshMe = useCallback(async () => {
    const me = await api<Me>("/api/auth/me/");
    setUser(me);
  }, []);

  useEffect(() => {
    const { access } = getTokens();
    if (!access) {
      setLoading(false);
      return;
    }
    refreshMe()
      .catch(() => clearTokens())
      .finally(() => setLoading(false));
  }, [refreshMe]);

  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener("ems:logout", onLogout);
    return () => window.removeEventListener("ems:logout", onLogout);
  }, []);

  const login = useCallback(
    async (schoolId: number, identifier: string, password: string) => {
      const data = await api<{ access: string; refresh: string; user: Me }>(
        "/api/auth/login/",
        { method: "POST", auth: false, body: { school: schoolId, identifier, password } }
      );
      setTokens(data.access, data.refresh);
      setUser(data.user);
    },
    []
  );

  const logout = useCallback(() => {
    clearTokens();
    setUser(null);
  }, []);

  const toggleTheme = useCallback(
    () => setTheme((t) => (t === "light" ? "dark" : "light")),
    []
  );

  return (
    <AuthContext.Provider
      value={{ user, loading, login, logout, refreshMe, theme, toggleTheme }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
