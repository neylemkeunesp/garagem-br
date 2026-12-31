#!/usr/bin/env python3
"""Fetch reference specs from Ficha Completa sequentially with polite rate limiting.

Saves raw parsed pages incrementally to scripts/ficha_completa_raw.json for review
before applying to src/data/cards.json.
"""
import json
import os
import re
import sys
import time
import urllib.request

BASE = 'https://www.fichacompleta.com.br/carros/'
CACHE_PATH = 'scripts/ficha_completa_raw.json'

CANDIDATES = {
    '1A': ['chevrolet/chevette-1-4-1973'],
    '1B': ['volkswagen/fusca-1300-1970'],
    '1C': ['fiat/147-l-1-050-1976'],
    '1D': ['dodge/charger-r-t-5-2-v8-1971'],
    '2A': ['ford/maverick-gt-4-9-v8-1974'],
    '2B': ['volkswagen/brasilia-1-6-1973'],
    '2C': ['chevrolet/opala-coupe-ss-4-1-1976'],
    '2D': ['volkswagen/variant-ii-1-6-1977', 'volkswagen/variant-ii-1-6-1978', 'volkswagen/variant-ii-1-6-1980'],
    '3A': ['puma/gte-1-6-1976'],
    '3B': ['ford/corcel-1-6-1978', 'ford/corcel-gt-1-6-1978', 'ford/corcel-ldo-1-6-1979'],
    '3C': ['volkswagen/passat-ts-1-6-1976'],
    '3D': ['fiat/147-rallye-1-3-1979'],
    '4A': ['chevrolet/opala-diplomata-4-1-1985'],
    '4B': ['volkswagen/gol-s-1-6-1982'],
    '4C': ['ford/del-rey-ouro-1-6-1982'],
    '4D': ['volkswagen/voyage-s-1-6-1983'],
    '5A': ['ford/escort-xr3-1-6-1984-gasolina', 'ford/escort-xr3-1-6-1988'],
    '5B': ['chevrolet/monza-1-8-1986'],
    '5C': ['fiat/uno-1-5-r-1987'],
    '5D': ['volkswagen/parati-gls-1-8-1988'],
    '6A': ['volkswagen/gol-gti-2-0-1989'],
    '6B': ['chevrolet/kadett-gs-2-0-1989'],
    '6C': ['volkswagen/santana-gls-2-0-1989'],
    '6D': ['chevrolet/caravan-diplomata-4-1-1988'],
    '7A': ['fiat/uno-mille-1-0-1990'],
    '7B': ['ford/verona-glx-1-8-1990'],
    '7C': ['chevrolet/monza-classic-se-500-ef-2-0-1990'],
    '7D': ['gurgel/br-800-0-8-1988'],
    '8A': ['volkswagen/passat-gts-pointer-1-8-1984'],
    '8B': ['fiat/elba-csl-1-5-1989'],
    '8C': ['ford/pampa-l-1-6-4x4-1990', 'ford/pampa-l-1-6-4x4-1989', 'ford/pampa-l-1-6-4x4-1991'],
    '8D': ['volkswagen/fusca-1600-1986'],
}

LABEL_RE = re.compile(r'<span class="ent-spec-label">(.*?)</span>\s*<span class="ent-spec-value">(.*?)</span>', re.S)
INFO_RE = re.compile(r'<span class="[^"]*">(Ano|Combustível|Configuração)</span>\s*<span[^>]*>(.*?)</span>', re.S)
TITLE_RE = re.compile(r'<title>(.*?)</title>', re.S)


def num(text):
    m = re.search(r'(\d+(?:[.,]\d+)?)', text)
    if not m:
        return None
    return float(m.group(1).replace(',', '.'))


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.read().decode('utf-8', errors='replace'), r.geturl()


def parse_html(html, final_url):
    specs = {k.strip(): v.strip() for k, v in LABEL_RE.findall(html)}
    info = {k.strip(): re.sub('<[^>]+>', '', v).strip() for k, v in INFO_RE.findall(html)}
    pot_raw = specs.get('Potência máxima', '')
    peso = num(specs.get('Peso', ''))
    ratio_pp = num(specs.get('Peso/potência', ''))
    pot_spec = num(specs.get('Potência específica', ''))
    cc = num(specs.get('Cilindrada', ''))
    pot = num(pot_raw)
    # Cross-check implausible values (typos like 'o6 cv' or '924 cv') against
    # weight/power ratio and specific power × displacement.
    estimates = []
    if peso and ratio_pp and 4 < ratio_pp < 25:
        estimates.append(peso / ratio_pp)
    if pot_spec and cc and 20 < pot_spec < 120 and cc > 700:
        estimates.append(pot_spec * cc / 1000.0)
    if estimates and pot is not None:
        avg = sum(estimates) / len(estimates)
        if abs(pot - avg) / avg > 0.08:
            pot = round(avg)
    consumo = None
    consumo_label = None
    for key in ('Rodoviário (G)', 'Rodoviário (A)', 'Rodoviário'):
        if key in specs:
            consumo = num(specs[key])
            consumo_label = key
            break
    if not consumo:
        for k, v in specs.items():
            if k.startswith('Rodoviário'):
                consumo = num(v)
                consumo_label = k
                break
    return {
        'found': True,
        'url': final_url,
        'title': TITLE_RE.search(html).group(1).strip() if TITLE_RE.search(html) else '',
        'fuel': info.get('Combustível', ''),
        'potencia': pot,
        'vmax': num(specs.get('Velocidade máxima', '')),
        'zeroa100': num(specs.get('Aceleração 0-100 km/h', '')),
        'consumo': consumo,
        'consumo_basis': consumo_label,
        'peso': peso,
        'raw': specs,
    }


def fetch_candidates(slugs):
    for slug in slugs:
        url = BASE + slug
        for attempt in range(5):
            try:
                html, final_url = get(url)
                time.sleep(2.6)
                res = parse_html(html, final_url)
                if 'Potência máxima' not in res['raw'] or not res['peso']:
                    break  # 404 soft page or unexpected layout -> try next slug
                res['slug'] = slug
                return res
            except urllib.error.HTTPError as e:
                if e.code == 429:
                    wait = 15 * (attempt + 1)
                    print(f'  429 rate limit on {slug}; sleeping {wait}s...', flush=True)
                    time.sleep(wait)
                    continue
                break  # 404 etc -> next slug
            except Exception as e:
                time.sleep(5)
                break
        time.sleep(2.5)
    return {'found': False, 'tried': slugs}


def main():
    out = json.load(open(CACHE_PATH)) if os.path.exists(CACHE_PATH) else {}
    # Refetch cards that failed before
    force = set(sys.argv[1:])
    todo = {
        k: v for k, v in CANDIDATES.items()
        if k in force or not (out.get(k) and out[k].get('found'))
    }
    print(f'Fetching {len(todo)} remaining cards sequentially...', flush=True)
    for cid, slugs in todo.items():
        res = fetch_candidates(slugs)
        out[cid] = res
        with open(CACHE_PATH, 'w') as f:
            json.dump(out, f, ensure_ascii=False, indent=2)
        if res.get('found'):
            print(f"{cid}: OK {res['slug']} | {res['fuel']} | cv={res['potencia']} vmax={res['vmax']} 0-100={res['zeroa100']} km/l={res['consumo']}({res['consumo_basis']}) kg={res['peso']}", flush=True)
        else:
            print(f'{cid}: NOT FOUND', flush=True)


if __name__ == '__main__':
    main()
