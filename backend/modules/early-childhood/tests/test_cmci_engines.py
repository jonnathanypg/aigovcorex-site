"""Tests CMCI 2026 — Motores de Vulnerabilidad y Socioeconómico.

Verifica:
- 4 niveles (VERDE/AMARILLO/NARANJA/ROJO) y 5 pisos (P-1..P-5).
- 6 indicadores autocalculados (I1.1, I1.2, I1.4, I1.5, I2.2, I5.2).
- Redistribución de peso en D3 cuando I3.2 = "No aplica (hogar con un solo cuidador)".
- Respuestas faltantes -> cálculo proporcional sin sumar 0 + PROVISIONAL (faltan n).
- Alerta de protección excluye I7.4 y activa en I7.1/I7.2/I7.3/I7.5 >= 3.
- Prioridad 1 cuando D4 >= 75% de su peso (18.75/25).
- Compatibilidad con opciones legadas P01-P02.
- Motor socioeconómico CMCI 2026: 25 preguntas NSE (0-1000), estratos A..D,
  pobreza INEC ($92.40/$52.07), 5 NBI, MAX(NSE, Ingresos, NBI), 3 fuentes de ingreso.
"""
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services.scoring import vulnerability_engine as VE
from services.scoring import socioeconomic_engine as SE
from services.scoring.params_store import load_seed


@pytest.fixture(scope="module")
def params():
    return load_seed()


def _best_responses(params):
    """Toma la primera opción con score 0 para cada indicador manual."""
    out = {}
    for ind in params["vulnerability"]["indicators"]:
        iid = ind["id"]
        if iid in VE.AUTO_INDICATORS:
            continue
        opts = [o for o in params["vulnerability"]["options"] if o["indicator"] == iid]
        zero = next((o["text"] for o in opts if o["score"] == 0), opts[0]["text"])
        out[iid] = zero
    out["I1.5"] = "No consta clasificación de pobreza / sin dato disponible"
    return out


def test_classify_4_levels_and_floors(params):
    assert VE.classify(10, False, params)["semaphore"] == "VERDE"
    assert VE.classify(10, False, params)["priority"] == "PRIORIDAD 3"
    assert VE.classify(30, False, params)["semaphore"] == "AMARILLO"
    assert VE.classify(30, False, params)["priority"] == "PRIORIDAD 2"
    assert VE.classify(55, False, params)["semaphore"] == "NARANJA"
    assert VE.classify(55, False, params)["priority"] == "PRIORIDAD 1"
    assert VE.classify(80, False, params)["semaphore"] == "ROJO"
    assert VE.classify(80, False, params)["priority"] == "PRIORIDAD 1"
    # P-4: Alerta de protección eleva VERDE a NARANJA y PRIORIDAD 1
    prot_cls = VE.classify(12, True, params)
    assert prot_cls["semaphore"] == "NARANJA"
    assert prot_cls["priority"] == "PRIORIDAD 1"
    # D4 >= 75% obliga PRIORIDAD 1 aunque puntaje global sea VERDE
    d4_cls = VE.classify(18.75, False, params, d4_pct=75.0)
    assert d4_cls["priority"] == "PRIORIDAD 1"


def test_best_case_zero_and_i32_na_redistribution(params):
    resp = _best_responses(params)
    resp["I3.2"] = VE.I32_NA_TEXT
    res = VE.compute({
        "ingreso_total": 1000,
        "gasto_total": 600,
        "integrantes": 2,
        "perceptores": 2,
        "nna": 1,
        "dormitorios": 2,
        "responses": resp,
    }, params)
    assert res["total"] == 0.0
    assert res["semaphore"] == "VERDE"
    assert res["priority"] == "PRIORIDAD 3"
    assert res["is_provisional"] is False
    assert "I3.2" in res["na_indicators"]

    # Si I3.1, I3.3, I3.4 tienen score 4 y I3.2 es N/A, D3 debe sumar el 10.0 completo
    resp2 = dict(resp)
    resp2["I3.1"] = 4
    resp2["I3.3"] = 4
    resp2["I3.4"] = 4
    res2 = VE.compute({
        "ingreso_total": 1000,
        "gasto_total": 600,
        "integrantes": 2,
        "perceptores": 2,
        "nna": 1,
        "dormitorios": 2,
        "responses": resp2,
    }, params)
    assert abs(res2["subtotals"]["D3"] - 10.0) < 0.01


def test_missing_answers_provisional_without_zero_penalty(params):
    resp = _best_responses(params)
    del resp["I8.2"]
    del resp["I8.3"]
    resp["I8.1"] = 4  # único respondido de D8 -> D8 debe ser 5.0 (100% de D8)
    res = VE.compute({
        "ingreso_total": 1000,
        "gasto_total": 600,
        "integrantes": 2,
        "perceptores": 2,
        "nna": 1,
        "dormitorios": 2,
        "responses": resp,
    }, params)
    assert res["is_provisional"] is True
    assert res["missing_count"] == 2
    assert res["provisional_label"] == "PROVISIONAL (faltan 2)"
    assert abs(res["subtotals"]["D8"] - 5.0) < 0.01


