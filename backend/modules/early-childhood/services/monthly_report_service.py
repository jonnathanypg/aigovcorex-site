"""
Monthly Report Service — F4 (§10.2 + Fase 4 del plan).
Builder multi-rol SIN firma electrónica: educadora|auxiliar|trabajo_social|coordinacion|asistente.
compose(educator_id|user_id, report_type, period_start/end):
  jala plannings 4 semanas + attendance + niños assigned + casos riesgo +
  capacitaciones/talleres; conclusions_auto = template con agregados +
  LLM solo para redacción (tono PostulacionAgent); educator_notes máx 500
  palabras aparte. Guarda MonthlyReport + print view firmable en papel.
"""
import logging
from datetime import date
from typing import Optional

logger = logging.getLogger(__name__)

REPORT_TYPES = ('educadora', 'auxiliar', 'trabajo_social', 'coordinacion', 'asistente')

# Plantilla por rol: qué secciones lleva cada informe (ejemplos TTHH reales).
ROLE_SECTIONS = {
    'educadora': ['encabezado', 'planificaciones', 'gestion_integral', 'conclusiones', 'firmas'],
    'auxiliar': ['encabezado', 'rutinas_cuidado_higiene', 'gestion_integral', 'conclusiones', 'firmas'],
    'trabajo_social': ['encabezado', 'visitas_informes', 'casos_riesgo', 'gestion_integral', 'conclusiones', 'firmas'],
    'coordinacion': ['encabezado', 'consolidado_centro', 'gestion_integral', 'conclusiones', 'firmas'],
    'asistente': ['encabezado', 'apoyo_administrativo', 'gestion_integral', 'conclusiones', 'firmas'],
}

ROLE_TITLES = {
    'educadora': 'INFORME MENSUAL DE ACTIVIDADES — EDUCADORA',
    'auxiliar': 'INFORME MENSUAL — AUXILIAR DE PÁRVULOS',
    'trabajo_social': 'INFORME MENSUAL — TRABAJADORA SOCIAL',
    'coordinacion': 'INFORME TÉCNICO MENSUAL — COORDINACIÓN',
    'asistente': 'INFORME MENSUAL — ASISTENTE ADMINISTRATIVO',
}

MAX_NOTES_WORDS = 500


def validate_educator_notes(notes: Optional[str]) -> str:
    """Valida campo editable aparte: máx 500 palabras. Retorna texto limpio."""
    if not notes:
        return ''
    words = str(notes).split()
    if len(words) > MAX_NOTES_WORDS:
        raise ValueError(
            f'Campo editable supera 500 palabras ({len(words)}). Recórtelo.'
        )
    return str(notes).strip()


def _llm_redact(template_text: str) -> str:
    """
    LLM SOLO para redacción (tono PostulacionAgent: cercano, ecuatoriano, claro).
    Si no hay LLM disponible, devuelve el template determinista tal cual.
    Nunca inventa cifras: solo redacta el template con agregados ya calculados.
    """
    try:
        from agents.llm_interface import get_llm
        llm = get_llm()
        messages = [
            {"role": "system", "content": (
                "Eres el redactor del informe mensual CMCI. Reescribe el texto "
                "con tono cercano y profesional ecuatoriano, SIN cambiar ninguna "
                "cifra, fecha ni nombre. Máximo 200 palabras. Solo devuelves el texto."
            )},
            {"role": "user", "content": template_text},
        ]
        out = llm.chat_completion(messages, temperature=0.4, max_tokens=400)
        if out and len(out.strip()) > 20:
            return out.strip()
    except Exception as e:
        logger.warning(f"LLM redact no disponible, uso template: {e}")
    return template_text


