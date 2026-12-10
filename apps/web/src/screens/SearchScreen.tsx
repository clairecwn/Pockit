import { useEffect, useMemo, useState } from "react";
import { Icon } from "../components/icons";
import { VoiceInput } from "../components/VoiceInput";
import { listScans } from "../lib/db";
import { cachedBuys } from "../lib/buys";

interface Props {
  voice: boolean;
  busy: boolean;
  onSearch: (text: string) => void;
  onManual: () => void;
  onClose: () => void;
}

/** Full-screen search: type or say it, with your recent checks and popular Japan buys as one-tap suggestions. */
export function SearchScreen({ voice, busy, onSearch, onManual, onClose }: Props) {
  const [text, setText] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const popular = useMemo(() => cachedBuys().map((b) => `${b.brand} ${b.name}`), []);
  useEffect(() => {
    listScans().then((s) => {
      const names = s.map((x) => { const g = x.userCorrectedGuess ?? x.guess; return [g.brand, g.name].filter(Boolean).join(" "); }).filter(Boolean);
      setRecent([...new Set(names)].slice(0, 5));
    }).catch(() => undefined);
  }, []);

  const q = text.trim().toLowerCase();
  const matches = q ? [...new Set([...recent, ...popular])].filter((n) => n.toLowerCase().includes(q)).slice(0, 6) : [];
  const go = (t: string) => { if (t.trim() && !busy) onSearch(t.trim()); };

  return (
    <div className="screen search" style={{ zIndex: 36 }}>
      <form className="searchbar" onSubmit={(e) => { e.preventDefault(); go(text); }}>
        <span className="ic">{Icon.search}</span>
        <input autoFocus={!voice} enterKeyHint="search" placeholder="Brand and product" value={text} onChange={(e) => setText(e.target.value)} aria-label="Product" autoComplete="off" />
        <VoiceInput lang="en-US" onText={(t) => { setText(t); go(t); }} compact autoStart={voice} />
        <button type="button" className="cancel" onClick={onClose}>Cancel</button>
      </form>
      {busy && <p className="progress" role="status">Looking it up</p>}

      {q ? (
        <ul className="sugg">
          <li><button onClick={() => go(text)}>{Icon.search}<span>Search <b>{text.trim()}</b></span></button></li>
          {matches.map((m) => <li key={m}><button onClick={() => go(m)}>{Icon.search}<span>{m}</span></button></li>)}
        </ul>
      ) : (
        <>
          {recent.length > 0 && (
            <>
              <h2 className="label">Recent</h2>
              <ul className="sugg">{recent.map((m) => <li key={m}><button onClick={() => go(m)}>{Icon.clock}<span>{m}</span></button></li>)}</ul>
            </>
          )}
          {popular.length > 0 && (
            <>
              <h2 className="label">Cheaper in Japan right now</h2>
              <ul className="sugg">{popular.slice(0, 6).map((m) => <li key={m}><button onClick={() => go(m)}>{Icon.tag}<span>{m}</span></button></li>)}</ul>
            </>
          )}
          <p className="tip">Try a brand and product, like “Biore UV Aqua Rich” or “Sony WF-1000XM5”. Shade or size helps.</p>
          <button className="textlink" onClick={onManual}>No name? Just compare two prices</button>
        </>
      )}
    </div>
  );
}
