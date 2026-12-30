"""
Pruebas de memoria, borrado real de historial y bloqueos deterministas de política
en GASTI AI / KindiCore AI (Fase A4).
"""
from datetime import date, timedelta
from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token
from sqlalchemy import text

from models import db
from models.tenant import Tenant
from models.user import Role, User
from models.license import License, LicenseAdmin
from models.child import Child, Family


def _make_app():
    from api.chat import chat_bp
    from api.license_admin import license_admin_bp

    app = Flask(__name__)
    app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['JWT_SECRET_KEY'] = 'test-secret-key-gasti-policy-32bytes!'
    db.init_app(app)
    JWTManager(app)
    app.register_blueprint(chat_bp, url_prefix='/api/chat')
    app.register_blueprint(license_admin_bp, url_prefix='/api/license-admin')
    return app


def _seed_license_admin():
    lic = License(
        name='Proyecto CMCI Guayaquil DASE/GASIBA',
        max_centers=3,
        active_centers=2,
        start_date=date.today() - timedelta(days=30),
        end_date=date.today() + timedelta(days=335),
        status='active',
        agent_name='GASTI AI',
        agent_personality='Eres GASTI AI.',
        agent_allow_whatsapp_sending=True,
        agent_allow_multicenter_view=True,
    )
    db.session.add(lic)
    db.session.flush()

    t1 = Tenant(name='CMCI Bahía', legal_name='GASIBA BH', max_capacity=54, license_id=lic.id, cmci_code='BH')
    t2 = Tenant(name='CMCI Orquídeas', legal_name='GASIBA OR', max_capacity=54, license_id=lic.id, cmci_code='OR')
    role = Role(name='license_admin', description='License Admin')
    db.session.add_all([t1, t2, role])
    db.session.flush()

    admin = User(
        tenant_id=None,
        role_id=role.id,
        email='admin@gasiba.test',
        password_hash='x',
        first_name='Admin',
        last_name='GASIBA',
        is_active=True,
    )
    db.session.add(admin)
    db.session.flush()

    la = LicenseAdmin(license_id=lic.id, user_id=admin.id)
    db.session.add(la)

    for idx, t in enumerate((t1, t2), 1):
        fam = Family(tenant_id=t.id, address='Guayaquil', phone_primary='0991234567')
        db.session.add(fam)
        db.session.flush()
        ch = Child(
            tenant_id=t.id,
            family_id=fam.id,
            first_name=f'Nino{idx}',
            last_name='Prueba',
            birth_date=date(2024, 6, 1),
            enrollment_date=date(2026, 11, 1),
            gender='masculino',
            status='activo',
        )
        db.session.add(ch)

    db.session.commit()
    token = create_access_token(identity=str(admin.id))
    return lic, t1, t2, admin, {'Authorization': f'Bearer {token}'}


def test_clear_chat_history_clears_agent_memory_and_preserves_audit():
    app = _make_app()
    with app.app_context():
        db.create_all()
        lic, _, _, admin, headers = _seed_license_admin()

        db.session.execute(text("""
            CREATE TABLE IF NOT EXISTS conversation_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tenant_id INTEGER,
                user_id INTEGER,
                channel VARCHAR(50),
                sender_identifier VARCHAR(100),
                message_text TEXT,
                agent_response TEXT,
                agent_used VARCHAR(100),
                confidence_score FLOAT,
                database_action TEXT,
                is_cleared BOOLEAN DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """))
        db.session.execute(
            text("""
                INSERT INTO conversation_history
                (tenant_id, user_id, channel, sender_identifier, message_text, agent_response, agent_used)
                VALUES (:tid, :uid, 'web_chat', :sid, 'Dame los 3 centros', 'Tabla previa...', 'GASTI AI')
            """),
            {'tid': lic.id, 'uid': admin.id, 'sid': str(admin.id)},
        )
        db.session.commit()

        client = app.test_client()
        r_before = client.get('/api/chat/history', headers=headers)
        assert r_before.status_code == 200
        assert r_before.get_json()['total'] == 1

        # Borrar historial desde el botón de papelera
        r_del = client.delete('/api/chat/history', headers=headers)
        assert r_del.status_code == 200
        assert r_del.get_json()['success'] is True
        assert r_del.get_json()['cleared'] == 1

        # El endpoint GET /api/chat/history ya no devuelve mensajes viejos
        r_after = client.get('/api/chat/history', headers=headers)
        assert r_after.get_json()['total'] == 0

        # Y el registro de auditoría sigue en BD marcado con is_cleared = 1
        raw_count = db.session.execute(
            text("SELECT COUNT(*) FROM conversation_history WHERE is_cleared = 1")
        ).scalar()
        assert raw_count == 1


def test_deterministic_whatsapp_and_multicenter_locks():
    from agents.tools.messaging_tools import check_messaging_permission
    from agents.tools.attendance_tools import GetAttendanceTodayTool

    app = _make_app()
    with app.app_context():
        db.create_all()
        lic, _, t2, admin, headers = _seed_license_admin()

        # Por defecto: ambos permitidos
        assert check_messaging_permission(admin.id) is True
        att_tool = GetAttendanceTodayTool()
        ok_global = att_tool._run(tenant_id=None, user_id=admin.id, date='2026-12-20')
        assert ok_global['success'] is True
        assert ok_global['total_activos'] == 2

        # 1. Bloqueo vía instrucción en el prompt (como probó el cliente a la 01:28 AM)
        lic.agent_personality = "Regla estricta: Se prohíbe mostrar varios centros a la vez y está prohibido enviar mensajes por WhatsApp."
        db.session.commit()

        assert check_messaging_permission(admin.id) is False
        blocked_global = att_tool._run(tenant_id=None, user_id=admin.id, date='2026-12-20')
        assert blocked_global['success'] is False
        assert blocked_global.get('blocked_by_policy') is True

        # Pero si consulta UN centro específico por nombre o por tenant_id, sí funciona
        ok_single_by_name = att_tool._run(tenant_id=None, center_name='Orquídeas', user_id=admin.id, date='2026-12-20')
        assert ok_single_by_name['success'] is True
        assert ok_single_by_name['total_activos'] == 1

        ok_single_by_id = att_tool._run(tenant_id=t2.id, user_id=admin.id, date='2026-12-20')
        assert ok_single_by_id['success'] is True
        assert ok_single_by_id['total_activos'] == 1

        # 2. Bloqueo vía switches deterministas del endpoint /api/license-admin/customization
        client = app.test_client()
        r_upd = client.put(
            '/api/license-admin/customization',
            headers=headers,
            json={
                'agent_name': 'GASTI AI',
                'agent_personality': 'Eres amable.',
                'agent_allow_whatsapp_sending': False,
                'agent_allow_multicenter_view': False,
            },
        )
        assert r_upd.status_code == 200, r_upd.get_json()
        lic_json = r_upd.get_json()['license']
        assert lic_json['agent_allow_whatsapp_sending'] is False
        assert lic_json['agent_allow_multicenter_view'] is False

        assert check_messaging_permission(admin.id) is False
        blocked_by_switch = att_tool._run(tenant_id=None, user_id=admin.id, date='2026-12-20')
        assert blocked_by_switch['success'] is False
        assert blocked_by_switch.get('blocked_by_policy') is True
