import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createApi, type Api } from "./api";
import { loadSettings, resolveApiUrl, saveSettings, type Settings } from "./settings";

interface AppState {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  api: Api;
  online: boolean;
}

const Ctx = createContext<AppState | null>(null);

function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(loadSettings);
  const online = useOnline();
  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);
  const baseUrl = resolveApiUrl(settings);
  const api = useMemo(() => createApi({ baseUrl }), [baseUrl]);
  const value = useMemo(() => ({ settings, update, api, online }), [settings, update, api, online]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}
