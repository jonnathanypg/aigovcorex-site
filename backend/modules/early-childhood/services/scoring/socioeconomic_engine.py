"""Motor socioeconómico CMCI 2026 (con retrocompatibilidad v1).

Hoja 1 — Ficha Socioeconómica CMCI 2026:
- 3 fuentes de ingreso (tipo, monto, aportante) con suma automática o ingreso total directo.
- Pobreza por ingresos INEC ENEMDU dic-2025: LP = $92.40, LPE = $52.07.
- NSE INEC (25 preguntas, 0-1000 pts en 6 dimensiones), estratos A/B/C+/C-/D,
  índice vulnerabilidad NSE = (1000 - puntaje_NSE) / 10 (solo con 25 respondidas).
- 5 NBI (Vivienda, Hacinamiento, Servicios, Educación, Dependencia económica).
- Nivel final FSE = MAX(vuln_NSE, vuln_Ingresos, vuln_NBI) (ALTA > MEDIA > BAJA).
- Prioridad sugerida: ALTA -> Prioridad 1, MEDIA -> Prioridad 2, BAJA -> Prioridad 3.
- 8 alertas informativas para valoración social.
- Retrocompatibilidad: si no se envían `nse_answers` / `nseAnswers` ni `fuentes_ingreso`,
  conserva el cálculo legado v1 (B62:B68, E62/E63).
"""
from .vulnerability_engine import age_months, in_range

INCOME_KEYS = ("sueldos", "jornales", "independiente", "negocios",
               "pensiones", "bonos", "ayudas", "otros")
EXPENSE_KEYS = ("alimentacion", "arriendo", "basicos", "transporte", "educacion",
                "salud", "cuidado", "deudas", "vestimenta", "otros")

_VULN_RANK = {"BAJA": 1, "MEDIA": 2, "ALTA": 3}
_RANK_VULN = {1: "BAJA", 2: "MEDIA", 3: "ALTA"}


def _get(mapping, key, default=0):
    try:
        return float((mapping or {}).get(key, default) or 0)
    except (TypeError, ValueError):
        return 0.0


def _sum_items(items, keys):
    if isinstance(items, (list, tuple)):
        total = 0.0
        for x in items[:len(keys)]:
            try:
                total += float(x or 0)
            except (TypeError, ValueError):
                pass
        return total
    if isinstance(items, dict):
        return sum(_get(items, k) for k in keys)
    return 0.0


def _sum_income_sources(sources):
    if not isinstance(sources, (list, tuple)):
        return 0.0
    total = 0.0
    for src in sources[:3]:
        if isinstance(src, dict):
            try:
                total += float(src.get("monto") or src.get("amount") or 0)
            except (TypeError, ValueError):
                pass
    return total


def _score_nse(nse_answers, socio_params):
    questions = socio_params.get("nse_questions") or []
    strata = socio_params.get("nse_strata") or []
    if not questions or not isinstance(nse_answers, dict):
        return {
            "answered": 0,
            "total_questions": len(questions),
            "complete": False,
            "score": None,
            "by_dim": {},
            "stratum": None,
            "stratum_level": None,
            "vulnerability": None,
            "vuln_index": None,
        }

    by_dim = {}
    total_score = 0.0
    answered = 0
    for q in questions:
        qid = q["id"]
        dim = q["dim"]
        by_dim.setdefault(dim, 0.0)
        val = nse_answers.get(qid)
        if val in (None, ""):
            continue
        matched_score = None
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            matched_score = float(val)
        else:
            s_val = str(val).strip()
            for opt in q.get("options") or []:
                if opt["text"] == s_val:
                    matched_score = float(opt["score"])
                    break
        if matched_score is not None:
            answered += 1
            total_score += matched_score
            by_dim[dim] += matched_score

    complete = len(questions) > 0 and answered == len(questions)
    stratum_obj = None
    if complete:
        for st in strata:
            if st["from"] <= total_score <= st["to"]:
                stratum_obj = st
                break
        if stratum_obj is None and strata:
            stratum_obj = strata[-1] if total_score <= strata[-1]["to"] else strata[0]

    return {
        "answered": answered,
        "total_questions": len(questions),
        "complete": complete,
        "score": round(total_score, 2) if complete else round(total_score, 2),
        "by_dim": {k: round(v, 2) for k, v in by_dim.items()},
        "stratum": stratum_obj["stratum"] if stratum_obj else None,
        "stratum_level": stratum_obj["level"] if stratum_obj else None,
        "vulnerability": stratum_obj["vulnerability"] if stratum_obj else None,
        "vuln_index": round((1000.0 - total_score) / 10.0, 2) if complete else None,
    }


