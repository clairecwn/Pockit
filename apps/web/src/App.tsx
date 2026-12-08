import { lazy, Suspense, useState } from "react";
import { TabBar, type TabId } from "./components/TabBar";
import { ScanScreen } from "./screens/ScanScreen";
import { ConverterScreen } from "./screens/ConverterScreen";
import { DealsScreen } from "./screens/DealsScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { useApp } from "./lib/app-context";

const TranslateScreen = lazy(() => import("./screens/TranslateScreen").then((m) => ({ default: m.TranslateScreen })));

export function App() {
  const [tab, setTab] = useState<TabId>("scan");
  const { online } = useApp();
  return (
    <div className="app">
      {!online && (
        <div className="banner" role="status" style={{ margin: "calc(var(--safe-t) + 8px) 16px 0" }}>
          Offline. Typing prices and converting still work.
        </div>
      )}
      <main className="screen">
        {tab === "scan" && <ScanScreen />}
        {tab === "convert" && <ConverterScreen />}
        {tab === "translate" && (
          <Suspense fallback={<p className="muted" role="status">Loading...</p>}>
            <TranslateScreen />
          </Suspense>
        )}
        {tab === "deals" && <DealsScreen />}
        {tab === "settings" && <SettingsScreen />}
      </main>
      <TabBar current={tab} onChange={setTab} />
    </div>
  );
}