class MonthlyReportService:
    """Compose + persistencia + print view de informes mensuales multi-rol."""

    @staticmethod
    def compose(educator_id=None, user_id=None, report_type='educadora',
                period_start=None, period_end=None, tenant_id=None,
                educator_notes='', redact_with_llm=True,
                conclusions_manual=None):
        """
        Arma el informe mensual. educator_id|user_id alias del mismo autor.
        Retorna dict serializable (no persiste; ver compose_and_save).
        """
        from models import db
        from models.planning import LudicPlanning
        from models.attendance import Attendance
        from models.child import Child, Family
        from models.intervention import FamilyIntervention
        from models.milestone import Milestone
        from models.health import HealthRecord
        from models.nutrition import NutritionDaily
        from models.user import User
        from models.tenant import Tenant

        author_id = educator_id or user_id
        if not author_id:
            raise ValueError('educator_id|user_id requerido')
        if report_type not in REPORT_TYPES:
            raise ValueError(f'report_type inválido: {report_type}')
        if not period_start or not period_end:
            raise ValueError('period_start/end requeridos (periodo editable, ej. corte día 24)')

        author = User.query.get(author_id)
        center_id = tenant_id or (author.tenant_id if author else None)

        # 1. Planificaciones del periodo (4 semanas típico; educadora las aporta)
        plannings = LudicPlanning.query.filter(
            LudicPlanning.educator_id == author_id,
            LudicPlanning.planning_date >= period_start,
            LudicPlanning.planning_date <= period_end,
        ).order_by(LudicPlanning.planning_date.asc()).all()

        # 2. Niños asignados a la educadora (cobertura 9 niños/educadora, 72/centro)
        # 2.1. Niños activos al corte (solo aquellos que ya habían ingresado hasta period_end)
        from sqlalchemy import or_ as _or
        enrolled_in_period = _or(Child.enrollment_date.is_(None), Child.enrollment_date <= period_end)
        children = Child.query.filter(
            Child.assigned_educator_id == author_id,
            Child.status == 'activo',
            enrolled_in_period,
        ).all() if author_id else []
        if not children and center_id:
            children = Child.query.filter(
                Child.tenant_id == center_id,
                Child.status == 'activo',
                enrolled_in_period,
            ).limit(9).all()
        child_ids = [c.id for c in children]

        # 2.2. Niñas y niños egresados durante el período (del salón o del centro)
        exit_q = Child.query.filter(
            Child.status == 'egresado',
            Child.exit_date >= period_start,
            Child.exit_date <= period_end,
            enrolled_in_period,
        )
        if author_id:
            exit_q = exit_q.filter(
                (Child.assigned_educator_id == author_id) |
                ((Child.assigned_educator_id.is_(None)) & (Child.tenant_id == center_id))
            )
        elif center_id:
            exit_q = exit_q.filter(Child.tenant_id == center_id)
        
        exited_children = exit_q.order_by(Child.exit_date.asc(), Child.last_name.asc()).all()
        exited_child_ids = [c.id for c in exited_children]

        # 3. Asistencia del periodo
        # Regla CMCI: Solo cuentan asistencias dentro de [enrollment_date, exit_date] de cada niño
        all_eval_children = list(children) + list(exited_children)
        all_eval_child_ids = list({c.id for c in all_eval_children})
        att_q = Attendance.query.filter(
            Attendance.date >= period_start, Attendance.date <= period_end)
        if all_eval_child_ids:
            att_q = att_q.filter(Attendance.child_id.in_(all_eval_child_ids))
        elif center_id:
            att_q = att_q.filter(Attendance.tenant_id == center_id)
        
        raw_attendances = att_q.all()
        enr_date_map = {c.id: c.enrollment_date for c in all_eval_children if c.enrollment_date}
        exit_date_map = {c.id: c.exit_date for c in all_eval_children if c.exit_date}
        attendances = []
        for a in raw_attendances:
            if a.child_id in enr_date_map and a.date < enr_date_map[a.child_id]:
                continue
            if a.child_id in exit_date_map and a.date > exit_date_map[a.child_id]:
                continue
            attendances.append(a)

        n_present = sum(1 for a in attendances if a.status == 'presente')
        att_rate = round(n_present / len(attendances) * 100, 1) if attendances else 0.0

        n_activos = len(children)
        n_egresados = len(exited_children)
        n_usuarios_atendidos = n_activos + n_egresados

        # 4. Casos riesgo: intervenciones + familias con riesgos sociales
        # Regla CMCI: Las alertas de riesgo social familiar NO corresponden al informe de educadora;
        # solo aplican a roles técnicos/coordinación y únicamente para familias vinculadas a niños
        # activos o egresados en el período (nunca registros huérfanos en families).
        interventions = []
        risk_cases = 0
        detalle_riesgo = []
        if center_id and report_type != 'educadora':
            interventions = FamilyIntervention.query.filter(
                FamilyIntervention.tenant_id == center_id,
                FamilyIntervention.date >= period_start,
                FamilyIntervention.date <= period_end,
            ).all()
            risk_families = (
                Family.query.join(Child, Child.family_id == Family.id)
                .filter(
                    Family.tenant_id == center_id,
                    Child.tenant_id == center_id,
                    (Child.status == 'activo')
                    | (
                        (Child.status == 'egresado')
                        & (Child.exit_date >= period_start)
                        & (Child.exit_date <= period_end)
                    ),
                )
                .distinct()
                .all()
            )
            
            # Recolectar detalle transparente de cada caso de riesgo (ignorando "ninguno")
            _ignore_risks = {'ninguno', 'ninguna', 'no', 'n/a', 'sin riesgo', 'sin riesgos', '-', ''}
            for f in risk_families:
                if f.social_risks and isinstance(f.social_risks, list):
                    valid_risks = [
                        str(r).strip() for r in f.social_risks
                        if str(r).strip() and str(r).strip().lower() not in _ignore_risks
                    ]
                    if valid_risks:
                        risk_cases += 1
                        detalle_riesgo.append({
                            'origen': 'Riesgo Social Familiar',
                            'referencia': f"Familia {getattr(f, 'address', '') or f'ID #{f.id}'}",
                            'motivo': ", ".join(valid_risks)
                        })
            for i in interventions:
                reason_str = (i.reason or '').strip()
                if reason_str and reason_str.lower() not in _ignore_risks:
                    risk_cases += 1
                    detalle_riesgo.append({
                        'origen': 'Intervención Familiar',
                        'referencia': f"Fecha {i.date.strftime('%Y-%m-%d') if hasattr(i.date, 'strftime') else i.date}",
                        'motivo': reason_str
                    })

        # 5. Hitos IDII + salud + nutrición del periodo (solo de los niños del ámbito del informe)
        if child_ids:
            milestones = Milestone.query.filter(
                Milestone.child_id.in_(child_ids),
                Milestone.record_date >= period_start,
                Milestone.record_date <= period_end,
            ).all()
        else:
            milestones = []
        by_level = {}
        for m in milestones:
            by_level[m.achievement_level] = by_level.get(m.achievement_level, 0) + 1

        health_n = 0
        if child_ids:
            health_n = HealthRecord.query.filter(
                HealthRecord.child_id.in_(child_ids),
                HealthRecord.record_date >= period_start,
                HealthRecord.record_date <= period_end,
            ).count()
        nutrition_n = 0
        if child_ids:
            nutrition_n += NutritionDaily.query.filter(
                NutritionDaily.child_id.in_(child_ids),
                NutritionDaily.date >= period_start,
                NutritionDaily.date <= period_end,
            ).count()
            try:
                from models.nutrition import ChildNutritionalAssessment
                nutrition_n += ChildNutritionalAssessment.query.filter(
                    ChildNutritionalAssessment.child_id.in_(child_ids),
                    ChildNutritionalAssessment.assessment_date >= period_start,
                    ChildNutritionalAssessment.assessment_date <= period_end,
                ).count()
            except Exception:
                pass

        def _clean_planning_dict(p_dict):
            raw = p_dict.get('indicadores_logro')
            if isinstance(raw, list):
                import re
                seen = set()
                cleaned = []
                for item in raw:
                    if not isinstance(item, str):
                        continue
                    parts = re.split(r'\s*,\s*(?=Actividad\s+\d+\s*:)|\r?\n+', item)
                    for part in parts:
                        norm = re.sub(r'\s{2,}', ' ', re.sub(r'\s+\.', '.', part)).strip()
                        key = norm.lower().rstrip('. ')
                        if key and key not in seen:
                            seen.add(key)
                            cleaned.append(norm)
                p_dict['indicadores_logro'] = cleaned
            return p_dict

        center = Tenant.query.get(center_id) if center_id else None
        payload = {
            'report_type': report_type,
            'title': ROLE_TITLES[report_type],
            'sections': ROLE_SECTIONS[report_type],
            'author': {'id': author_id,
                       'name': author.full_name if author else 'Sin asignar'},
            'center': {'id': center_id, 'name': center.name if center else 'Centro'},
            'period': {'start': period_start.isoformat(),
                       'end': period_end.isoformat()},
            'encabezado_convenio': {
                'nota': 'Convenio, finalidad, población objetivo y servicios (completar por coordinación)',
            },
            'planificaciones': [_clean_planning_dict(p.to_dict()) for p in plannings],
            'n_planificaciones': len(plannings),
            'ninos': [{
                'id': c.id,
                'cedula': c.cedula or 'S/C',
                'nombre': c.full_name,
                'genero': (c.gender.capitalize() if c.gender else 'N/R'),
                'fecha_nacimiento': c.birth_date.isoformat() if c.birth_date else '',
                'edad': c.age_display,
                'grupo_sala': c.assigned_group or 'General',
            } for c in children],
            'n_activos': n_activos,
            'egresados_periodo': [{
                'id': c.id,
                'cedula': c.cedula or 'S/C',
                'nombre': c.full_name,
                'fecha_ingreso': c.enrollment_date.isoformat() if c.enrollment_date else '',
                'fecha_egreso': c.exit_date.isoformat() if c.exit_date else '',
                'motivo_egreso': c.exit_reason or 'Retiro voluntario de la familia',
                'motivo_otro': c.exit_notes or '',
                'grupo_sala': c.assigned_group or 'General',
            } for c in exited_children],
            'n_egresados': n_egresados,
            'n_usuarios': n_usuarios_atendidos,
            'asistencia': {'registros': len(attendances),
                           'presentes': n_present,
                           'tasa': att_rate},
            'casos_riesgo': risk_cases,
            'detalle_casos_riesgo': detalle_riesgo,
            'intervenciones': [i.to_dict() for i in interventions],
            'capacitaciones_talleres': [],  # carga manual/operativa futura
            'hitos_por_nivel': by_level,
            'registros_salud': health_n,
            'registros_nutricion': nutrition_n,
        }

        # 6. conclusions_auto: si la educadora redactó conclusiones abiertas, se respetan tal cual;
        # caso contrario, se usa plantilla determinista (y opcionalmente LLM).
        manual_text = str(conclusions_manual).strip() if conclusions_manual is not None else ''
        if manual_text:
            conclusions_auto = manual_text
        else:
            detalle_egresos_texto = f" ({n_activos} activos al corte y {n_egresados} egresados durante el período)" if n_egresados > 0 else f" ({n_activos} activos al corte)"
            if report_type == 'educadora':
                riesgo_texto = f"{len(plannings)} planificaciones lúdicas."
            else:
                riesgo_texto = (
                    f"{len(plannings)} planificaciones lúdicas, {len(interventions)} intervenciones familiares "
                    f"y se identificaron {risk_cases} casos de riesgo."
                )
            template = (
                f"Entre el {period_start.isoformat()} y el {period_end.isoformat()}, "
                f"tuvimos el placer de atender a {n_usuarios_atendidos} usuarios{detalle_egresos_texto}, "
                f"logrando una tasa de asistencia del {att_rate}%. Durante este mes, se llevaron a cabo "
                f"{riesgo_texto} Evaluaciones de desarrollo: "
                f"{len(milestones)} ({', '.join(f'{k}: {v}' for k, v in by_level.items()) or 'sin registros'}). "
                f"Salud: {health_n} registros. Nutrición: {nutrition_n} registros."
            )
            conclusions_auto = _llm_redact(template) if redact_with_llm else template
        notes_clean = validate_educator_notes(educator_notes)

        return {'payload': payload, 'conclusions_auto': conclusions_auto,
                'educator_notes': notes_clean}

    @staticmethod
    def compose_and_save(educator_id=None, user_id=None, report_type='educadora',
                         period_start=None, period_end=None, tenant_id=None,
                         educator_notes='', redact_with_llm=True,
                         status='borrador', conclusions_manual=None):
        """Compose + persiste MonthlyReport. Retorna el modelo."""
        from models import db
        from models.cmci import MonthlyReport
        from models.user import User

        built = MonthlyReportService.compose(
            educator_id=educator_id, user_id=user_id, report_type=report_type,
            period_start=period_start, period_end=period_end, tenant_id=tenant_id,
            educator_notes=educator_notes, redact_with_llm=redact_with_llm,
            conclusions_manual=conclusions_manual)
        author_id = educator_id or user_id
        author = User.query.get(author_id)
        center_id = tenant_id or (author.tenant_id if author else None)
        report = MonthlyReport(
            educator_id=author_id, center_id=center_id, report_type=report_type,
            period_start=period_start, period_end=period_end,
            payload=built['payload'], conclusions_auto=built['conclusions_auto'],
            educator_notes=built['educator_notes'], status=status)
        db.session.add(report)
        db.session.commit()
        return report

    @staticmethod
    def print_view(report):
        """
        Vista imprimible firmable en papel (sin e-firma): encabezado oficial,
        secciones por rol, conclusiones auto + notas aparte, líneas de firma
        física educadora + coordinadora + fecha. El frontend la renderiza A4.
        """
        p = report.payload or {}
        is_educadora = report.report_type == 'educadora'
        return {
            'titulo': p.get('title', ROLE_TITLES.get(report.report_type, 'INFORME MENSUAL')),
            'centro': (p.get('center') or {}).get('name', ''),
            'autora': (p.get('author') or {}).get('name', ''),
            'periodo': p.get('period', {}),
            'secciones': p.get('sections', []),
            'resumen': {
                'usuarios': p.get('n_usuarios', 0),
                'activos_al_corte': p.get('n_activos', len(p.get('ninos', []))),
                'egresos_periodo': p.get('n_egresados', len(p.get('egresados_periodo', []))),
                'planificaciones': p.get('n_planificaciones', 0),
                'tasa_asistencia': (p.get('asistencia') or {}).get('tasa', 0),
                'casos_riesgo': 0 if is_educadora else p.get('casos_riesgo', 0),
                'detalle_casos_riesgo': [] if is_educadora else p.get('detalle_casos_riesgo', []),
            },
            'egresados_periodo': p.get('egresados_periodo', []),
            'conclusions_auto': report.conclusions_auto or '',
            'educator_notes': report.educator_notes or '',
            'firmas': [
                {'rol': 'Educadora / responsable', 'linea': 'firma + fecha'},
                {'rol': 'Coordinadora (revisa/aprueba en papel)', 'linea': 'firma + fecha'},
            ],
            'nota': 'Documento firmable en papel fuera del sistema. Sin firma electrónica.',
        }
