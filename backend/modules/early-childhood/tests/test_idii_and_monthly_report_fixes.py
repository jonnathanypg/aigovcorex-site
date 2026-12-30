"""Tests de regresión para los 2 casos reportados el 29-30/12/2026:
1. Seguimiento IDII: Párraga Marcillo, Nayib Dwayne (27/05/2023) recibe rango 36-42m
   tanto a 2026-12-11 (42.47m) como a 2026-12-29 (43.1m), nunca preguntas de 48-60m.
2. Informe Mensual Educadora: conteo de nutrición incluye ChildNutritionalAssessment
   además de NutritionDaily, y PUT /api/cmci/monthly-reports/<id> permite editar Sección 4.
"""
import os
import sys
from datetime import date

from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from models import db
from models.tenant import Tenant
from models.user import Role, User
from models.child import Child, Family
from models.nutrition import ChildNutritionalAssessment
import models.cmci  # noqa: F401 (registra tabla monthly_reports)
from services.milestones_catalog import get_milestones_for_age
from services.monthly_report_service import MonthlyReportService
from api.milestones import milestones_bp
from api.cmci_reports import cmci_reports_bp


def _make_app():
    app = Flask(__name__)
    app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///:memory:"
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["JWT_SECRET_KEY"] = "test-secret-key-for-idii-monthly-report"
    db.init_app(app)
    JWTManager(app)
    app.register_blueprint(milestones_bp, url_prefix="/api/milestones")
    app.register_blueprint(cmci_reports_bp, url_prefix="/api/cmci")
    with app.app_context():
        db.create_all()
        t = Tenant(name="CMCI Orquídeas", legal_name="CMCI Orquídeas", ruc="0999999999002")
        r = Role(name="educator", description="Educadora")
        db.session.add_all([t, r])
        db.session.flush()
        u = User(tenant_id=t.id, role_id=r.id, email="edu@test.ec", password_hash="x",
                 first_name="Lucía", last_name="Pérez", is_active=True)
        db.session.add(u)
        db.session.flush()
        fam = Family(tenant_id=t.id, address="Orquídeas Mz 1")
        db.session.add(fam)
        db.session.flush()
        c = Child(
            tenant_id=t.id,
            family_id=fam.id,
            first_name="NAYIB DWAYNE",
            last_name="PARRAGA MARCILLO",
            birth_date=date(2023, 5, 27),
            gender="masculino",
            enrollment_date=date(2026, 1, 10),
            status="activo",
        )
        db.session.add(c)
        db.session.flush()
        # Evaluación nutricional (antropometría) dentro del período
        na = ChildNutritionalAssessment(
            tenant_id=t.id,
            child_id=c.id,
            assessment_date=date(2026, 12, 15),
            weight_kg=15.2,
            height_cm=99.0,
        )
        db.session.add(na)
        db.session.commit()
    return app


def test_idii_catalog_for_42_to_48_months_stays_in_36_42():
    cat_42_4 = get_milestones_for_age(42.47)
    cat_43_1 = get_milestones_for_age(43.1)
    assert "36" in cat_42_4["age_range_label"]
    assert "36" in cat_43_1["age_range_label"]
    assert "Escribe su nombre" not in cat_43_1["milestones"]["expresion_corporal"]
    assert "Salta con ambos pies desde una altura pequeña (hasta 30 cm)." in cat_43_1["milestones"]["expresion_corporal"]


def test_idii_catalog_endpoint_respects_record_date():
    app = _make_app()
    with app.app_context():
        u = User.query.filter_by(email="edu@test.ec").first()
        c = Child.query.first()
        token = create_access_token(identity=str(u.id))
        client = app.test_client()

        resp = client.get(
            f"/api/milestones/catalog/child/{c.id}?record_date=2026-12-11",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 200
        body = resp.get_json()
        assert "Escribe su nombre" not in body["catalog"]["milestones"]["expresion_corporal"]
        assert "Salta con ambos pies desde una altura pequeña (hasta 30 cm)." in body["catalog"]["milestones"]["expresion_corporal"]


def test_monthly_report_counts_nutritional_assessments_and_allows_editing_conclusions():
    app = _make_app()
    with app.app_context():
        u = User.query.filter_by(email="edu@test.ec").first()
        token = create_access_token(identity=str(u.id))
        client = app.test_client()

        report = MonthlyReportService.compose_and_save(
            educator_id=u.id,
            report_type="educadora",
            period_start=date(2026, 11, 30),
            period_end=date(2026, 12, 29),
            tenant_id=u.tenant_id,
            redact_with_llm=False,
        )
        assert report.payload["registros_nutricion"] >= 1
        assert "Nutrición: 1 registros." in report.conclusions_auto

        custom_text = "Durante diciembre los niños fortalecieron su autonomía, alimentación saludable y vínculos afectivos."
        upd = client.put(
            f"/api/cmci/monthly-reports/{report.id}",
            headers={"Authorization": f"Bearer {token}"},
            json={"conclusions_auto": custom_text},
        )
        assert upd.status_code == 200, upd.get_json()
        assert upd.get_json()["conclusions_auto"] == custom_text
        assert upd.get_json()["print_view"]["conclusions_auto"] == custom_text
