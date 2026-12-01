"""
Tests para parametrización, visualización y edición de Fecha de Ingreso al Servicio (enrollment_date).
Ejecutar: python3 -m pytest tests/test_enrollment_date.py
"""
import os
import sys
from datetime import date

_HERE = os.path.dirname(os.path.abspath(__file__))
_MOD = os.path.dirname(_HERE)  # backend/modules/early-childhood
if _MOD not in sys.path:
    sys.path.insert(0, _MOD)

from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token
from models import db

import models.license  # noqa: F401
import models.tenant  # noqa: F401
import models.user  # noqa: F401
import models.child  # noqa: F401
import models.attendance  # noqa: F401
import models.nutrition  # noqa: F401
import models.health  # noqa: F401
import models.milestone  # noqa: F401
import models.planning  # noqa: F401
import models.intervention  # noqa: F401
import models.report  # noqa: F401
import models.cmci  # noqa: F401
import models.application  # noqa: F401
import models.document  # noqa: F401


def make_app():
    from api.children import children_bp
    from api.applications import applications_bp

    app = Flask(__name__)
    app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['JWT_SECRET_KEY'] = 'test-secret-key-enrollment-date-32bytes'
    db.init_app(app)
    JWTManager(app)
    app.register_blueprint(children_bp, url_prefix='/api/children')
    app.register_blueprint(applications_bp, url_prefix='/api/applications')
    return app


def seed_coordinator(app):
    from models.tenant import Tenant
    from models.user import User, Role

    role = Role(name='coordinator', description='Coordinadora')
    db.session.add(role)
    db.session.flush()
    tenant = Tenant(name='CMCI Orquídeas', city='Guayaquil')
    db.session.add(tenant)
    db.session.flush()
    user = User(
        tenant_id=tenant.id,
        role_id=role.id,
        email='coord@test.ec',
        first_name='Miryan',
        last_name='Figueroa',
        is_active=True,
    )
    user.set_password('secret123')
    db.session.add(user)
    db.session.commit()
    token = create_access_token(identity=str(user.id))
    return tenant, user, {'Authorization': f'Bearer {token}'}


def test_create_and_update_enrollment_date():
    app = make_app()
    with app.app_context():
        db.create_all()
        tenant, _, headers = seed_coordinator(app)
        client = app.test_client()

        # 1. Crear con fecha de ingreso retroactiva real
        res = client.post(
            '/api/children',
            headers=headers,
            json={
                'first_name': 'Elias Alejandro',
                'last_name': 'Asuncion Renteria',
                'cedula': '0967343625',
                'birth_date': '2024-06-06',
                'enrollment_date': '2025-09-15',
                'gender': 'masculino',
                'status': 'activo',
                'assigned_group': 'Salón 25 - 30',
            },
        )
        assert res.status_code == 201, res.get_json()
        child = res.get_json()['child']
        assert child['enrollment_date'] == '2025-09-15'
        child_id = child['id']

        # 2. Actualizar fecha de ingreso al servicio
        res_upd = client.put(
            f'/api/children/{child_id}',
            headers=headers,
            json={'enrollment_date': '2025-10-01'},
        )
        assert res_upd.status_code == 200, res_upd.get_json()
        assert res_upd.get_json()['child']['enrollment_date'] == '2025-10-01'

        # 3. Verificar que GET /api/children/<id> devuelve la fecha actualizada
        res_get = client.get(f'/api/children/{child_id}', headers=headers)
        assert res_get.status_code == 200
        assert res_get.get_json()['child']['enrollment_date'] == '2025-10-01'

        # 4. Verificar que la matriz de exportación incluye Fecha de Ingreso
        from services.report_generator import ReportGenerator

        matrix = ReportGenerator.generate_children_matrix_report(
            tenant.id, date(2025, 1, 1), date(2026, 12, 31)
        )
        assert 'Fecha de Ingreso' in matrix['headers']
        assert matrix['rows'][0]['fecha_de_ingreso'] == '2025-10-01'


