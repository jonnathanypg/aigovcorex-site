"""
Valida seeds/cmci/cmci_params_v1.json contra la especificación oficial CMCI 2026.
- dims suman 100 (30/10/10/25/5/5/10/5), global 100±0.05, 33 indicadores.
- 4 rangos (VERDE/AMARILLO/NARANJA/ROJO), 3 prioridades, 5 pisos (P-1..P-5).
- protection_indicators = I7.1, I7.2, I7.3, I7.5 (I7.4 excluido).
- NSE INEC: 25 preguntas, 6 dimensiones suman 1000 pts, estratos A/B/C+/C-/D.
- Líneas de pobreza INEC dic-2025: LP=92.40, LPE=52.07.
- country EC presente.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from services.scoring.params_store import validate

PARAMS_PATH = os.path.join(
    os.path.dirname(__file__), '..', 'seeds', 'cmci', 'cmci_params_v1.json'
)


def load_params():
    with open(os.path.normpath(PARAMS_PATH), encoding='utf-8') as f:
        return json.load(f)


def test_validate_seed():
    p = load_params()
    assert validate(p) is True


def test_dims_suman_100():
    p = load_params()
    dims = {d['code']: d['weight'] for d in p['vulnerability']['dimensions']}
    assert sum(dims.values()) == 100
    assert dims == {'D1': 30, 'D2': 10, 'D3': 10, 'D4': 25, 'D5': 5, 'D6': 5, 'D7': 10, 'D8': 5}


def test_global_100():
    p = load_params()
    total = sum(i['weight_global'] for i in p['vulnerability']['indicators'])
    assert abs(total - 100) <= 0.05, f'global suma {total}'


def test_33_indicadores():
    p = load_params()
    inds = p['vulnerability']['indicators']
    assert len(inds) == 33, f'{len(inds)} indicadores'


def test_rangos_prios_pisos_y_umbrales():
    p = load_params()
    v = p['vulnerability']
    assert len(v['ranges']) == 4
    assert [r['semaphore'] for r in v['ranges']] == ['VERDE', 'AMARILLO', 'NARANJA', 'ROJO']
    assert len(v['priorities']) == 3
    assert len(v['floors']) == 5
    assert v['protection_indicators'] == ['I7.1', 'I7.2', 'I7.3', 'I7.5']
    for k in ('LineaPobreza', 'LineaPobrezaExtrema', 'RatioLP_200', 'RatioLP_150', 'RatioLP_100',
              'SaldoPctOptimo', 'SaldoPctDeficitModerado', 'DepT_2', 'DepT_3', 'DepT_4', 'DepT_5',
              'NnaT_2', 'NnaT_3', 'NnaT_4', 'HacT_2', 'HacT_3', 'D4Prio1Pct'):
        assert k in v['thresholds'], f'falta umbral {k}'
    assert v['thresholds']['LineaPobreza'] == 92.4
    assert v['thresholds']['LineaPobrezaExtrema'] == 52.07


def test_socio_nse_25_preguntas_y_pobreza():
    p = load_params()
    s = p['socioeconomic']
    assert len(s['nse_questions']) == 25
    assert sum(d['max_score'] for d in s['nse_dimensions']) == 1000
    assert [st['stratum'] for st in s['nse_strata']] == ['A', 'B', 'C+', 'C-', 'D']
    assert s['poverty_lines']['linea_pobreza'] == 92.4
    assert s['poverty_lines']['linea_pobreza_extrema'] == 52.07


def test_country_EC():
    p = load_params()
    isos = [c['country_iso'] for c in p['country_configs']]
    assert 'EC' in isos, 'falta country EC'
    ec = next(c for c in p['country_configs'] if c['country_iso'] == 'EC')
    assert ec['phone_prefix'] == '593'
    assert ec['id_validation'] == 'modulo-10'
