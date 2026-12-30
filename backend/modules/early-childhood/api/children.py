"""
Children API endpoints
"""
from flask import Blueprint, request, jsonify
from middleware.tenant_context import tenant_required, TenantContext
from auth.authorization import permission_required
from models import db
from models.child import Child, Family, Representative
from models.user import User
from models.tenant import Tenant
from datetime import datetime, date
from sqlalchemy.orm import joinedload

children_bp = Blueprint('children', __name__, url_prefix='/children')


IDII_DOMAIN_LABELS = {
    'vinculacion_emocional': 'Vinculación emocional y social',
    'expresion_corporal': 'Exploración del cuerpo y motricidad',
    'lenguaje': 'Lenguaje verbal y no verbal',
    'descubrimiento_natural_cultural': 'Descubrimiento del medio natural y cultural',
}

IDII_DOMAIN_ORDER = [
    'vinculacion_emocional',
    'expresion_corporal',
    'lenguaje',
    'descubrimiento_natural_cultural',
]


def _aggregate_idii(milestones):
    """Resume los hitos por dominio usando la última evaluación de cada ámbito.

    La tabla `milestones` guarda un registro por indicador. La ficha oficial
    necesita un solo nivel por ámbito, por eso se agrupa por dominio y se toma
    la fecha de evaluación más reciente de ese dominio.
    """
    if not milestones:
        return None

    grouped = {}
    for m in milestones:
        domain = getattr(m, 'domain', None)
        record_date = getattr(m, 'record_date', None)
        if not domain or not record_date:
            continue
        grouped.setdefault(domain, []).append(m)

    domains = []
    dates = []
    for domain, items in grouped.items():
        latest_date = max((getattr(m, 'record_date') for m in items), default=None)
        if not latest_date:
            continue
        batch = [m for m in items if getattr(m, 'record_date', None) == latest_date]
        if not batch:
            continue

        counts = {'no_iniciado': 0, 'en_proceso': 0, 'adquirido': 0, 'consolidado': 0}
        for m in batch:
            level = getattr(m, 'achievement_level', None)
            if level in counts:
                counts[level] += 1

        total = len(batch)
        if total == 0:
            continue

        score = counts['en_proceso'] * 50 + (counts['adquirido'] + counts['consolidado']) * 100
        percentage = round(score / total)
        if percentage >= 80:
            level = 'adquirido'
        elif percentage >= 40:
            level = 'en_proceso'
        else:
            level = 'no_iniciado'

        notes = []
        for m in batch:
            note = (getattr(m, 'notes', None) or '').strip()
            if note and note not in notes:
                notes.append(note)

        domains.append({
            'key': domain,
            'label': IDII_DOMAIN_LABELS.get(domain, domain),
            'level': level,
            'percentage': percentage,
            'counts': counts,
            'total': total,
            'record_date': latest_date.isoformat(),
            'notes': '; '.join(notes),
        })
        dates.append(latest_date)

    if not domains:
        return None

    domains.sort(key=lambda d: IDII_DOMAIN_ORDER.index(d['key']) if d['key'] in IDII_DOMAIN_ORDER else 99)
    average = round(sum(d['percentage'] for d in domains) / len(domains))

    if any(d['level'] == 'no_iniciado' for d in domains):
        overall = 'requiere_derivacion'
    elif average >= 80:
        overall = 'acorde'
    else:
        overall = 'en_riesgo'

    latest_date = max(dates) if dates else None
    return {
        'domains': domains,
        'percentage': average,
        'level': overall,
        'record_date': latest_date.isoformat() if latest_date else None,
    }


def _vaccine_summary(vaccines):
    """Resumen vacunal; None cuando no hay ningún registro (no equivale a 'completo')."""
    if not vaccines:
        return None
    applied = sum(1 for v in vaccines if getattr(v, 'status', None) == 'aplicada')
    pending = sum(1 for v in vaccines if getattr(v, 'status', None) == 'pendiente')
    omitted = sum(1 for v in vaccines if getattr(v, 'status', None) == 'omitida')
    overdue = sum(1 for v in vaccines if getattr(v, 'is_overdue', False))
    return {
        'total': len(vaccines),
        'applied': applied,
        'pending': pending,
        'omitted': omitted,
        'overdue': overdue,
        'complete': pending == 0 and omitted == 0 and overdue == 0,
    }


def _can_assign_educator(user):
    """Solo roles multicentro y coordinadoras pueden asignar educadora a un niño."""
    from utils.role_helpers import is_multi_center_role
    return is_multi_center_role(user) or user.role.name in ['center_coordinator', 'coordinator']


