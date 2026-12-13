"""
AUTODEFENSE Senaryo 1 - Karar motoru referans prototipi (Python)

Amac: Claude Code ile yazilacak TypeScript motorunun "altin referansi".
TS motoru ayni girdilerde ayni sonuclari uretmeli (golden test).

Calistirma:  python s1_karar_motoru_prototip.py veriler/senaryo-1-tedarik-verisi.json

Model varsayimlari (sunumda ve Yontem penceresinde acikca yazilir):
  - Planlama ufku H = target_coverage_days (14 gun).
  - Kopru ihtiyaci = gunluk_tuketim * T - mevcut_stok, T = min(gecikmeli sevkiyatin yeni ETA'si, H).
    Tam ihtiyac = kopru + guvenlik stogu. Ara seviyeler: koprunun %50 ve %75'i.
  - Rota riski r: olasilik r ile teslim suresi iki katina cikar (iki durumlu risk modeli).
    Beklenen stok tukenme gunu E[SO], siparis satirlarinin tum gecikme kombinasyonlari uzerinden hesaplanir.
  - Ceza = E[SO] * daily_stockout_penalty_usd.
  - Portfoy: her bilesenden bir aday plan secilir; amac min(toplam maliyet + beklenen ceza),
    kisit: toplam maliyet <= total_emergency_budget_usd. Tam sayim (kesin optimum).
  - Yetki seviyesi (YBS yetki matrisi, kural ID'leri ile):
      R-01 Satir tutari <= auto limit VE rota riski <= 0.25            -> OTONOM
      R-02 Satir tutari <= manager limit                               -> YONETICI
      R-03 Satir tutari > manager limit                                -> KRIZ MASASI
      R-04 KRITIK bilesende E[SO] >= 1 gun veya karsilanmayan ihtiyac   -> KRIZ MASASI
      R-05 Portfoy maliyeti butceyi asiyor / kritik koruma icin butce yetmiyor -> KRIZ MASASI (ek butce talebi)
      R-08 onemi YUKSEK bilesende E[SO] >= 1 gun                       -> yoneticiye BILDIRIM (onay istemez)
      R-09 Bolunmus siparisin TOPLAMI > auto limit                     -> satirlar en az YONETICI
      R-10 Bolunmus siparisin TOPLAMI > manager limit                  -> satirlar KRIZ MASASI
"""
import json, copy, itertools, sys, math

STEP = 0.25


def set_param(d, path, val):
    p = path.split('.')
    if p[0].startswith('CMP'):
        [x for x in d['components'] if x['id'] == p[0]][0][p[1]] = val
    elif p[0].startswith('SUP'):
        o = [x for x in d['suppliers'] if x['id'] == p[0]][0]
        for k in p[1:-1]:
            o = o[k]
        o[p[-1]] = val
    else:
        d[p[0]][p[1]] = val


def simulate(c, lines, delay_factor, H):
    """Gunluk (0.25 gun adimli) stok simulasyonu. Donus: stok tukenme gunu."""
    s, dd, so = c['current_stock'], c['daily_consumption'], 0.0
    arrivals = {}
    it = c['in_transit_delayed']
    if it:
        arrivals[it['revised_eta_days']] = arrivals.get(it['revised_eta_days'], 0) + it['quantity']
    for sup, q in lines:
        t = sup['lead_time_days'] * delay_factor[sup['id']]
        arrivals[t] = arrivals.get(t, 0) + q
    t = 0.0
    while t < H - 1e-9:
        for k in list(arrivals):
            if t <= k < t + STEP:
                s += arrivals.pop(k)
        use = dd * STEP
        if s >= use:
            s -= use
        else:
            so += (use - s) / dd
            s = 0
        t += STEP
    return so


def expected_stockout(c, lines, H):
    if not lines:
        return simulate(c, [], {}, H)
    total = 0.0
    for flags in itertools.product([0, 1], repeat=len(lines)):
        p, dmap = 1.0, {}
        for (sup, q), f in zip(lines, flags):
            r = sup['route_disruption_risk']
            p *= r if f else 1 - r
            dmap[sup['id']] = 2 if f else 1
        total += p * simulate(c, lines, dmap, H)
    return total


