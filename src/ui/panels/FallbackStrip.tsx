import { useDecisionStore } from '../../store/useDecisionStore';

/** B'nin kural dosyası eksikse yedek kullanıldığını gösteren şerit (sessiz yedek yok). */
export default function FallbackStrip() {
  const fb = useDecisionStore((s) => s.fallbackUsed);
  const items = [...fb.rules, ...fb.params];
  if (items.length === 0) return null;
  return (
    <div className="rounded-lg border border-yonetici/35 bg-yonetici-soft px-3 py-1.5 text-xs text-yonetici">
      Yedek kurallar kullanılıyor: {items.join(', ')}. Kural dosyası (governance.rules.json) eksik ya da boş; değerler varsayılandan alındı.
    </div>
  );
}