@children_bp.route('', methods=['GET'])
@tenant_required
def get_children():
    """
    Get all children.
    - Regular users: Restricted to their tenant_id
    - License Admin: Can filter by specific tenant_id or get all children in their license scope
    """
    try:
        current_user = TenantContext.get_current_user()
        
        # Determine scope
        from utils.role_helpers import is_multi_center_role, get_license_id_for_user
        if is_multi_center_role(current_user):
            # Universal roles logic
            from models.tenant import Tenant
            
            license_id = get_license_id_for_user(current_user)
            if not license_id:
                return jsonify({'error': 'No license assigned'}), 403
                
            requested_tenant_id = request.args.get('tenant_id')
            
            # Base query: join Children with Tenant to filter by License
            query = Child.query.join(Tenant).filter(Tenant.license_id == license_id)
            
            # Apply specific tenant filter if requested
            if requested_tenant_id and requested_tenant_id != 'all':
                query = query.filter(Child.tenant_id == requested_tenant_id)
                
        elif current_user.role.name in ['educadora', 'educator']:
            # Educator: only children assigned to them
            tenant_id = TenantContext.get_current_tenant_id()
            query = Child.query.filter_by(
                tenant_id=tenant_id,
                assigned_educator_id=current_user.id
            )
        else:
            # Coordinator or other center role: full center
            tenant_id = TenantContext.get_current_tenant_id()
            query = Child.query.filter_by(tenant_id=tenant_id)
        
        # Apply standard filters
        active_on_date_raw = request.args.get('active_on_date', '').strip()
        status = request.args.get('status', 'activo')
        search = request.args.get('search', '')
        
        if active_on_date_raw:
            try:
                parsed_active_date = datetime.strptime(active_on_date_raw[:10], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({'error': f'Formato inválido en active_on_date: "{active_on_date_raw}". Use YYYY-MM-DD'}), 400
            query = query.filter(Child.active_on_date_clause(parsed_active_date))
        elif status and status != 'all':
            query = query.filter(Child.status == status)
        
        if search:
            query = query.filter(
                db.or_(
                    Child.first_name.ilike(f'%{search}%'),
                    Child.last_name.ilike(f'%{search}%'),
                    Child.cedula.ilike(f'%{search}%'),
                    db.func.concat(Child.first_name, ' ', Child.last_name).ilike(f'%{search}%')
                )
            )

        # Filtro por educadora asignada (para coordinadoras, supervisores y administradores)
        educator_id = request.args.get('educator_id')
        if educator_id and educator_id != 'all':
            if educator_id == 'unassigned' or educator_id == 'none':
                query = query.filter(Child.assigned_educator_id.is_(None))
            else:
                try:
                    query = query.filter(Child.assigned_educator_id == int(educator_id))
                except (ValueError, TypeError):
                    pass
        
        children = query.order_by(Child.last_name.asc(), Child.first_name.asc()).all()
        
        return jsonify({
            'children': [child.to_dict() for child in children],
            'total': len(children)
        }), 200
        
    except Exception as e:
        import traceback
        print(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@children_bp.route('/educators', methods=['GET'])
@tenant_required
def get_center_educators():
    """
    Lista educadoras del centro (o de toda la licencia para roles multi-centro) con cupo de asignación.
    tenant_id: opcional para roles multi-centro (si no se envía o es 'all', devuelve todas las educadoras de la licencia);
               para otros roles se usa el centro del contexto.
    Devuelve: id, full_name, tenant_id, tenant_name, assigned_count, max_per_educator, has_quota.
    """
    try:
        current_user = TenantContext.get_current_user()
        from models.license import LicenseAdmin
        from models.tenant import Tenant

        requested_tenant_id = request.args.get('tenant_id')
        has_specific_tenant = bool(
            requested_tenant_id and str(requested_tenant_id).strip().lower() not in ('all', 'none', 'null', 'undefined', '')
        )

        from utils.role_helpers import is_multi_center_role, get_license_id_for_user
        tenants = []
        if is_multi_center_role(current_user):
            license_id = get_license_id_for_user(current_user)
            if not license_id and current_user.role.name != 'super_admin':
                return jsonify({'error': 'No license assigned'}), 403
            if has_specific_tenant:
                q = Tenant.query.filter_by(id=int(requested_tenant_id))
                if license_id:
                    q = q.filter_by(license_id=license_id)
                t = q.first()
                if not t:
                    return jsonify({'error': 'Centro no encontrado'}), 404
                tenants = [t]
            else:
                q = Tenant.query
                if license_id:
                    q = q.filter_by(license_id=license_id)
                tenants = q.all()
        else:
            tenant_id = TenantContext.get_current_tenant_id()
            if has_specific_tenant and int(requested_tenant_id) != tenant_id:
                return jsonify({'error': 'No puede consultar otro centro'}), 403
            t = Tenant.query.get(tenant_id) if tenant_id else None
            if not t:
                return jsonify({'error': 'Centro no encontrado'}), 404
            tenants = [t]

        if not tenants:
            return jsonify({'educators': [], 'max_children_per_educator': 10}), 200

        tenant_map = {t.id: t for t in tenants}
        tenant_ids = list(tenant_map.keys())

        from models.user import Role
        role_ids = [r.id for r in Role.query.filter(Role.name.in_(['educadora', 'educator', 'educador', 'teacher'])).all()]
        educators = User.query.filter(
            User.tenant_id.in_(tenant_ids),
            User.role_id.in_(role_ids),
            User.is_active == True
        ).order_by(User.first_name.asc(), User.last_name.asc()).all()

        default_max_per = getattr(tenants[0], 'max_children_per_educator', 10) or 10
        result = []
        for u in educators:
            u_tenant = tenant_map.get(u.tenant_id)
            max_per = (getattr(u_tenant, 'max_children_per_educator', 10) or 10) if u_tenant else default_max_per
            assigned = Child.query.filter_by(
                tenant_id=u.tenant_id,
                assigned_educator_id=u.id,
                status='activo'
            ).count()
            import re
            clean_fn = re.sub(r'[\U00010000-\U0010ffff\u2600-\u27ff]', '', u.full_name or '').strip()
            clean_first = re.sub(r'[\U00010000-\U0010ffff\u2600-\u27ff]', '', u.first_name or '').strip()
            clean_last = re.sub(r'[\U00010000-\U0010ffff\u2600-\u27ff]', '', u.last_name or '').strip()
            result.append({
                'id': u.id,
                'full_name': clean_fn or f"{clean_first} {clean_last}".strip(),
                'first_name': clean_first,
                'last_name': clean_last,
                'tenant_id': u.tenant_id,
                'tenant_name': u_tenant.name if u_tenant else None,
                'assigned_count': assigned,
                'max_per_educator': max_per,
                'has_quota': assigned < max_per,
            })
        return jsonify({'educators': result, 'max_children_per_educator': default_max_per}), 200
    except Exception as e:
        import traceback
        print(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@children_bp.route('/search', methods=['GET'])
@tenant_required
def search_children():
    """Autocomplete para fichas: filtra por nombre/letras a medida que se
    escribe. ?q=texto&limit=10. Respeta tenant (o licencia si multi-centro).
    Retorna id, nombre completo, cédula, nacimiento, familia y representante
    principal para precargar la ficha."""
    try:
        from utils.role_helpers import is_multi_center_role, get_license_id_for_user
        current_user = TenantContext.get_current_user()
        q = (request.args.get('q') or request.args.get('search') or '').strip()
        try:
            limit = min(max(int(request.args.get('limit', 10)), 1), 25)
        except (TypeError, ValueError):
            limit = 10
        if len(q) < 1:
            return jsonify({'results': [], 'total': 0}), 200

        if is_multi_center_role(current_user):
            license_id = get_license_id_for_user(current_user)
            if not license_id:
                return jsonify({'error': 'No license assigned'}), 403
            # Obtener tenant_ids de la licencia y filtrar con IN + joinedload (evita conflictos join+joinedload)
            tenant_ids = [t.id for t in Tenant.query.filter_by(license_id=license_id, is_active=True).all()]
            query = Child.query.options(joinedload(Child.tenant)).filter(Child.tenant_id.in_(tenant_ids))
            requested_tenant = request.args.get('tenant_id')
            if requested_tenant and requested_tenant != 'all':
                if int(requested_tenant) in tenant_ids:
                    query = query.filter(Child.tenant_id == requested_tenant)
        elif current_user.role.name in ['educadora', 'educator']:
            tenant_id = TenantContext.get_current_tenant_id()
            query = Child.query.options(joinedload(Child.tenant)).filter_by(tenant_id=tenant_id, assigned_educator_id=current_user.id)
        else:
            tenant_id = TenantContext.get_current_tenant_id()
            query = Child.query.options(joinedload(Child.tenant)).filter_by(tenant_id=tenant_id)

        # Multi-token flexible search: splits words, strips commas.
        # Con 1 sola letra se busca por PREFIJO de apellido/nombre (empiezan por esa letra),
        # no por contiene: así "a" lista Apellidos A..., "b" los B..., etc.
        tokens = [t.strip() for t in q.replace(',', ' ').split() if t.strip()]
        if tokens:
            token_filters = []
            for token in tokens:
                if len(token) == 1:
                    like_pre = f'{token}%'
                    token_filters.append(db.or_(
                        Child.first_name.ilike(like_pre),
                        Child.last_name.ilike(like_pre),
                        Child.cedula.ilike(like_pre),
                        db.func.concat(Child.first_name, ' ', Child.last_name).ilike(like_pre),
                        db.func.concat(Child.last_name, ' ', Child.first_name).ilike(like_pre),
                        db.func.concat(Child.last_name, ', ', Child.first_name).ilike(like_pre),
                    ))
                else:
                    like = f'%{token}%'
                    token_filters.append(db.or_(
                        Child.first_name.ilike(like),
                        Child.last_name.ilike(like),
                        Child.cedula.ilike(like),
                        db.func.concat(Child.first_name, ' ', Child.last_name).ilike(like),
                        db.func.concat(Child.last_name, ' ', Child.first_name).ilike(like),
                        db.func.concat(Child.last_name, ', ', Child.first_name).ilike(like),
                    ))
            query = query.filter(db.and_(*token_filters))

        # Orden por relevancia: prefijo primero (empieza con el texto), luego contiene.
        # Sin esto, buscar "a" devuelve siempre los mismos apellidos (orden alfabético).
        try:
            _t0 = tokens[0] if tokens else q
            _prefix = f'{_t0}%'
            query = query.order_by(
                db.case(
                    (db.func.concat(Child.first_name, ' ', Child.last_name).ilike(_prefix), 0),
                    (Child.first_name.ilike(_prefix), 1),
                    (Child.last_name.ilike(_prefix), 2),
                    else_=3,
                ),
                Child.last_name.asc(), Child.first_name.asc(),
            ).limit(limit)
        except Exception:
            query = query.order_by(Child.last_name.asc(), Child.first_name.asc()).limit(limit)
        rows = query.all()
        results = []
        for child in rows:
            d = child.to_dict()
            rep = None
            try:
                fam = child.family
                if fam is not None:
                    r = Representative.query.filter_by(family_id=fam.id).first()
                    if r:
                        rep = {'id': r.id, 'full_name': r.full_name,
                               'relationship': r.relationship, 'phone': r.phone}
            except Exception:
                pass
            results.append({
                'id': child.id,
                'full_name': d.get('full_name'),
                'first_name': child.first_name.strip() if child.first_name else '',
                'last_name': child.last_name.strip() if child.last_name else '',
                'cedula': child.cedula,
                'birth_date': d.get('birth_date'),
                'age_display': d.get('age_display'),
                'gender': child.gender,
                'tenant_id': child.tenant_id,
                'center_name': child.tenant.name if child.tenant else None,
                'family_id': child.family_id,
                'representative': rep,
            })
        return jsonify({'results': results, 'total': len(results)}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@children_bp.route('/<int:child_id>', methods=['GET'])
@tenant_required
def get_child(child_id):
    """Get specific child with full family details"""
    try:
        current_user = TenantContext.get_current_user()
        
        from utils.role_helpers import is_multi_center_role
        from sqlalchemy.orm import joinedload
        if is_multi_center_role(current_user):
            # License admin scope check - eager load tenant
            child = Child.query.options(joinedload(Child.tenant)).get(child_id)
        elif current_user.role.name in ['educadora', 'educator']:
            tenant_id = TenantContext.get_current_tenant_id()
            child = Child.query.options(joinedload(Child.tenant)).filter_by(
                id=child_id,
                tenant_id=tenant_id,
                assigned_educator_id=current_user.id
            ).first()
        else:
            tenant_id = TenantContext.get_current_tenant_id()
            child = Child.query.options(joinedload(Child.tenant)).filter_by(id=child_id, tenant_id=tenant_id).first()
        
        if not child:
            return jsonify({'error': 'Niño no encontrado'}), 404
        
        # Build full response similar to application details
        family = child.family
        representatives = Representative.query.filter_by(family_id=family.id).all() if family else []
        
        response = {
            'child': child.to_dict(),
            'family': {},
            'representatives': []
        }
        
        if family:
            response['family'] = {
                'address': family.address,
                'city': family.city,
                'province': family.province,
                'sector': family.sector,
                'neighborhood': family.neighborhood,
                'phone_primary': family.phone_primary,
                'phone_secondary': family.phone_secondary,
                'emergency_contact_name': family.emergency_contact_name,
                'emergency_contact_phone': family.emergency_contact_phone,
                'emergency_contact_relationship': family.emergency_contact_relationship,
                'residency_years': family.residency_years,
                'previous_address': family.previous_address,
                'previous_city': family.previous_city,
                # Socioeconomic
                'housing_type': family.housing_type,
                'employment_type': family.employment_type,
                'monthly_income_range': family.monthly_income_range,
                'household_type': family.household_type,
                'economic_condition': family.economic_condition,
                'geographic_zone': family.geographic_zone,
                'ethnic_identity': family.ethnic_identity,
                'has_disability': family.has_disability,
                'disability_detail': family.disability_detail,
                'mobility_status': family.mobility_status,
                'migrant_origin': family.migrant_origin,
                'social_risks': family.social_risks
            }
            
            response['representatives'] = [{
                'id': r.id,
                'first_name': r.first_name,
                'last_name': r.last_name,
                'full_name': r.full_name,
                'cedula': r.cedula,
                'relationship': r.relationship,
                'phone': r.phone,
                'email': r.email,
                'occupation': r.occupation,
                'workplace': r.workplace,
                'is_primary': r.is_primary,
                'birth_place': r.birth_place,
                'birth_province': r.birth_province,
                'nationality': r.nationality
            } for r in representatives]

        # Datos del centro, educadora y coordinadora
        try:
            from models.user import User
            educator = None
            if child.assigned_educator_id:
                educator = User.query.get(child.assigned_educator_id)
                if educator:
                    response['child']['educator_name'] = educator.full_name
                    response['child']['educator_cedula'] = (getattr(educator, 'cedula', None) or '').strip() or None
            
            # Jornada del centro / programa CMCI
            response['child']['jornada'] = getattr(child, 'jornada', None) or 'Jornada Completa (07:30 – 16:00)'
            
            # Buscar coordinador del centro
            if child.tenant_id:
                from models.user import Role
                coord_role_ids = [r.id for r in Role.query.filter(Role.name.in_(['coordinator', 'center_coordinator', 'coordinador'])).all()]
                coord_query = User.query.filter(
                    User.tenant_id == child.tenant_id,
                    User.role_id.in_(coord_role_ids),
                    User.is_active == True
                )
                if educator:
                    coord_user = coord_query.filter(User.id != educator.id).first() or coord_query.first()
                else:
                    coord_user = coord_query.first()

                if coord_user:
                    response['child']['coordinator_name'] = coord_user.full_name
                    response['child']['coordinator_cedula'] = getattr(coord_user, 'cedula', None)
        except Exception:
            pass

        # Últimas fichas para precargar (vulnerabilidad + socioeconómica).
        # ?include=assessments o siempre liviano: no rompe clientes viejos.
        try:
            from models.cmci import VulnerabilityAssessment, SocioeconomicAssessment
            last_vuln = (VulnerabilityAssessment.query
                         .filter_by(child_id=child.id)
                         .order_by(VulnerabilityAssessment.assessed_at.desc(),
                                   VulnerabilityAssessment.id.desc()).first())
            last_socio = (SocioeconomicAssessment.query
                          .filter_by(child_id=child.id)
                          .order_by(SocioeconomicAssessment.assessed_at.desc(),
                                    SocioeconomicAssessment.id.desc()).first())

            def _ser_v(r):
                if not r:
                    return None
                return {'id': r.id, 'code': r.code,
                        'assessed_at': r.assessed_at.isoformat() if r.assessed_at else None,
                        'total': r.total, 'level': getattr(r, 'level', None),
                        'priority': getattr(r, 'priority', None),
                        'semaphore': getattr(r, 'semaphore', None),
                        'protection_alert': getattr(r, 'protection_alert', None),
                        'status': getattr(r, 'status', None),
                        'answers': r.answers, 'scores': r.scores,
                        'subtotals': r.subtotals}

            def _ser_s(r):
                if not r:
                    return None
                return {'id': r.id, 'code': r.code,
                        'assessed_at': r.assessed_at.isoformat() if r.assessed_at else None,
                        'total': r.total, 'classification': getattr(r, 'classification', None),
                        'per_capita': getattr(r, 'per_capita', None),
                        'incomes': r.incomes, 'expenses': r.expenses,
                        'subscores': r.subscores}
            response['last_vulnerability'] = _ser_v(last_vuln)
            response['last_socioeconomic'] = _ser_s(last_socio)
        except Exception:
            response['last_vulnerability'] = None
            response['last_socioeconomic'] = None

        # Último registro de salud / crecimiento antropométrico, vacunas y perfil médico
        try:
            from models.health import HealthRecord, MedicalProfile, Vaccine
            last_health = (HealthRecord.query
                           .filter_by(child_id=child.id)
                           .order_by(HealthRecord.record_date.desc(), HealthRecord.id.desc()).first())
            response['last_health'] = last_health.to_dict() if last_health else None

            # Registro con medidas antropométricas reales (no usar uno sin peso/talla)
            last_growth = (HealthRecord.query
                           .filter_by(child_id=child.id)
                           .filter((HealthRecord.weight.isnot(None)) | (HealthRecord.height.isnot(None)))
                           .order_by(HealthRecord.record_date.desc(), HealthRecord.id.desc()).first())
            response['last_growth'] = last_growth.to_dict() if last_growth else None

            med_profile = MedicalProfile.query.filter_by(child_id=child.id).first()
            response['medical_profile'] = med_profile.to_dict() if med_profile else None

            vaccines = Vaccine.query.filter_by(child_id=child.id).order_by(Vaccine.date_applied.desc()).all()
            response['vaccines'] = [v.to_dict() for v in vaccines]
            response['vaccine_summary'] = _vaccine_summary(vaccines)
        except Exception:
            response['last_health'] = None
            response['last_growth'] = None
            response['medical_profile'] = None
            response['vaccines'] = []
            response['vaccine_summary'] = None

        # Últimos hitos / evaluación IDII
        try:
            from models.milestone import Milestone
            milestones = (Milestone.query
                          .filter_by(child_id=child.id)
                          .order_by(Milestone.record_date.desc(), Milestone.id.desc())
                          .limit(60).all())
            response['milestones'] = [m.to_dict() for m in milestones] if hasattr(Milestone, 'to_dict') else [
                {
                    'id': m.id,
                    'record_date': m.record_date.isoformat() if m.record_date else None,
                    'domain': m.domain,
                    'milestone_description': m.milestone_description,
                    'achievement_level': m.achievement_level,
                    'achievement_percentage': m.achievement_percentage,
                    'period': getattr(m, 'period', None),
                    'notes': getattr(m, 'notes', None)
                } for m in milestones
            ]

            # Para el resumen se usan todos los hitos del niño, no solo los 60 últimos.
            all_milestones = (Milestone.query
                              .filter_by(child_id=child.id)
                              .order_by(Milestone.record_date.desc(), Milestone.id.desc()).all())
            response['idii_summary'] = _aggregate_idii(all_milestones)
        except Exception:
            response['milestones'] = []
            response['idii_summary'] = None

        # Configuración institucional de la licencia asociada al centro del niño
        try:
            license_obj = child.tenant.license if child.tenant and child.tenant.license else None
            if license_obj:
                response['license'] = {
                    'id': license_obj.id,
                    'name': license_obj.name,
                    'legal_name': license_obj.legal_name,
                    'institutions_header': license_obj.institutions_header,
                    'project_name': license_obj.project_name,
                    'convenio_text': license_obj.convenio_text,
                    'finalidad_text': license_obj.finalidad_text,
                    'poblacion_text': license_obj.poblacion_text,
                    'objetivo_text': license_obj.objetivo_text,
                    'servicios_text': license_obj.servicios_text,
                    'print_footer_note': license_obj.print_footer_note,
                    'header_banner_path': license_obj.header_banner_path,
                    'footer_banner_path': license_obj.footer_banner_path,
                }
            else:
                response['license'] = None
        except Exception:
            response['license'] = None

        return jsonify(response), 200
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@children_bp.route('', methods=['POST'])
@tenant_required
def create_child():
    """
    Create new child with full family and representative data.
    - License Admin: Can specify 'tenant_id' in body.
    - Regular User: Uses current context 'tenant_id'.
    """
    try:
        db.session.rollback() # Preventive
        current_user = TenantContext.get_current_user()
        data = request.get_json()
        
        # 1. Determine Tenant ID
        tenant_id = None
        from utils.role_helpers import is_multi_center_role
        if is_multi_center_role(current_user):
            tenant_id = data.get('tenant_id')
            if not tenant_id:
                return jsonify({'error': 'Usuario multi-centro debe especificar tenant_id'}), 400
            # Verify license scope (optional but recommended)
        else:
            tenant_id = TenantContext.get_current_tenant_id()
        
        # Normalizar género: aceptar M/F además de masculino/femenino
        gender_raw = data.get('gender', 'masculino')
        gender_map = {'m': 'masculino', 'f': 'femenino', 'masculino': 'masculino', 'femenino': 'femenino'}
        gender = gender_map.get(gender_raw.lower().strip(), None)
        if not gender:
            return jsonify({'error': f'Género no válido: "{gender_raw}". Use masculino o femenino'}), 400
            
        # 2. Create Family (Address & Socioeconomic)
        # Check if family_id is provided (linking to existing family)
        family_id = data.get('family_id')
        
        if not family_id:
            family = Family(
                tenant_id=tenant_id,
                # Address
                address=data.get('family_address'),
                city=data.get('family_city'),
                province=data.get('family_province'),
                sector=data.get('family_sector'),
                neighborhood=data.get('family_neighborhood'),
                phone_primary=data.get('family_phone_primary'),
                phone_secondary=data.get('family_phone_secondary'),
                residency_years=data.get('residency_years'),
                previous_address=data.get('previous_address'),
                previous_city=data.get('previous_city'),
                # Socioeconomic
                housing_type=data.get('housing_type'),
                employment_type=data.get('employment_type'),
                monthly_income_range=data.get('monthly_income_range'),
                household_type=data.get('household_type'),
                economic_condition=data.get('economic_condition'),
                geographic_zone=data.get('geographic_zone'),
                ethnic_identity=data.get('ethnic_identity'),
                has_disability=data.get('has_disability', False),
                disability_detail=data.get('disability_detail'),
                mobility_status=data.get('mobility_status', 'no_aplica'),
                migrant_origin=data.get('migrant_origin'),
                social_risks=data.get('social_risks', []),
                emergency_contact_name=data.get('emergency_contact_name'),
                emergency_contact_phone=data.get('emergency_contact_phone'),
                emergency_contact_relationship=data.get('emergency_contact_relationship')
            )
            db.session.add(family)
            db.session.flush()
            family_id = family.id
            
            # 3. Create Representatives (if new family)
            representatives_data = data.get('representatives', [])
            for rep_data in representatives_data:
                # Map relationship
                relationship = rep_data.get('relationship', 'otro').lower()
                
                representative = Representative(
                    family_id=family.id,
                    first_name=rep_data.get('first_name', ''),
                    last_name=rep_data.get('last_name', ''),
                    cedula=rep_data.get('cedula') if rep_data.get('cedula') else None,
                    relationship=relationship,
                    phone=rep_data.get('phone'),
                    email=rep_data.get('email'),
                    occupation=rep_data.get('occupation'),
                    workplace=rep_data.get('workplace'),
                    # Origins
                    birth_place=rep_data.get('birth_place'),
                    birth_province=rep_data.get('birth_province'),
                    nationality=rep_data.get('nationality', 'Ecuatoriana'),
                    is_primary=rep_data.get('is_primary', False)
                )
                db.session.add(representative)
        
        # 4. Create Child
        # Parse birth_date safely
        birth_date_str = data.get('birth_date')
        if not birth_date_str:
             return jsonify({'error': 'Fecha de nacimiento es requerida'}), 400
        
        try:
            parsed_birth_date = datetime.strptime(birth_date_str, '%Y-%m-%d').date()
        except ValueError:
            return jsonify({'error': f'Formato de fecha inválido: "{birth_date_str}". Use YYYY-MM-DD'}), 400
             
        enrollment_date_raw = (data.get('enrollment_date') or '').strip() if isinstance(data.get('enrollment_date'), str) else data.get('enrollment_date')
        if enrollment_date_raw:
            try:
                parsed_enrollment_date = datetime.strptime(str(enrollment_date_raw)[:10], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({'error': f'Formato de fecha de ingreso inválido: "{enrollment_date_raw}". Use YYYY-MM-DD'}), 400
        else:
            parsed_enrollment_date = date.today()

        if parsed_enrollment_date < parsed_birth_date:
            return jsonify({'error': 'La fecha de ingreso al servicio no puede ser anterior a la fecha de nacimiento'}), 400
        
        assigned_educator_id = None
        if _can_assign_educator(current_user) and 'assigned_educator_id' in data and data['assigned_educator_id']:
            eid = data['assigned_educator_id']
            educator = User.query.filter_by(id=eid, tenant_id=tenant_id, is_active=True).first()
            if not educator:
                return jsonify({'error': 'Educadora no válida o no pertenece al centro'}), 400
            from models.user import Role
            if educator.role_id not in [r.id for r in Role.query.filter(Role.name.in_(['educadora', 'educator'])).all()]:
                return jsonify({'error': 'El usuario seleccionado no es educadora'}), 400
            tenant = Tenant.query.get(tenant_id)
            max_per = getattr(tenant, 'max_children_per_educator', 10) or 10
            count = Child.query.filter_by(tenant_id=tenant_id, assigned_educator_id=eid, status='activo').count()
            if count >= max_per:
                return jsonify({'error': f'La educadora ya tiene el máximo de niños asignados ({max_per})'}), 400
            assigned_educator_id = eid
        
        # Verificar cédula duplicada antes de intentar insertar
        cedula_val = data.get('cedula') if data.get('cedula') else None
        if cedula_val:
            existing_child = Child.query.filter_by(cedula=cedula_val).first()
            if existing_child:
                if existing_child.tenant_id == tenant_id:
                    status_text = {
                        'activo': 'Activo',
                        'inactivo': 'Inactivo',
                        'egresado': 'Egresado',
                        'lista_espera': 'Lista de Espera'
                    }.get(existing_child.status, existing_child.status)
                    
                    msg = f"El niño ya está registrado en este centro (Estado: {status_text}). "
                    if existing_child.status == 'activo' and not existing_child.assigned_educator_id:
                        msg += "Sin embargo, no tiene una educadora asignada, por lo que podría no aparecer en su padrón."
                    elif existing_child.status != 'activo':
                        msg += "Puede editar el registro existente o cambiar su estado desde la lista de niños usando el filtro correspondiente."
                else:
                    msg = "El niño ya se encuentra registrado en la plataforma en otro centro. Solicite un traslado."
                
                return jsonify({
                    'error': msg,
                    'existing_child_id': existing_child.id,
                    'existing_status': existing_child.status
                }), 400
        
        child = Child(
            tenant_id=tenant_id,
            family_id=family_id,
            first_name=data['first_name'],
            last_name=data['last_name'],
            birth_date=parsed_birth_date,
            gender=gender,
            enrollment_date=parsed_enrollment_date,
            cedula=cedula_val,
            blood_type=data.get('blood_type'),
            allergies=data.get('allergies'),
            medical_conditions=data.get('medical_conditions'),
            special_needs=data.get('special_needs'),
            assigned_group=data.get('assigned_group'),
            status=data.get('status', 'activo').lower(),
            assigned_educator_id=assigned_educator_id
        )
        
        db.session.add(child)
        db.session.commit()
        
        # Send email to assigned educator (non-blocking)
        if assigned_educator_id:
            try:
                from services.email_service import EmailService
                educator = User.query.get(assigned_educator_id)
                license_id = EmailService._get_license_id_from_tenant(tenant_id)
                if educator and license_id:
                    center_name = child.tenant.name if child.tenant else 'Centro'
                    html = EmailService.template_child_assigned(
                        educator_name=f"{educator.first_name} {educator.last_name}",
                        child_name=f"{child.first_name} {child.last_name}",
                        center_name=center_name
                    )
                    EmailService.send_email(license_id, educator.email, "Nueva Asignación de Niño/a", html)
            except Exception as email_err:
                import logging
                logging.getLogger(__name__).warning(f"Email to educator failed: {email_err}")
        
        return jsonify({
            'message': 'Niño registrado exitosamente',
            'child': child.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        import traceback
        print(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@children_bp.route('/<int:child_id>', methods=['PUT'])
@tenant_required
def update_child(child_id):
    """Update child information. Educator can only update their assigned children."""
    try:
        db.session.rollback() # Preventive
        current_user = TenantContext.get_current_user()
        
        from utils.role_helpers import is_multi_center_role
        if is_multi_center_role(current_user):
            child = Child.query.get(child_id)
        elif current_user.role.name in ['educadora', 'educator']:
            tenant_id = TenantContext.get_current_tenant_id()
            child = Child.query.filter_by(
                id=child_id, tenant_id=tenant_id, assigned_educator_id=current_user.id
            ).first()
        else:
            tenant_id = TenantContext.get_current_tenant_id()
            child = Child.query.filter_by(id=child_id, tenant_id=tenant_id).first()
        
        if not child:
            return jsonify({'error': 'Niño no encontrado'}), 404
        
        # Roles autorizados para gestionar y actualizar ficha/estado de niños
        allowed_child_managers = [
            'license_admin', 'supervisor', 'center_coordinator', 'coordinator',
            'educadora', 'educator', 'psychologist', 'social_worker', 'doctor', 'administrative'
        ]
        if current_user.role.name not in allowed_child_managers and not current_user.has_permission('manage_center'):
            return jsonify({'error': 'Permiso denegado'}), 403
        
        data = request.get_json()
        
        # assigned_educator_id: solo coordinador o license_admin pueden cambiarlo
        if 'assigned_educator_id' in data:
            if not _can_assign_educator(current_user):
                pass  # ignore field
            else:
                eid = data['assigned_educator_id']
                if eid is None or eid == '':
                    child.assigned_educator_id = None
                else:
                    from models.user import Role
                    educator = User.query.filter_by(id=eid, tenant_id=child.tenant_id, is_active=True).first()
                    if not educator or educator.role_id not in [r.id for r in Role.query.filter(Role.name.in_(['educadora', 'educator'])).all()]:
                        return jsonify({'error': 'Educadora no válida'}), 400
                    tenant = Tenant.query.get(child.tenant_id)
                    max_per = getattr(tenant, 'max_children_per_educator', 10) or 10
                    count = Child.query.filter_by(tenant_id=child.tenant_id, assigned_educator_id=eid, status='activo').count()
                    if child.assigned_educator_id != eid and count >= max_per:
                        return jsonify({'error': f'La educadora ya tiene el máximo de niños asignados ({max_per})'}), 400
                    child.assigned_educator_id = eid
        
        # 1. Update Child Fields
        for field in ['first_name', 'last_name', 'cedula', 'blood_type', 
                      'allergies', 'medical_conditions', 'special_needs', 
                      'assigned_group', 'status', 'gender', 'exit_reason', 'exit_notes']:
            if field in data:
                val = data[field]
                if field == 'cedula' and not val:
                    val = None
                setattr(child, field, val)
                
        new_birth_date = child.birth_date
        if 'birth_date' in data and data['birth_date']:
            try:
                new_birth_date = datetime.strptime(str(data['birth_date'])[:10], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({'error': f'Formato de fecha de nacimiento inválido: "{data["birth_date"]}". Use YYYY-MM-DD'}), 400

        new_enrollment_date = child.enrollment_date
        if 'enrollment_date' in data:
            raw_enrollment = data['enrollment_date']
            if isinstance(raw_enrollment, str):
                raw_enrollment = raw_enrollment.strip()
            if raw_enrollment:
                try:
                    new_enrollment_date = datetime.strptime(str(raw_enrollment)[:10], '%Y-%m-%d').date()
                except ValueError:
                    return jsonify({'error': f'Formato de fecha de ingreso inválido: "{raw_enrollment}". Use YYYY-MM-DD'}), 400

        new_exit_date = child.exit_date
        if 'exit_date' in data:
            raw_exit = data['exit_date']
            if isinstance(raw_exit, str):
                raw_exit = raw_exit.strip()
            if raw_exit:
                try:
                    new_exit_date = datetime.strptime(str(raw_exit)[:10], '%Y-%m-%d').date()
                except ValueError:
                    return jsonify({'error': f'Formato de fecha de egreso inválido: "{raw_exit}". Use YYYY-MM-DD'}), 400
            else:
                new_exit_date = None

        if new_birth_date and new_enrollment_date and new_enrollment_date < new_birth_date:
            return jsonify({'error': 'La fecha de ingreso al servicio no puede ser anterior a la fecha de nacimiento'}), 400

        if new_exit_date and new_enrollment_date and new_exit_date < new_enrollment_date:
            return jsonify({'error': 'La fecha de egreso no puede ser anterior a la fecha de ingreso al servicio'}), 400

        child.birth_date = new_birth_date
        child.enrollment_date = new_enrollment_date
        child.exit_date = new_exit_date

        # 2. Update or Create Family Fields
        family = child.family
        if not family:
            family = Family(
                tenant_id=child.tenant_id,
                address=data.get('family_address') or data.get('address'),
                city=data.get('family_city') or data.get('city') or 'Guayaquil',
                sector=data.get('family_sector') or data.get('sector'),
                phone_primary=data.get('family_phone_primary') or data.get('phone_primary'),
                emergency_contact_name=data.get('emergency_contact_name'),
                emergency_contact_phone=data.get('emergency_contact_phone')
            )
            db.session.add(family)
            db.session.flush()
            child.family_id = family.id

        if family:
            family_fields = [
                'city', 'province', 'sector', 'neighborhood',
                'phone_primary', 'phone_secondary', 'residency_years',
                'previous_address', 'previous_city', 'housing_type',
                'employment_type', 'monthly_income_range', 'household_type',
                'economic_condition', 'geographic_zone', 'ethnic_identity',
                'has_disability', 'disability_detail', 'mobility_status',
                'migrant_origin', 'social_risks', 'emergency_contact_name', 
                'emergency_contact_phone', 'emergency_contact_relationship'
            ]
            
            # Map 'family_address' to 'address'
            if 'family_address' in data:
                family.address = data['family_address']
            elif 'address' in data:
                family.address = data['address']
            
            # Map prefixed fields (e.g. family_city -> city)
            for key, value in data.items():
                # Direct match
                if key in family_fields and hasattr(family, key):
                     setattr(family, key, value)
                # Prefixed match (family_city -> city)
                elif key.startswith('family_') and key[7:] in family_fields:
                     setattr(family, key[7:], value)

        # 3. Update or Create Primary Representative
        # If representatives array is passed, or if flat rep_* fields exist in data
        representatives_data = data.get('representatives', [])
        primary_data = None
        if representatives_data:
            primary_data = next((r for r in representatives_data if r.get('is_primary')), representatives_data[0])
        elif data.get('rep_first_name') or data.get('rep_last_name'):
            primary_data = {
                'first_name': data.get('rep_first_name', ''),
                'last_name': data.get('rep_last_name', ''),
                'cedula': data.get('rep_cedula'),
                'relationship': data.get('rep_relationship', 'madre'),
                'phone': data.get('rep_phone'),
                'email': data.get('rep_email'),
                'is_primary': True
            }

        if primary_data and family:
            # Find existing primary rep
            rep = Representative.query.filter_by(family_id=family.id, is_primary=True).first()
            if not rep:
                # Fallback to any rep
                rep = Representative.query.filter_by(family_id=family.id).first()
                
            if rep:
                rep.first_name = primary_data.get('first_name', rep.first_name)
                rep.last_name = primary_data.get('last_name', rep.last_name)
                rep.cedula = primary_data.get('cedula') if primary_data.get('cedula') else None
                rep.phone = primary_data.get('phone', rep.phone)
                rep.email = primary_data.get('email', rep.email)
                rep.occupation = primary_data.get('occupation', rep.occupation)
                rep.workplace = primary_data.get('workplace', rep.workplace)
                rel = (primary_data.get('relationship') or rep.relationship or 'madre').lower()
                rel_map = {'mamá': 'madre', 'mama': 'madre', 'papá': 'padre', 'papa': 'padre', 'tía': 'tia', 'tío': 'tio'}
                rep.relationship = rel_map.get(rel, rel)
                rep.birth_place = primary_data.get('birth_place', rep.birth_place)
                rep.birth_province = primary_data.get('birth_province', rep.birth_province)
                rep.nationality = primary_data.get('nationality', rep.nationality)
            else:
                rel = (primary_data.get('relationship') or 'madre').lower()
                rel_map = {'mamá': 'madre', 'mama': 'madre', 'papá': 'padre', 'papa': 'padre', 'tía': 'tia', 'tío': 'tio'}
                new_rep = Representative(
                    family_id=family.id,
                    first_name=primary_data.get('first_name', ''),
                    last_name=primary_data.get('last_name', ''),
                    cedula=primary_data.get('cedula') if primary_data.get('cedula') else None,
                    relationship=rel_map.get(rel, rel),
                    phone=primary_data.get('phone'),
                    email=primary_data.get('email'),
                    occupation=primary_data.get('occupation'),
                    workplace=primary_data.get('workplace'),
                    nationality=primary_data.get('nationality', 'Ecuatoriana'),
                    is_primary=True
                )
                db.session.add(new_rep)

        db.session.commit()
        
        return jsonify({
            'message': 'Niño actualizado exitosamente',
            'child': child.to_dict()
        }), 200
        
    except Exception as e:
        db.session.rollback()
        import traceback
        print(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


# ========================
# REPRESENTATIVES ENDPOINTS
# ========================

@children_bp.route('/<int:child_id>/representatives', methods=['GET'])
@tenant_required
def get_child_representatives(child_id):
    """Get all representatives for a child (via their family)"""
    try:
        current_user = TenantContext.get_current_user()
        child = Child.query.get(child_id)
        
        if not child:
            return jsonify({'error': 'Niño no encontrado'}), 404
        
        # Permission check
        from utils.role_helpers import is_multi_center_role
        if not is_multi_center_role(current_user):
            tenant_id = TenantContext.get_current_tenant_id()
            if child.tenant_id != tenant_id:
                return jsonify({'error': 'No tienes acceso a este niño'}), 403
        
        representatives = Representative.query.filter_by(family_id=child.family_id).all()
        
        return jsonify({
            'representatives': [{
                'id': r.id,
                'first_name': r.first_name,
                'last_name': r.last_name,
                'full_name': r.full_name,
                'cedula': r.cedula,
                'relationship': r.relationship,
                'phone': r.phone,
                'email': r.email,
                'occupation': r.occupation,
                'workplace': r.workplace,
                'is_primary': r.is_primary
            } for r in representatives]
        }), 200
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@children_bp.route('/representatives/<int:rep_id>', methods=['PUT'])
@tenant_required
def update_representative(rep_id):
    """Update a representative's information"""
    db.session.rollback()
    
    try:
        current_user = TenantContext.get_current_user()
        representative = Representative.query.get(rep_id)
        
        if not representative:
            return jsonify({'error': 'Representante no encontrado'}), 404
        
        # Get the family to check tenant access
        family = Family.query.get(representative.family_id)
        if not family:
            return jsonify({'error': 'Familia no encontrada'}), 404
        
        # Find any child in this family to get tenant_id
        child = Child.query.filter_by(family_id=family.id).first()
        if child:
            from utils.role_helpers import is_multi_center_role
            if not is_multi_center_role(current_user):
                tenant_id = TenantContext.get_current_tenant_id()
                if child.tenant_id != tenant_id:
                    return jsonify({'error': 'No tienes acceso a este representante'}), 403
        
        data = request.get_json()
        
        # Update allowed fields
        for field in ['first_name', 'last_name', 'cedula', 'relationship', 
                      'phone', 'email', 'occupation', 'workplace', 'is_primary']:
            if field in data:
                setattr(representative, field, data[field])
        
        # If setting as primary, unset others in the same family
        if data.get('is_primary'):
            Representative.query.filter(
                Representative.family_id == representative.family_id,
                Representative.id != representative.id
            ).update({'is_primary': False})
        
        db.session.commit()
        
        return jsonify({
            'message': 'Representante actualizado exitosamente',
            'representative': {
                'id': representative.id,
                'full_name': representative.full_name,
                'phone': representative.phone,
                'email': representative.email
            }
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@children_bp.route('/representatives/<int:rep_id>', methods=['DELETE'])
@tenant_required
def delete_representative(rep_id):
    """Delete a representative"""
    db.session.rollback()
    
    try:
        current_user = TenantContext.get_current_user()
        representative = Representative.query.get(rep_id)
        
        if not representative:
            return jsonify({'error': 'Representante no encontrado'}), 404
        
        # Check access
        child = Child.query.filter_by(family_id=representative.family_id).first()
        if child:
            from utils.role_helpers import is_multi_center_role
            if not is_multi_center_role(current_user):
                tenant_id = TenantContext.get_current_tenant_id()
                if child.tenant_id != tenant_id:
                    return jsonify({'error': 'No tienes acceso'}), 403
        
        # Don't allow deleting the last representative
        rep_count = Representative.query.filter_by(family_id=representative.family_id).count()
        if rep_count <= 1:
            return jsonify({'error': 'No puedes eliminar el último representante de la familia'}), 400
        
        db.session.delete(representative)
        db.session.commit()
        
        return jsonify({'message': 'Representante eliminado'}), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@children_bp.route('/<int:child_id>/representatives', methods=['POST'])
@tenant_required
def add_representative(child_id):
    """Add a new representative to a child's family"""
    db.session.rollback()
    
    try:
        current_user = TenantContext.get_current_user()
        child = Child.query.get(child_id)
        
        if not child:
            return jsonify({'error': 'Niño no encontrado'}), 404
        
        # Permission check
        from utils.role_helpers import is_multi_center_role
        if not is_multi_center_role(current_user):
            tenant_id = TenantContext.get_current_tenant_id()
            if child.tenant_id != tenant_id:
                return jsonify({'error': 'No tienes acceso'}), 403
        
        data = request.get_json()
        
        representative = Representative(
            family_id=child.family_id,
            first_name=data['first_name'],
            last_name=data['last_name'],
            cedula=data.get('cedula'),
            relationship=data.get('relationship', 'otro'),
            phone=data.get('phone'),
            email=data.get('email'),
            occupation=data.get('occupation'),
            workplace=data.get('workplace'),
            is_primary=data.get('is_primary', False)
        )
        
        db.session.add(representative)
        db.session.commit()
        
        return jsonify({
            'message': 'Representante agregado',
            'representative': {
                'id': representative.id,
                'full_name': representative.full_name
            }
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500
@children_bp.route('/<int:child_id>', methods=['DELETE'])
@tenant_required
def delete_child(child_id):
    """Delete a child and their associated records"""
    db.session.rollback()
    
    try:
        current_user = TenantContext.get_current_user()
        
        # Logic to find child based on role
        from utils.role_helpers import is_multi_center_role
        if is_multi_center_role(current_user):
             child = Child.query.get(child_id)
        else:
             tenant_id = TenantContext.get_current_tenant_id()
             child = Child.query.filter_by(id=child_id, tenant_id=tenant_id).first()
        
        if not child:
            return jsonify({'error': 'Niño no encontrado'}), 404
            
        # Optional: Check for related Application and unlink/delete?
        # For now, we rely on SQLAlchemy cascade for child's direct records (attendance, etc.)
        
        db.session.delete(child)
        db.session.commit()
        
        return jsonify({'message': 'Niño eliminado exitosamente'}), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500
