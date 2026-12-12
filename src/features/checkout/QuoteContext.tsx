import { createContext, useContext, type ReactNode } from 'react';
import { useQuote } from './useQuote';

type QuoteState = ReturnType<typeof useQuote>;
const Ctx = createContext<QuoteState | null>(null);

/** One live quote per configurator, shared by header, summary and checkout. */
export function QuoteProvider({ children }: { children: ReactNode }) {
  const q = useQuote();
  return <Ctx.Provider value={q}>{children}</Ctx.Provider>;
}

export function useLiveQuote() {
  const q = useContext(Ctx);
  if (!q) throw new Error('QuoteProvider missing');
  return q;
}
