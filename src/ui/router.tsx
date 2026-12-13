/**
 * Küçük adres (hash) yönlendirici: #/stok/CMP-101?durum=kritik
 * Ek bağımlılık yok. Filtreler adres sorgusunda tutulduğu için geri dönünce korunur.
 */
import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react';

export interface Route { path: string; seg: string[]; query: URLSearchParams }

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/';
  const [p, q = ''] = raw.split('?');
  const path = p.startsWith('/') ? p : `/${p}`;
  return { path, seg: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q) };
}

const getHash = () => (typeof window === 'undefined' ? '#/' : window.location.hash || '#/');
const subscribe = (f: () => void) => {
  window.addEventListener('hashchange', f);
  return () => window.removeEventListener('hashchange', f);
};

/** Sunucu tarafı çizimde (testler) geçerli adres; tarayıcıda kullanılmaz */
let serverHash = '#/';
export const setServerHash = (hash: string) => { serverHash = hash; };

export function useRoute(): Route {
  return parseHash(useSyncExternalStore(subscribe, getHash, () => serverHash));
}

export function navigate(to: string, replace = false): void {
  const before = parseHash(getHash()).path;
  if (replace) window.location.replace(`#${to}`);
  else window.location.hash = to;
  if (parseHash(`#${to}`).path !== before) window.scrollTo(0, 0);
}

/** Yalnızca sorguyu değiştirir (filtre, sekme); sayfa geçmişine yeni kayıt eklemez */
export function setQuery(patch: Record<string, string | null>, push = false): void {
  const r = parseHash(getHash());
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) r.query.delete(k); else r.query.set(k, v);
  }
  const q = r.query.toString();
  navigate(q ? `${r.path}?${q}` : r.path, !push);
}

export const back = (fallback: string) => (window.history.length > 1 ? window.history.back() : navigate(fallback));

export function Link({ to, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={`#${to}`} {...rest} onClick={(e) => { rest.onClick?.(e); if (!e.defaultPrevented && !e.metaKey && !e.ctrlKey) window.scrollTo(0, 0); }} />;
}