def test_enrollment_date_empty_fallback_and_validations():
    app = make_app()
    with app.app_context():
        db.create_all()
        _, _, headers = seed_coordinator(app)
        client = app.test_client()

        # 1. Crear con enrollment_date vacío "" -> fallback a hoy (no 500)
        res = client.post(
            '/api/children',
            headers=headers,
            json={
                'first_name': 'Santiago Saul',
                'last_name': 'Alcivar Uriarte',
                'cedula': '0967009473',
                'birth_date': '2023-12-07',
                'enrollment_date': '',
                'gender': 'masculino',
                'status': 'activo',
            },
        )
        assert res.status_code == 201, res.get_json()
        child_id = res.get_json()['child']['id']
        assert res.get_json()['child']['enrollment_date'] == date.today().isoformat()

        # 2. Rechazar enrollment_date anterior a birth_date al crear
        res_bad_create = client.post(
            '/api/children',
            headers=headers,
            json={
                'first_name': 'Ana',
                'last_name': 'Perez',
                'birth_date': '2024-06-06',
                'enrollment_date': '2024-01-01',
                'gender': 'femenino',
            },
        )
        assert res_bad_create.status_code == 400

        # 3. Rechazar formato inválido al editar
        res_bad_fmt = client.put(
            f'/api/children/{child_id}',
            headers=headers,
            json={'enrollment_date': '15/01/2026'},
        )
        assert res_bad_fmt.status_code == 400

        # 4. Rechazar enrollment_date anterior a birth_date al editar
        res_bad_upd = client.put(
            f'/api/children/{child_id}',
            headers=headers,
            json={'enrollment_date': '2023-01-01'},
        )
        assert res_bad_upd.status_code == 400

        # 5. Establecer fecha de egreso y luego rechazar enrollment_date posterior a exit_date
        res_exit = client.put(
            f'/api/children/{child_id}',
            headers=headers,
            json={
                'status': 'egresado',
                'enrollment_date': '2025-01-10',
                'exit_date': '2025-06-30',
            },
        )
        assert res_exit.status_code == 200, res_exit.get_json()

        res_conflict = client.put(
            f'/api/children/{child_id}',
            headers=headers,
            json={'enrollment_date': '2025-07-05'},
        )
        assert res_conflict.status_code == 400


def test_approve_application_custom_enrollment_date():
    from models.child import Child, Family
    from models.application import Application

    app = make_app()
    with app.app_context():
        db.create_all()
        tenant, _, headers = seed_coordinator(app)
        fam = Family(tenant_id=tenant.id, address='Guasmo Sur')
        db.session.add(fam)
        db.session.flush()
        child = Child(
            tenant_id=tenant.id,
            family_id=fam.id,
            first_name='Mateo',
            last_name='Castro',
            birth_date=date(2024, 2, 10),
            gender='masculino',
            enrollment_date=date.today(),
            status='lista_espera',
        )
        db.session.add(child)
        db.session.flush()
        application = Application(
            center_id=tenant.id,
            tenant_id=tenant.id,
            child_id=child.id,
            status='pending',
        )
        db.session.add(application)
        db.session.commit()

        client = app.test_client()

        # Rechazar fecha anterior al nacimiento
        res_bad = client.post(
            f'/api/applications/{application.id}/approve',
            headers=headers,
            json={'enrollment_date': '2023-12-01'},
        )
        assert res_bad.status_code == 400

        # Aprobar con fecha de ingreso real
        res_ok = client.post(
            f'/api/applications/{application.id}/approve',
            headers=headers,
            json={'enrollment_date': '2025-08-20', 'notes': 'Aprobado con fecha real'},
        )
        assert res_ok.status_code == 200, res_ok.get_json()
        db.session.refresh(child)
        assert child.status == 'activo'
        assert child.enrollment_date == date(2025, 8, 20)

