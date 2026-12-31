#!/usr/bin/env python3
"""Apply reviewed technical specs (from Ficha Completa + Quatro Rodas/Carros na Web)
to src/data/cards.json and write scripts/verified_specs.json for traceability.
"""
import json

raw = json.load(open('scripts/ficha_completa_raw.json'))
data = json.load(open('src/data/cards.json'))
by_id = {c['id']: c for c in data['cards']}

# Manual overrides where Ficha Completa is incomplete or superseded by period tests:
# 1B: Quatro Rodas comparative measured 111.7 km/h and 33.61 s (FC 105 km/h / 45 s outlier).
# 5B: Monza SL/E 1.8 1986 (alcool) from Ficha Completa monza-sl-e-1-8-1986.
# 5C: Uno 1.5R from Carros na Web (85 cv, 181 km/h, 10.5 s, 10.6 km/l rod., peso via 10.1 kg/cv).
# 7D: BR-800 from Quatro Rodas (dez/1988 road test) + manual do veículo (30 cv líquidos).
MANUAL = {
    '1B': {
        'name': 'VW Fusca 1300', 'version': '1.3', 'year': 1970,
        'values': {'potencia': 46, 'vmax': 112, 'zeroa100': 33.6, 'consumo': 12, 'peso': 780},
        'source': 'Quatro Rodas (comparativo VW 1300 L) / Carros na Web',
        'sourceUrl': 'https://quatrorodas.abril.com.br/materia/comparativo-fusca-x-fiat-147-x-brasilia-x-chevette',
    },
    '5B': {
        'name': 'Chevrolet Monza SL/E', 'version': '1.8 álcool', 'year': 1986,
        'values': {'potencia': 95, 'vmax': 157, 'zeroa100': 13.1, 'consumo': 11.0, 'peso': 1075},
        'source': 'Ficha Completa (Monza SL/E 1.8 1986, álcool)',
        'sourceUrl': 'https://www.fichacompleta.com.br/carros/chevrolet/monza-sl-e-1-8-1986',
    },
    '5C': {
        'name': 'Fiat Uno 1.5R', 'version': '1.5', 'year': 1987,
        'values': {'potencia': 85, 'vmax': 181, 'zeroa100': 10.5, 'consumo': 10.6, 'peso': 859},
        'source': 'Carros na Web (Uno 1.5R 1987)',
        'sourceUrl': 'https://www.carrosnaweb.com.br/fichadetalhe.asp?codigo=18864',
    },
    '7D': {
        'name': 'Gurgel BR-800', 'version': '0.8', 'year': 1988,
        'values': {'potencia': 30, 'vmax': 107, 'zeroa100': 43.5, 'consumo': 18.6, 'peso': 650},
        'source': 'Quatro Rodas (teste dez/1988) / manual Gurgel (30 cv)',
        'sourceUrl': 'https://quatrorodas.abril.com.br/noticias/grandes-brasileiros-gurgel-br-800',
    },
}

# Metadata overrides for cards whose exact FC version differs in trim/fuel/year.
META = {
    '1C': ('Fiat 147 L', '1.05', 1976),
    '2A': ('Ford Maverick GT', '4.9 V8', 1974),
    '2D': ('VW Variant II', '1.6', 1978),
    '3B': ('Ford Corcel LDO', '1.6', 1979),
    '4A': ('Chevrolet Opala Diplomata', '4.1 álcool', 1985),
    '4B': ('VW Gol S', '1.6 álcool', 1982),
    '4C': ('Ford Del Rey Ouro', '1.6 álcool', 1982),
    '4D': ('VW Voyage S', '1.6 álcool', 1983),
    '5A': ('Ford Escort XR3', '1.6 álcool', 1988),
    '5D': ('VW Parati GLS', '1.8', 1988),
    '6B': ('Chevrolet Kadett GS', '2.0 álcool', 1989),
    '6C': ('VW Santana GLS', '2.0', 1989),
    '6D': ('Chevrolet Caravan Diplomata', '4.1 álcool', 1988),
    '7B': ('Ford Verona GLX', '1.8', 1990),
    '7C': ('Chevrolet Monza 500 EF', 'Classic SE 2.0', 1990),
    '8A': ('VW Passat GTS Pointer', '1.8 álcool', 1984),
    '8B': ('Fiat Elba CSL', '1.5', 1989),
    '8C': ('Ford Pampa L 4x4', '1.6 4x4', 1989),
    '8D': ('VW Fusca 1600', '1.6 álcool', 1986),
}

verified_out = {'method': 'Consumo rodoviário da versão/ano-modelo indicado (gasolina G ou álcool A, conforme versão).', 'cards': {}}

for c in data['cards']:
    cid = c['id']
    if cid in MANUAL:
        m = MANUAL[cid]
        vals = dict(m['values'])
        vals['consumo'] = round(100.0 / vals['consumo'], 1)  # km/l rodoviário -> L/100 km
        c.update(name=m['name'], version=m['version'], year=m['year'], values=vals, source=m['source'], sourceUrl=m['sourceUrl'])
    else:
        r = raw[cid]
        assert r.get('found'), f'missing FC data for {cid}'
        fuel_tag = 'álcool' if r['fuel'] == 'Álcool' else ''
        name, version, year = META.get(cid, (c['name'], c['version'], c['year']))
        if fuel_tag and 'álcool' not in version:
            version = f'{version} {fuel_tag}'
        c['name'] = name
        c['version'] = version
        c['year'] = year
        c['values'] = {
            'potencia': int(round(r['potencia'])) if float(r['potencia']).is_integer() else r['potencia'],
            'vmax': int(round(r['vmax'])),
            'zeroa100': round(r['zeroa100'], 1),
            'consumo': round(100.0 / r['consumo'], 1),  # km/l rodoviário -> L/100 km
            'peso': int(round(r['peso'])),
        }
        c['source'] = f"Ficha Completa ({r['fuel'].lower()}, consumo rod.)"
        c['sourceUrl'] = r['url']
    verified_out['cards'][cid] = {
        'name': c['name'], 'version': c['version'], 'year': c['year'],
        'values': c['values'], 'source': c['source'], 'sourceUrl': c['sourceUrl'],
    }

data['meta']['consumoUnit'] = 'L/100km'
data['meta']['note'] = 'Valores por versão/ano-modelo conferidos em fontes públicas (Ficha Completa, Carros na Web, Quatro Rodas). Consumo rodoviário em L/100 km (menor vence); peso em kg (menor vence). Versões a álcool marcadas na versão.'
data['meta']['version'] = '0.2.0'
data['meta']['sources'] = sorted({c['sourceUrl'] for c in data['cards']})

with open('src/data/cards.json', 'w') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
with open('scripts/verified_specs.json', 'w') as f:
    json.dump(verified_out, f, ensure_ascii=False, indent=2)
print('Applied verified specs to all 32 cards.')