def _compute_nbi(data, nse_answers, integrantes, perceptores, dormitorios):
    explicit = data.get("nbi") if isinstance(data.get("nbi"), dict) else {}
    ans = nse_answers if isinstance(nse_answers, dict) else {}

    def _bool(val):
        return val in (True, "Sí", "Si", "sí", "si", 1, "1", "true", "True")

    # NBI 1: Vivienda (piso tierra/caña/otros OR paredes caña no revestida/otros)
    if "vivienda" in explicit and explicit["vivienda"] is not None:
        nbi1 = _bool(explicit["vivienda"])
    else:
        q2 = str(ans.get("Q2") or "")
        q3 = str(ans.get("Q3") or "")
        nbi1 = ("Caña no revestida" in q2) or ("Tierra" in q3) or ("Caña / otros" in q3)

    # NBI 2: Hacinamiento (> 3 pers/dorm OR 0 dorm)
    if "hacinamiento" in explicit and explicit["hacinamiento"] is not None:
        nbi2 = _bool(explicit["hacinamiento"])
    else:
        nbi2 = (integrantes > 0 and (dormitorios <= 0 or (integrantes / dormitorios) > 3.0))

    # NBI 3: Servicios básicos (agua no es red pública OR SSHH pozo ciego/letrina/no tiene)
    if "servicios" in explicit and explicit["servicios"] is not None:
        nbi3 = _bool(explicit["servicios"])
    else:
        agua = str(data.get("agua") or data.get("fuente_agua") or "")
        q4 = str(ans.get("Q4") or "")
        agua_inadecuada = bool(agua) and ("red pública" not in agua.lower() and "red publica" not in agua.lower())
        sshh_inadecuado = any(k in q4.lower() for k in ("pozo ciego", "letrina", "no tiene"))
        nbi3 = agua_inadecuada or sshh_inadecuado

    # NBI 4: Educación (niños 6-12 que no asisten a escuela)
    if "educacion" in explicit and explicit["educacion"] is not None:
        nbi4 = _bool(explicit["educacion"])
    else:
        nbi4 = _bool(data.get("ninos_sin_escuela") or data.get("nbi_educacion"))

    # NBI 5: Dependencia económica (jefe <= 2 años estudio Y (>3 pers/perceptor o 0 perceptores))
    if "dependencia" in explicit and explicit["dependencia"] is not None:
        nbi5 = _bool(explicit["dependencia"])
    else:
        q6 = str(ans.get("Q6") or "")
        jefe_baja_esc = "Sin estudios" in q6 or _bool(data.get("jefe_baja_escolaridad"))
        alta_dep = integrantes > 0 and (perceptores <= 0 or (integrantes / perceptores) > 3.0)
        nbi5 = jefe_baja_esc and alta_dep

    flags = {
        "vivienda": bool(nbi1),
        "hacinamiento": bool(nbi2),
        "servicios": bool(nbi3),
        "educacion": bool(nbi4),
        "dependencia": bool(nbi5),
    }
    count = sum(1 for v in flags.values() if v)
    vuln = "ALTA" if count >= 2 else ("MEDIA" if count == 1 else "BAJA")
    return {"flags": flags, "count": count, "vulnerability": vuln}