def candidates(d, c):
    H = c['target_coverage_days']
    it = c['in_transit_delayed']
    T = min(it['revised_eta_days'], H) if it else H
    bridge = max(0, math.ceil(c['daily_consumption'] * T - c['current_stock'] - 1e-9))
    full = max(0, math.ceil(c['daily_consumption'] * T + c['safety_stock'] - c['current_stock'] - 1e-9))
    sups = [s for s in d['suppliers'] if s['status'] == 'ACTIVE' and c['id'] in s['capabilities']]
    strategies = {
        'HIZLI': lambda s: (s['lead_time_days'], s['capabilities'][c['id']]['unit_cost']),
        'EKONOMIK': lambda s: (s['capabilities'][c['id']]['unit_cost'], s['lead_time_days']),
        'GUVENLI': lambda s: (s['route_disruption_risk'], s['lead_time_days']),
    }
    levels = (('K50', math.ceil(bridge * .5)), ('K75', math.ceil(bridge * .75)), ('KOPRU', bridge), ('TAM', full))
    raw = [dict(label='SIPARIS YOK', lines=[])]
    for qn, Q in levels:
        if Q <= 0:
            continue
        for sn, key in strategies.items():
            rem, lines = Q, []
            for s in sorted(sups, key=key):
                q = min(rem, s['capabilities'][c['id']]['max_capacity'])
                if q > 0:
                    lines.append((s, q))
                    rem -= q
                if rem == 0:
                    break
            if rem == 0:
                raw.append(dict(label=f'{sn}-{qn}', lines=lines))
    out, seen = [], set()
    for o in raw:
        key = tuple((s['id'], q) for s, q in o['lines'])
        if key in seen:
            continue
        seen.add(key)
        cost = sum(q * s['capabilities'][c['id']]['unit_cost'] + s['fixed_shipping_cost_usd'] for s, q in o['lines'])
        so = expected_stockout(c, o['lines'], H)
        o.update(cost=cost, so=so, pen=so * c['daily_stockout_penalty_usd'],  # yuvarlama yok: yalnizca ekranda
                 risk=max([s['route_disruption_risk'] for s, q in o['lines']] or [0]),
                 need_bridge=bridge, need_full=full)
        out.append(o)
    return out


CRIT_MAX_SO = 1.0  # governance.rules.json -> critical_max_expected_stockout_days


def is_protected(d, combo):
    return all(o['so'] < CRIT_MAX_SO for c, o in zip(d['components'], combo) if c['criticality_level'] == 'CRITICAL')


def protection_budget(C, d):
    """Kritik bilesenlerin hepsini koruyan (E[SO] < 1) en ucuz planin maliyeti."""
    best = None
    for combo in itertools.product(*C):
        if is_protected(d, combo):
            cost = sum(o['cost'] for o in combo)
            if best is None or cost < best:
                best = cost
    return best


def optimize(d):
    """Politika: koruma butceye sigiyorsa kritik koruma zorunlu kisittir (R-04).
    Sigmiyorsa butce icinde min(maliyet + ceza) secilir ve R-05 ek butce talebi uretilir."""
    B = d['governance_rules']['total_emergency_budget_usd']
    C = [candidates(d, c) for c in d['components']]
    pb = protection_budget(C, d)
    enforce = pb is not None and pb <= B
    best = None
    for combo in itertools.product(*C):
        cost = sum(o['cost'] for o in combo)
        if cost > B:
            continue
        if enforce and not is_protected(d, combo):
            continue
        obj = cost + sum(o['pen'] for o in combo)
        if best is None or obj < best[0]:
            best = (obj, combo, cost)
    return best, pb, enforce


def ref_price(d, c):
    return min(s['capabilities'][c['id']]['unit_cost'] for s in d['suppliers']
               if s['status'] == 'ACTIVE' and c['id'] in s['capabilities'])


