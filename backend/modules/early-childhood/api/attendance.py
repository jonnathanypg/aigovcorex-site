from utils.role_helpers import is_multi_center_role
"""Attendance API endpoints"""
from flask import Blueprint, request, jsonify
from middleware.tenant_context import tenant_required, TenantContext
from models import db
from models.attendance import Attendance
from models.child import Child
from datetime import datetime, date
from utils.time_utils import get_today_date, get_current_time

attendance_bp = Blueprint('attendance', __name__, url_prefix='/attendance')


def _educator_child_ids(user, target_date=None, start_date=None, end_date=None):
    """Ids de niños asignados a la educadora (respetando vigencia temporal si se provee fecha)."""
    if user.role.name not in ['educadora', 'educator']:
        return None
    q = Child.query.filter_by(
        tenant_id=user.tenant_id,
        assigned_educator_id=user.id,
    )
    if target_date is not None:
        q = q.filter(Child.active_on_date_clause(target_date))
    elif start_date is not None and end_date is not None:
        q = q.filter(Child.active_in_period_clause(start_date, end_date))
    else:
        q = q.filter(Child.status == 'activo')
    return [c.id for c in q.all()]

@attendance_bp.route('', methods=['GET'])
@tenant_required
def get_attendance():
    """Get attendance records"""
    try:
        current_user = TenantContext.get_current_user()
        # Use Dynamic Timezone for default date
        today_date = get_today_date(current_user).isoformat()
        date_str = request.args.get('date', today_date)
        attendance_date = datetime.strptime(date_str, '%Y-%m-%d').date()
        
        query = Attendance.query.join(Child, Attendance.child_id == Child.id).filter(
            Attendance.date == attendance_date,
            Child.active_on_date_clause(attendance_date),
        )
        
        if is_multi_center_role(current_user):
            from models.license import LicenseAdmin
            from models.tenant import Tenant
            
            requested_tenant_id = request.args.get('tenant_id')
            lic_admin = LicenseAdmin.query.filter_by(user_id=current_user.id).first()
            
            # Base filter: tenants in license
            query = query.join(Tenant, Attendance.tenant_id == Tenant.id).filter(Tenant.license_id == lic_admin.license_id)
            
            if requested_tenant_id and requested_tenant_id != 'all':
                query = query.filter(Attendance.tenant_id == requested_tenant_id)
        elif current_user.role.name in ['educadora', 'educator']:
            tenant_id = TenantContext.get_current_tenant_id()
            query = query.filter(Attendance.tenant_id == tenant_id)
            child_ids = _educator_child_ids(current_user, target_date=attendance_date)
            if child_ids:
                query = query.filter(Attendance.child_id.in_(child_ids))
            else:
                query = query.filter(db.false())
        else:
            tenant_id = TenantContext.get_current_tenant_id()
            query = query.filter(Attendance.tenant_id == tenant_id)
            
        records = query.all()
        return jsonify({'attendance': [r.to_dict() for r in records]}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@attendance_bp.route('', methods=['POST'])
@tenant_required
def mark_attendance():
    """Mark attendance"""
    data = request.get_json()
    child_id = data.get('child_id')
    user = TenantContext.get_current_user()
    
    if is_multi_center_role(user):
        from models.tenant import Tenant
        from models.license import LicenseAdmin
        
        # Verify access
        child = Child.query.get(child_id)
        if not child:
            return jsonify({'error': 'Niño no encontrado'}), 404
            
        lic_admin = LicenseAdmin.query.filter_by(user_id=user.id).first()
        if not lic_admin:
            return jsonify({'error': 'No autorizado'}), 403
            
        tenant = Tenant.query.get(child.tenant_id)
        if not tenant or tenant.license_id != lic_admin.license_id:
            return jsonify({'error': 'No tienes acceso a este niño'}), 403
            
        tenant_id = child.tenant_id
    else:
        tenant_id = TenantContext.get_current_tenant_id()
        child = Child.query.get(child_id)
        if not child:
            return jsonify({'error': 'Niño no encontrado'}), 404
        if user.role.name in ['educadora', 'educator']:
            if child.assigned_educator_id != user.id:
                return jsonify({'error': 'Solo puede registrar asistencia de sus niños asignados'}), 403
        # Ensure tenant_id always matches child's center
        if child.tenant_id:
            tenant_id = child.tenant_id

    target_date = datetime.strptime(data.get('date', get_today_date(user).isoformat()), '%Y-%m-%d').date()
    if child.enrollment_date and target_date < child.enrollment_date:
        return jsonify({
            'error': f'No se puede registrar asistencia el {target_date.isoformat()} porque el niño/a ingresó el {child.enrollment_date.isoformat()}'
        }), 400
    if child.exit_date and target_date > child.exit_date:
        return jsonify({
            'error': f'No se puede registrar asistencia el {target_date.isoformat()} porque el niño/a egresó el {child.exit_date.isoformat()}'
        }), 400
    if not child.is_active_on_date(target_date):
        return jsonify({
            'error': f'El niño/a no se encuentra vigente para asistencia en la fecha {target_date.isoformat()}'
        }), 400
    status = data['status']
    
    # Prevenir UniqueConstraint error con Upsert
    attendance = Attendance.query.filter_by(
        child_id=child_id,
        date=target_date
    ).first()
    
    if attendance:
        attendance.status = status
        attendance.registered_by_id = user.id
        attendance.tenant_id = tenant_id
    else:
        attendance = Attendance(
            tenant_id=tenant_id,
            child_id=child_id,
            date=target_date,
            status=status,
            registered_by_id=user.id
        )
        db.session.add(attendance)
        
    # Procesar hora de llegada y notas
    if status in ('presente', 'tardanza'):
        input_time = data.get('arrival_time')
        if input_time:
            # Soporta formato HH:MM o HH:MM:SS
            attendance.arrival_time = datetime.strptime(input_time[:5], '%H:%M').time()
        elif not attendance.arrival_time:
            # Solo asignar hora actual si es nuevo o no tenía
            cur_t = get_current_time(user)
            attendance.arrival_time = cur_t.time() if hasattr(cur_t, 'time') else cur_t
        # Limpiar razón de ausencia si cambia de ausente a presente
        attendance.notes = None
    elif status in ('ausente', 'justificado'):
        attendance.arrival_time = None
        if data.get('notes'):
            attendance.notes = data.get('notes')
            
    db.session.commit()
    
    return jsonify({'message': 'Asistencia registrada', 'attendance': attendance.to_dict()}), 201


@attendance_bp.route('/range', methods=['GET'])
@tenant_required
def get_attendance_range():
    """Get attendance for a date range"""
    try:
        current_user = TenantContext.get_current_user()
        start = request.args.get('start_date')
        end = request.args.get('end_date')
        
        if not start or not end:
            return jsonify({'error': 'start_date y end_date son requeridos'}), 400
        
        start_date = datetime.strptime(start, '%Y-%m-%d').date()
        end_date = datetime.strptime(end, '%Y-%m-%d').date()
        
        query = Attendance.query.filter(
            Attendance.date >= start_date,
            Attendance.date <= end_date
        )
        
        if is_multi_center_role(current_user):
            from models.license import LicenseAdmin
            from models.tenant import Tenant
            
            requested_tenant_id = request.args.get('tenant_id')
            lic_admin = LicenseAdmin.query.filter_by(user_id=current_user.id).first()
            
            # Base filter
            query = query.join(Tenant).filter(Tenant.license_id == lic_admin.license_id)
            
            if requested_tenant_id and requested_tenant_id != 'all':
                query = query.filter(Attendance.tenant_id == requested_tenant_id)
        elif current_user.role.name in ['educadora', 'educator']:
            tenant_id = TenantContext.get_current_tenant_id()
            query = query.filter_by(tenant_id=tenant_id)
            child_ids = _educator_child_ids(current_user, start_date=start_date, end_date=end_date)
            if child_ids:
                query = query.filter(Attendance.child_id.in_(child_ids))
            else:
                query = query.filter(db.false())
        else:
            tenant_id = TenantContext.get_current_tenant_id()
            query = query.filter_by(tenant_id=tenant_id)
            
        records = query.order_by(Attendance.date.desc()).all()
        
        return jsonify({'attendance': [r.to_dict() for r in records]}), 200
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@attendance_bp.route('/reset', methods=['DELETE', 'POST'])
@tenant_required
def reset_attendance():
    """
    Reset/delete attendance records.
    Permissions:
      - License admin / Super admin / Admin can reset at global level (all license centers),
        at specific center level, or for an individual child.
      - Center coordinator / Director can reset for their own tenant or an individual child in their tenant.
    Query / Body params:
      - date: YYYY-MM-DD (required)
      - child_id: Optional ID of child (individual reset)
      - tenant_id: Optional ID of tenant or 'all' (center or global reset)
    """
    try:
        current_user = TenantContext.get_current_user()
        data = request.get_json(silent=True) or {}
        
        # Date resolution
        date_str = data.get('date') or request.args.get('date')
        if not date_str:
            return jsonify({'error': 'El parámetro date es requerido (formato YYYY-MM-DD)'}), 400
            
        try:
            target_date = datetime.strptime(date_str, '%Y-%m-%d').date()
        except ValueError:
            return jsonify({'error': 'Formato de fecha inválido. Use YYYY-MM-DD'}), 400

        # Parameter resolution
        child_id = data.get('child_id') or request.args.get('child_id')
        if child_id:
            try:
                child_id = int(child_id)
            except (ValueError, TypeError):
                return jsonify({'error': 'child_id debe ser un entero válido'}), 400

        requested_tenant = data.get('tenant_id') or request.args.get('tenant_id')
        role_name = current_user.role.name if (current_user.role and hasattr(current_user.role, 'name')) else ''

        # Authorization check
        allowed_roles = ['super_admin', 'license_admin', 'admin', 'coordinator', 'center_coordinator', 'director']
        if role_name not in allowed_roles and not is_multi_center_role(current_user):
            return jsonify({'error': 'No tienes permisos para restablecer registros de asistencia'}), 403

        # Scenario 1: Individual child reset
        if child_id:
            child = Child.query.get(child_id)
            if not child:
                return jsonify({'error': 'Niño no encontrado'}), 404

            # Verify tenant / license access to this child
            if is_multi_center_role(current_user):
                from models.tenant import Tenant
                from models.license import LicenseAdmin
                lic_admin = LicenseAdmin.query.filter_by(user_id=current_user.id).first()
                if lic_admin:
                    tenant = Tenant.query.get(child.tenant_id)
                    if not tenant or tenant.license_id != lic_admin.license_id:
                        return jsonify({'error': 'No tienes acceso a este niño'}), 403
            else:
                user_tenant_id = TenantContext.get_current_tenant_id()
                if child.tenant_id != user_tenant_id:
                    return jsonify({'error': 'No tienes acceso a los registros de este centro'}), 403

            record = Attendance.query.filter_by(child_id=child_id, date=target_date).first()
            if not record:
                return jsonify({
                    'message': 'No había registro de asistencia para este niño en la fecha indicada',
                    'deleted_count': 0
                }), 200

            db.session.delete(record)
            db.session.commit()
            return jsonify({
                'message': f'Registro de asistencia de {child.full_name} restablecido correctamente',
                'deleted_count': 1,
                'child_id': child_id,
                'date': date_str
            }), 200

        # Scenario 2 & 3: Bulk reset (Center level or Global / All centers in license)
        # Verify permissions for bulk reset
        if is_multi_center_role(current_user):
            from models.tenant import Tenant
            from models.license import LicenseAdmin
            lic_admin = LicenseAdmin.query.filter_by(user_id=current_user.id).first()
            if not lic_admin:
                return jsonify({'error': 'Administrador de licencia no encontrado'}), 403

            license_tenants = Tenant.query.filter_by(license_id=lic_admin.license_id).all()
            license_tenant_ids = [t.id for t in license_tenants]

            if requested_tenant and requested_tenant != 'all':
                try:
                    target_tenant_id = int(requested_tenant)
                except ValueError:
                    return jsonify({'error': 'tenant_id debe ser un entero o "all"'}), 400

                if target_tenant_id not in license_tenant_ids:
                    return jsonify({'error': 'El centro indicado no pertenece a su licencia'}), 403

                # Reset single center
                deleted_count = Attendance.query.filter(
                    Attendance.tenant_id == target_tenant_id,
                    Attendance.date == target_date
                ).delete(synchronize_session=False)
                db.session.commit()

                tenant_obj = next((t for t in license_tenants if t.id == target_tenant_id), None)
                center_name = tenant_obj.name if tenant_obj else f'Centro #{target_tenant_id}'
                return jsonify({
                    'message': f'Asistencia de {center_name} restablecida para la fecha {date_str}',
                    'deleted_count': deleted_count,
                    'tenant_id': target_tenant_id,
                    'scope': 'center',
                    'date': date_str
                }), 200
            else:
                # Global reset across all centers in the license
                if not license_tenant_ids:
                    return jsonify({'message': 'No hay centros asociados a esta licencia', 'deleted_count': 0}), 200

                deleted_count = Attendance.query.filter(
                    Attendance.tenant_id.in_(license_tenant_ids),
                    Attendance.date == target_date
                ).delete(synchronize_session=False)
                db.session.commit()

                return jsonify({
                    'message': f'Asistencia global restablecida ({deleted_count} registros) en todos los centros para la fecha {date_str}',
                    'deleted_count': deleted_count,
                    'scope': 'global',
                    'date': date_str
                }), 200
        else:
            # Single tenant coordinator / admin
            user_tenant_id = TenantContext.get_current_tenant_id()
            deleted_count = Attendance.query.filter(
                Attendance.tenant_id == user_tenant_id,
                Attendance.date == target_date
            ).delete(synchronize_session=False)
            db.session.commit()

            return jsonify({
                'message': f'Asistencia de su centro restablecida ({deleted_count} registros) para la fecha {date_str}',
                'deleted_count': deleted_count,
                'tenant_id': user_tenant_id,
                'scope': 'center',
                'date': date_str
            }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({'error': f'Error al restablecer asistencia: {str(e)}'}), 500


