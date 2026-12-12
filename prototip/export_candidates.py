"""
Prototipin aday listesini (candidates()) ve portfoy sonucunu (optimize()) JSON olarak disa aktarir.
TS motoru src/engine/__tests__/candidates.golden.test.ts ile bu dosyayla birebir karsilastirilir.

Calistirma:  npm run prototip:export
Cikti:       src/engine/__tests__/fixtures/prototype-candidates.json

Prototip dosyasi DEGISTIRILMEZ; yalnizca import edilir.
"""
import copy, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import s1_karar_motoru_prototip as P  # noqa: E402

data_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'src', 'data', 'senaryo-1-tedarik-verisi.json')
out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', 'src', 'engine', '__tests__', 'fixtures', 'prototype-candidates.json')

D = json.load(open(data_path, encoding='utf-8'))

scenarios = [('BASLANGIC', {})]
for t in D['stress_test_presets']:
    scenarios.append((t['id'], t['changes']))
# Ek kontrol durumlari (paket verisi degismez, yalnizca kopyaya uygulanir)
scenarios.append(('JURI-ORNEK', {  # otonom esigi %20 dusuk + onerilen tedarikci 3 gun gec
    'governance_rules.auto_approve_budget_limit': 40000,
    'SUP-04.lead_time_days': 6,
}))
scenarios.append(('ONDALIK', {  # ondalikli tuketim ve teslim suresi: ceil ve 0,25 adim kenarlari
    'CMP-102.daily_consumption': 10.5,
    'CMP-104.daily_consumption': 8.3,
    'SUP-03.lead_time_days': 4.5,
}))

for b in (0, 400000, 450000, 500000, 550000):  # ek butce egrisi + uc durum (butce 0)
    scenarios.append((f'BUTCE-{b}', {'governance_rules.total_emergency_budget_usd': b}))

out = {'_not': 'Otomatik uretildi: npm run prototip:export. Elle duzenleme.', 'scenarios': []}
for name, changes in scenarios:
    d = copy.deepcopy(D)
    for k, v in changes.items():
        P.set_param(d, k, v)
    comps = []
    for c in d['components']:
        cands = P.candidates(d, c)
        comps.append({
            'component_id': c['id'],
            'need_bridge': cands[0]['need_bridge'],
            'need_full': cands[0]['need_full'],
            'candidates': [{
                'label': o['label'],
                'lines': [[s['id'], q] for s, q in o['lines']],
                'cost': o['cost'],
                'so': o['so'],
                'pen': o['pen'],
                'risk': o['risk'],
            } for o in cands],
        })
    (obj, combo, cost), pb, enforce = P.optimize(d)
    portfolio = {
        'chosen': [o['label'] for o in combo],
        'cost': cost,
        'penalty': obj - cost,
        'protection_budget': pb,
        'enforced': enforce,
    }
    out['scenarios'].append({'name': name, 'changes': changes, 'components': comps, 'portfolio': portfolio})

os.makedirs(os.path.dirname(out_path), exist_ok=True)
with open(out_path, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print(f'{out_path} yazildi: {len(out["scenarios"])} senaryo')
