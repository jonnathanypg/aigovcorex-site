"""
Políticas y guardrails deterministas para el Agente Virtual (GASTI AI / KindiCore AI).
Evalúa tanto los interruptores explícitos de la licencia como prohibiciones explícitas
redactadas por el administrador en `agent_personality` (normalizando tildes/diacríticos).
"""
import re
import unicodedata
from typing import Tuple


def _strip_accents(s: str) -> str:
    nfd = unicodedata.normalize("NFD", s or "")
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")


_WHATSAPP_DENY_RE = re.compile(
    r"\b(?:prohib\w*|no\s+permit\w*|no\s+pued\w*|no\s+envi\w*|nunca\s+envi\w*|"
    r"bloquea\w*|deshabilita\w*)\b[^.\n]{0,80}\b(?:enviar\s+mensajes?|mensajes?\s+(?:de\s+|por\s+)?whatsapp|"
    r"enviar\s+whatsapp|difusion(?:es)?)\b",
    re.IGNORECASE,
)

_MULTICENTER_DENY_RE = re.compile(
    r"\b(?:prohib\w*|no\s+mostr\w*|no\s+muestr\w*|no\s+permit\w*|nunca\s+mostr\w*|no\s+list\w*|"
    r"no\s+consolid\w*|bloquea\w*)\b[^.\n]{0,80}\b(?:varios\s+centros|multiples\s+centros|"
    r"todos\s+los\s+centros|tres\s+centros|3\s+centros|mas\s+de\s+un\s+centro)\b",
    re.IGNORECASE,
)


def prompt_denies_whatsapp(prompt_text: str | None) -> bool:
    if not prompt_text:
        return False
    return bool(_WHATSAPP_DENY_RE.search(_strip_accents(prompt_text)))


def prompt_denies_multicenter(prompt_text: str | None) -> bool:
    if not prompt_text:
        return False
    return bool(_MULTICENTER_DENY_RE.search(_strip_accents(prompt_text)))


def evaluate_license_agent_policy(license_record) -> Tuple[bool, bool]:
    """Retorna `(allow_whatsapp_sending, allow_multicenter_view)`."""
    if not license_record:
        return True, True
    raw_wa = getattr(license_record, "agent_allow_whatsapp_sending", None)
    raw_mc = getattr(license_record, "agent_allow_multicenter_view", None)
    allow_wa = True if raw_wa is None else bool(raw_wa)
    allow_mc = True if raw_mc is None else bool(raw_mc)

    prompt = getattr(license_record, "agent_personality", None) or ""
    if prompt_denies_whatsapp(prompt):
        allow_wa = False
    if prompt_denies_multicenter(prompt):
        allow_mc = False
    return allow_wa, allow_mc


def get_policy_for_user(user_id=None, license_id=None) -> Tuple[bool, bool]:
    """Resuelve la política efectiva `(allow_whatsapp, allow_multicenter)` para un usuario o licencia."""
    try:
        from models.license import License
        lic = None
        if license_id:
            lic = License.query.get(int(license_id))
        if not lic and user_id:
            from services.identity_resolver import IdentityResolver
            from utils.role_helpers import get_license_id_for_user
            user = IdentityResolver.get_user_or_virtual(int(user_id))
            if user:
                lid = get_license_id_for_user(user)
                if not lid and getattr(user, "tenant", None):
                    lid = getattr(user.tenant, "license_id", None)
                if lid:
                    lic = License.query.get(int(lid))
        return evaluate_license_agent_policy(lic)
    except Exception:
        return True, True
