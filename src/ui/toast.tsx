import { useEffect, useState } from 'react';

type Toast = { id: number; text: string; kind: 'info' | 'error' | 'success' };
const listeners = new Set<(t: Toast) => void>();
let n = 0;

export function toast(text: string, kind: Toast['kind'] = 'info') {
  const t = { id: ++n, text, kind };
  listeners.forEach((l) => l(t));
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const l = (t: Toast) => {
      setItems((s) => [...s, t]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== t.id)), 4200);
    };
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => <div key={t.id} className={`toast toast-${t.kind}`}>{t.text}</div>)}
    </div>
  );
}
