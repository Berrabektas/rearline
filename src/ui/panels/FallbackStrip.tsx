import { useDecisionStore } from '../../store/useDecisionStore';

/** B'nin kural dosyası eksikse yedek kullanıldığını gösteren küçük sarı şerit (sessiz yedek yok). */
export default function FallbackStrip() {
  const fb = useDecisionStore((s) => s.fallbackUsed);
  const items = [...fb.rules, ...fb.params];
  if (items.length === 0) return null;
  return (
    <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-1 text-[11px] text-amber-200">
      Yedek kurallar kullanılıyor: {items.join(', ')}. Kural dosyası (governance.rules.json) eksik ya da boş; değerler varsayılandan alındı.
    </div>
  );
}
