import { useState } from "react";
import { TabBar, type TabId } from "./components/TabBar";
import { ScanScreen } from "./screens/ScanScreen";
import { ConverterScreen } from "./screens/ConverterScreen";
import { TranslateScreen } from "./screens/TranslateScreen";
import { DealsScreen } from "./screens/DealsScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { useApp } from "./lib/app-context";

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
      <main className="screen" id={`panel-${tab}`} aria-label={tab}>
        {tab === "scan" && <ScanScreen />}
        {tab === "convert" && <ConverterScreen />}
        {tab === "translate" && <TranslateScreen />}
        {tab === "deals" && <DealsScreen />}
        {tab === "settings" && <SettingsScreen />}
      </main>
      <TabBar current={tab} onChange={setTab} />
    </div>
  );
}