def compute(data, params):
    """compute(data, params) -> dict CMCI 2026 + campos legados E18-E31, B54-B68, E62/E63."""
    socio = params["socioeconomic"]
    weights = [w["w"] for w in socio.get("weights", [])]
    th = socio.get("thresholds", {})
    pov = socio.get("poverty_lines") or {"linea_pobreza": 92.40, "linea_pobreza_extrema": 52.07}
    lp = float(pov.get("linea_pobreza", 92.40))
    lpe = float(pov.get("linea_pobreza_extrema", 52.07))

    integrantes = int(data.get("integrantes") or 0)
    perceptores = int(
        data.get("perceptores")
        if data.get("perceptores") not in (None, "")
        else (data.get("generanIngreso") or 0)
    )
    dormitorios = int(data.get("dormitorios") or 0)

    # Ingresos: prioridad 1 = 3 fuentes CMCI 2026, prioridad 2 = desglose ingresos, prioridad 3 = ingreso_total directo
    fuentes = data.get("fuentes_ingreso") or data.get("fuentesIngreso")
    ingresos = data.get("ingresos") or {}
    egresos = data.get("egresos") or {}

    sum_fuentes = _sum_income_sources(fuentes)
    sum_ingresos = _sum_items(ingresos, INCOME_KEYS)
    if sum_fuentes > 0:
        e18 = sum_fuentes
    elif sum_ingresos > 0:
        e18 = sum_ingresos
    else:
        try:
            e18 = float(data.get("ingreso_total") or data.get("ingresoTotal") or 0)
        except (TypeError, ValueError):
            e18 = 0.0

    e19 = e18 / integrantes if integrantes > 0 else 0.0

    sum_egresos = _sum_items(egresos, EXPENSE_KEYS)
    if sum_egresos > 0:
        e29 = sum_egresos
    else:
        try:
            e29 = float(data.get("gasto_total") or data.get("gastoTotal") or 0)
        except (TypeError, ValueError):
            e29 = 0.0

    e30 = e18 - e29
    e31 = e29 / e18 if e18 > 0 else 0.0

    servicios = data.get("servicios") or []
    b54 = integrantes / perceptores if perceptores > 0 else 0.0
    b55 = sum(1 for s in servicios[:6] if s is True or s in ("Sí", "Si", "sí", "si", 1, "true", "True")) / 6.0
    if data.get("personas_por_dormitorio") not in (None, ""):
        b56 = float(data["personas_por_dormitorio"])
    else:
        b56 = integrantes / dormitorios if dormitorios > 0 else 0.0

    if e31 >= th.get("carga_alta", 0.9):
        b57 = "Alta"
    elif e31 >= th.get("carga_media", 0.7):
        b57 = "Media"
    else:
        b57 = "Baja"

    if b54 >= 4:
        b58 = "Alta"
    elif b54 >= 2:
        b58 = "Media"
    else:
        b58 = "Baja"

    # Pobreza por ingresos INEC ENEMDU dic-2025
    if integrantes <= 0:
        poverty_status = None
        poverty_vuln = None
    elif e19 < lpe:
        poverty_status = "Pobreza extrema"
        poverty_vuln = "ALTA"
    elif e19 < lp:
        poverty_status = "Pobreza"
        poverty_vuln = "MEDIA"
    else:
        poverty_status = "No pobre"
        poverty_vuln = "BAJA"

    # NSE INEC (25 preguntas)
    nse_answers = data.get("nse_answers") or data.get("nseAnswers")
    nse = _score_nse(nse_answers, socio)

    # NBI (5 carencias)
    nbi = _compute_nbi(data, nse_answers, integrantes, perceptores, dormitorios)

    # Alertas informativas (8)
    tenencia = str(data.get("tenencia") or "")
    social_alerts = {
        "discapacidad": bool(data.get("tiene_discapacidad") or data.get("discapacidad")),
        "enfermedad_catastrofica": bool(data.get("enfermedad_catastrofica")),
        "adulto_mayor": bool(data.get("adulto_mayor")),
        "jefatura_femenina_monoparental": bool(data.get("jefatura_femenina_monoparental")),
        "gastos_superan_ingresos": bool(e29 > e18 and (e29 > 0 or e18 > 0)),
        "sin_perceptores": bool(integrantes > 0 and perceptores <= 0),
        "tenencia_insegura": tenencia.lower() in ("invasión", "invasion", "prestada/cedida", "prestada", "cedida"),
        "sin_energia_electrica": bool(data.get("sin_energia_electrica")),
    }

    # Subscores legados v1 (siempre calculados para compatibilidad con reportes existentes)
    b62 = _b62(e19, th)
    b63 = 100 if b58 == "Baja" else (60 if b58 == "Media" else 20)
    b64 = _b64(data.get("situacion_laboral") or data.get("situacionLaboral"))
    b65 = _b65(data.get("tenencia"), data.get("tipo_vivienda") or data.get("tipoVivienda"))
    b66 = 100 if b55 >= 0.8 else (60 if b55 >= 0.5 else 20)
    b67 = 100 if e31 < th.get("carga_media", 0.7) else (60 if e31 < th.get("carga_alta", 0.9) else 20)
    b68 = _b68(data.get("nivel_educativo") or data.get("educacion"))
    subscores = [b62, b63, b64, b65, b66, b67, b68]
    legacy_e62 = sum(s * w for s, w in zip(subscores, weights)) if weights else 0.0

    # Determinar si es ficha CMCI 2026 (tiene nse_answers, fuentes_ingreso o alguna bandera NBI activa)
    nbi_raw = data.get("nbi")
    has_nbi_flags = isinstance(nbi_raw, dict) and any(bool(v) for v in nbi_raw.values())
    is_cmci_2026 = bool(nse_answers) or bool(fuentes) or has_nbi_flags

    if is_cmci_2026:
        fse_complete = bool(nse["complete"] and integrantes > 0)
        if fse_complete:
            ranks = [
                _VULN_RANK[nse["vulnerability"]],
                _VULN_RANK[poverty_vuln],
                _VULN_RANK[nbi["vulnerability"]],
            ]
            final_vuln = _RANK_VULN[max(ranks)]
            e63 = final_vuln.lower()
            suggested_priority = (
                "PRIORIDAD 1" if final_vuln == "ALTA"
                else ("PRIORIDAD 2" if final_vuln == "MEDIA" else "PRIORIDAD 3")
            )
            e62 = nse["vuln_index"]
        else:
            final_vuln = None
            e63 = "incompleta"
            suggested_priority = None
            e62 = nse["vuln_index"] if nse["vuln_index"] is not None else 0.0
    else:
        fse_complete = True
        e62 = legacy_e62
        e63 = "alta" if e62 < 50 else ("media" if e62 < 75 else "baja")
        final_vuln = e63.upper()
        suggested_priority = (
            "PRIORIDAD 1" if final_vuln == "ALTA"
            else ("PRIORIDAD 2" if final_vuln == "MEDIA" else "PRIORIDAD 3")
        )

    months = age_months(data.get("birth_date") or data.get("nacimiento"), data.get("assessed_at"))

    return {
        "model_version": "cmci_2026" if is_cmci_2026 else "v1_legacy",
        "ingreso_total": round(e18, 2),
        "per_capita": round(e19, 2),
        "gasto_total": round(e29, 2),
        "disponible": round(e30, 2),
        "ratio_gasto": round(e31, 4),
        "personas_por_perceptor": round(b54, 2),
        "cobertura_servicios": round(b55, 4),
        "personas_por_dormitorio": round(b56, 2),
        "carga": b57,
        "dependencia": b58,
        "poverty_lines": {"linea_pobreza": lp, "linea_pobreza_extrema": lpe},
        "poverty_status": poverty_status,
        "poverty_vulnerability": poverty_vuln,
        "nse": nse,
        "nbi": nbi,
        "social_alerts": social_alerts,
        "fse_complete": fse_complete,
        "final_vulnerability": final_vuln,
        "suggested_priority": suggested_priority,
        "subscores": {"ingreso": b62, "composicion": b63, "laboral": b64,
                      "vivienda": b65, "servicios": b66, "gastos": b67,
                      "educacion": b68},
        "total": round(float(e62 or 0.0), 2),
        "classification": e63,
        "label": (
            f"Vulnerabilidad socioeconómica {e63}"
            if e63 != "incompleta"
            else f"Ficha incompleta ({nse['answered']}/{nse['total_questions']} NSE)"
        ),
        "age_months": months,
        "age_range": in_range(months),
    }


def _b62(e19, th):
    if e19 <= 0:
        return 0
    if e19 >= th.get("corte_ingreso_alto", 600):
        return 100
    if e19 >= th.get("corte_ingreso_medio", 300):
        return 60
    return 20


def _b64(situacion_laboral):
    e42 = (situacion_laboral or "")
    if e42 in ("Empleo formal", "Jubilado/a"):
        return 100
    if e42 in ("Empleo informal", "Trabajo independiente"):
        return 60
    return 20


def _b65(tenencia, tipo_vivienda):
    b42, b43 = (tenencia or ""), (tipo_vivienda or "")
    if b42 == "Propia" or b43 in ("Casa", "Departamento"):
        return 100
    if b42 in ("Arrendada", "Prestada/Cedida", "Anticresis"):
        return 60
    return 20


def _b68(nivel_educativo):
    e43 = (nivel_educativo or "")
    if e43 in ("Bachillerato completo", "Técnico/tecnológico",
               "Universitario", "Posgrado"):
        return 100
    if e43 == "Sin escolaridad":
        return 20
    return 60