def line_level(g, line_cost, risk, deviation_pct, crisis_risk=0.55):
    if (line_cost <= g['auto_approve_budget_limit'] and risk <= g['max_acceptable_risk_for_auto']
            and deviation_pct <= g['max_budget_overrun_percent_for_auto']):
        return 'OTONOM', 'R-01'
    if line_cost <= g['manager_approve_budget_limit'] and risk <= crisis_risk:
        return 'YONETICI', 'R-02'
    return 'KRIZ MASASI', 'R-03'


def split_total_rule(g, total, levels):
    """Bolunmus siparis: toplam limiti asiyor ve en az bir satir daha dusuk seviyedeyse kural kimligi (R-10, R-09) doner."""
    rank = {'OTONOM': 0, 'YONETICI': 1, 'KRIZ MASASI': 2}
    if len(levels) < 2:
        return None
    if total > g['manager_approve_budget_limit'] and min(rank[x] for x in levels) < 2:
        return 'R-10', 'KRIZ MASASI'
    if total > g['auto_approve_budget_limit'] and min(rank[x] for x in levels) < 1:
        return 'R-09', 'YONETICI'
    return None


def report(d, name):
    g = d['governance_rules']
    (obj, combo, cost), pb, enforce = optimize(d)
    print(f'\n== {name} | maliyet {cost:,} $ | beklenen ceza {obj - cost:,} $ | butce {g["total_emergency_budget_usd"]:,} $ | koruma butcesi {(f"{pb:,} $" if pb is not None else "MUMKUN DEGIL")} | ' + ('kritik koruma ZORUNLU' if enforce else 'R-05 EK BUTCE TALEBI'))
    for c, o in zip(d['components'], combo):
        dos = c['current_stock'] / c['daily_consumption']
        status = 'KRITIK' if dos <= g['critical_days_of_supply_threshold'] else (
            'UYARI' if dos <= g['warning_days_of_supply_threshold'] else 'NORMAL')
        print(f"  {c['id']} DOS {dos:4.1f} {status:6} | {o['label']:14} | E[SO] {o['so']:5} gun | ceza {o['pen']:>9,} $")
        levels, total = [], 0
        for s, q in o['lines']:
            lc = q * s['capabilities'][c['id']]['unit_cost'] + s['fixed_shipping_cost_usd']
            dev = 100 * (s['capabilities'][c['id']]['unit_cost'] / ref_price(d, c) - 1)
            lvl, rule = line_level(g, lc, s['route_disruption_risk'], dev)
            print(f"      satir {s['id']} x{q:<4} {lc:>9,} $  risk {s['route_disruption_risk']:.2f} sapma %{dev:4.1f} -> {lvl} ({rule})")
            levels.append(lvl); total += lc
        if c['criticality_level'] == 'CRITICAL' and o['so'] >= 1:
            print('      ! R-04 KRITIK bilesende beklenen stok tukenmesi -> KRIZ MASASI')
        elif split_total_rule(g, total, levels):
            rid, lv = split_total_rule(g, total, levels)
            print(f'      ! {rid} bolunmus siparisin toplami {total:,} $ -> {lv}')
        if c['criticality_level'] == 'HIGH' and o['so'] >= 1:
            print('      i R-08 onemi YUKSEK bilesen stoksuz kaliyor -> yoneticiye BILDIRIM')


if __name__ == '__main__':
    path = sys.argv[1] if len(sys.argv) > 1 else 'senaryo-1-tedarik-verisi.json'
    D = json.load(open(path, encoding='utf-8'))
    report(copy.deepcopy(D), 'BASLANGIC')
    for t in D['stress_test_presets']:
        d = copy.deepcopy(D)
        for k, v in t['changes'].items():
            set_param(d, k, v)
        report(d, t['id'] + ' ' + t['name'])
    for b in (400000, 450000, 500000, 550000):
        d = copy.deepcopy(D)
        d['governance_rules']['total_emergency_budget_usd'] = b
        report(d, f'Ek butce senaryosu {b:,} $')
