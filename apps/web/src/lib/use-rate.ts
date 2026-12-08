import { useEffect, useState } from "react";
import { useApp } from "./app-context";
import { getRate, type RateResult } from "./fx";

/** JPY -> home currency rate: live if reachable, else last cached. `loading` until first answer. */
export function useRate(): { result: RateResult | null; loading: boolean } {
  const { api, settings, online } = useApp();
  const [state, setState] = useState<{ result: RateResult | null; loading: boolean }>({ result: null, loading: true });
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    getRate(api, "JPY", settings.homeCurrency).then((result) => live && setState({ result, loading: false }));
    return () => {
      live = false;
    };
  }, [api, settings.homeCurrency, online]);
  return state;
}
