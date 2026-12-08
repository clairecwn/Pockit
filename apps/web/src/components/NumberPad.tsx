const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"] as const;

export function NumberPad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const press = (k: (typeof KEYS)[number]) => {
    if (k === "back") return onChange(value.slice(0, -1));
    if (k === ".") return value.includes(".") ? undefined : onChange((value || "0") + ".");
    if (value.replace(".", "").length >= 12) return;
    onChange(value === "0" ? k : value + k);
  };
  return (
    <div className="pad" role="group" aria-label="Number pad">
      {KEYS.map((k) => (
        <button key={k} onClick={() => press(k)} aria-label={k === "back" ? "Delete last digit" : k === "." ? "Decimal point" : k}>
          {k === "back" ? "⌫" : k}
        </button>
      ))}
    </div>
  );
}