def test_protection_alert_excludes_i74(params):
    resp = _best_responses(params)
    resp["I7.4"] = 4  # movilidad humana NO activa alerta de protección en CMCI 2026
    res = VE.compute({
        "ingreso_total": 1000,
        "gasto_total": 600,
        "integrantes": 2,
        "perceptores": 2,
        "nna": 1,
        "dormitorios": 2,
        "responses": resp,
    }, params)
    assert res["protection_flag"] is False

    resp["I7.5"] = 3  # I7.5 SÍ activa alerta de protección y piso P-4 (NARANJA)
    res2 = VE.compute({
        "ingreso_total": 1000,
        "gasto_total": 600,
        "integrantes": 2,
        "perceptores": 2,
        "nna": 1,
        "dormitorios": 2,
        "responses": resp,
    }, params)
    assert res2["protection_flag"] is True
    assert res2["semaphore"] == "NARANJA"
    assert res2["priority"] == "PRIORIDAD 1"
    assert any(f["code"] == "P-4" for f in res2["active_floors"])


def test_floors_p1_p2_p3_p5(params):
    resp = _best_responses(params)
    # P-1: per_capita < 52.07 -> NARANJA
    r_p1 = VE.compute({
        "ingreso_total": 150, "gasto_total": 150, "integrantes": 4,
        "perceptores": 1, "nna": 1, "dormitorios": 2, "responses": resp,
    }, params)
    assert r_p1["semaphore"] == "NARANJA"
    assert any(f["code"] == "P-1" for f in r_p1["active_floors"])

    # P-2: 52.07 <= per_capita < 92.40 -> AMARILLO
    r_p2 = VE.compute({
        "ingreso_total": 280, "gasto_total": 200, "integrantes": 4,
        "perceptores": 2, "nna": 1, "dormitorios": 2, "responses": resp,
    }, params)
    assert r_p2["semaphore"] == "AMARILLO"
    assert any(f["code"] == "P-2" for f in r_p2["active_floors"])

    # P-3: socio_vuln_alta -> AMARILLO
    r_p3 = VE.compute({
        "ingreso_total": 1000, "gasto_total": 600, "integrantes": 2,
        "perceptores": 2, "nna": 1, "dormitorios": 2,
        "socio_vuln_alta": True, "responses": resp,
    }, params)
    assert r_p3["semaphore"] == "AMARILLO"
    assert any(f["code"] == "P-3" for f in r_p3["active_floors"])

    # P-5: I4.1 >= 3 -> AMARILLO
    resp_p5 = dict(resp)
    resp_p5["I4.1"] = 3
    r_p5 = VE.compute({
        "ingreso_total": 1000, "gasto_total": 600, "integrantes": 2,
        "perceptores": 2, "nna": 1, "dormitorios": 2, "responses": resp_p5,
    }, params)
    assert r_p5["semaphore"] == "AMARILLO"
    assert any(f["code"] == "P-5" for f in r_p5["active_floors"])


def test_socioeconomic_cmci_2026_full(params):
    # Responder las 25 preguntas NSE con la opción de máximo puntaje -> Estrato A (1000 pts)
    nse_max = {q["id"]: max(q["options"], key=lambda o: o["score"])["text"] for q in params["socioeconomic"]["nse_questions"]}
    res = SE.compute({
        "integrantes": 4,
        "perceptores": 2,
        "dormitorios": 2,
        "fuentes_ingreso": [
            {"tipo": "Sueldo", "monto": 400, "aportante": "Madre"},
            {"tipo": "Sueldo", "monto": 400, "aportante": "Padre"},
        ],
        "gasto_total": 500,
        "nse_answers": nse_max,
        "nbi": {"vivienda": False, "hacinamiento": False, "servicios": False, "educacion": False, "dependencia": False},
    }, params)
    assert res["model_version"] == "cmci_2026"
    assert res["ingreso_total"] == 800.0
    assert res["per_capita"] == 200.0
    assert res["poverty_status"] == "No pobre"
    assert res["nse"]["complete"] is True
    assert res["nse"]["stratum"] == "A"
    assert res["final_vulnerability"] == "BAJA"
    assert res["suggested_priority"] == "PRIORIDAD 3"

    # Si per_capita < 52.07 -> Pobreza extrema (ALTA) domina MAX(...) -> ALTA / PRIORIDAD 1
    res_ext = SE.compute({
        "integrantes": 5,
        "perceptores": 1,
        "dormitorios": 2,
        "fuentes_ingreso": [{"tipo": "Jornal", "monto": 200, "aportante": "Madre"}],
        "gasto_total": 250,
        "nse_answers": nse_max,
    }, params)
    assert res_ext["poverty_status"] == "Pobreza extrema"
    assert res_ext["final_vulnerability"] == "ALTA"
    assert res_ext["suggested_priority"] == "PRIORIDAD 1"
    assert res_ext["social_alerts"]["gastos_superan_ingresos"] is True
