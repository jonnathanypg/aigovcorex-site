# 📋 AUDITORÍA Y DIAGNÓSTICO COMPLETO — ESTADO ACTUAL EN VPS (AI GOVCOREX)
**Fecha de corte:** 2026-12-03 01:05 CET | **Entorno:** VPS Producción (`/root/aigovcorex`) | **Ramas:** `main` ↔ `dev` ↔ `origin`

---

## 1. RESUMEN EJECUTIVO (2026-12-03)

El sistema **AI GovCoreX OS** se encuentra **operativo** en sus 4 servicios PM2 y con actividad real diaria en producción (8 usuarios activos hoy, 142 fichas de niños actualizadas, 18 fichas CMCI creadas). Sin embargo, el análisis de logs de las últimas 24h detectó **3 hallazgos críticos** que requieren atención antes de seguir escalando:

1. **Error 500 recurrente en `/api/license-admin/users/76`** (13 fallos consecutivos entre `21:33:29` y `21:35:05` del 2026-12-02).
2. **Desconexión permanente de WhatsApp (`aigovcorex-whatsapp`)**: la sesión `[1]` (`593981106749:9@s.whatsapp.net`) cayó por `408 Connection was lost` / `500 Stream Errored (ack)` y detuvo la reconexión automática (`Max QR attempts reached. Waiting for frontend init.`).
3. **Alerta de seguridad a nivel VPS**: existe una entrada sospechosa en `crontab -l` (`@reboot cd /var/tmp && nohup ./cpu-logind -c config.json >/dev/null 2>&1 &`), compatible con persistencia no autorizada / cryptominer.

---

## 2. ESTADO DE SERVICIOS PM2 Y SALUD HTTP

| Servicio PM2 | Puerto | Modo | Estado | Uptime | Reinicios | HTTP Local | Latencia | Memoria RSS Real | Límite `ecosystem.config.js` |
|---|---|---|---|---|---|---|---|---|---|
| `aigovcorex-portal` | `3002` | cluster | `online` | 18h | 0 | `200` | 37ms | ~104–240 MB | 500M |
| `aigovcorex-dashboard` | `9002` | cluster | `online` | 6h | 1 | `307` (auth) | 24ms | ~137–150 MB | 600M |
| `aigovcorex-backend` | `5000` | fork (Gunicorn 4w×4t) | `online` | 7h | 1 | `200` | 49ms | **~1.65 GB** (1w en 818 MB) | 600M (solo mide master 26 MB) |
| `aigovcorex-whatsapp` | `3001` | cluster | `online` | 18h | 0 | `404` (raíz) | 20ms | ~190 MB | 400M |

---

## 3. ANÁLISIS DE LOGS Y ERRORES (2026-12-02 / 2026-12-03)

### 3.1 Tráfico Nginx (rutas `/api/`, `/registro`, `/reportes`, `/login`, `/whatsapp`)
- **200 OK:** 7,943 | **201 Created:** 40 | **304:** 152 | **307:** 5
- **401 Unauthorized:** 38 | **404 Not Found:** 219 | **499:** 2
- **500 Internal Server Error:** **13** (concentrados en `/api/license-admin/users/76` entre `21:33:29` y `21:35:05`, más 5 en `/` por probes).
- **502 Bad Gateway:** 14 (alrededor de `11:02`–`11:11`, mayoritariamente scanners buscando `/.env`, `/install`, `/cadastro`).

### 3.2 Errores por Servicio
- **Backend (`aigovcorex-backend`):**
  - 4 reinicios registrados el `2026-12-02` (`06:37`, `06:39`, `06:41`, `18:01`).
  - **Bug activo (sin editar aún):** 13 errores `500` seguidos al operar sobre `/api/license-admin/users/76` (`educadora.guasmo01@gasiba.org`, `role_id=3`, `tenant_id=13`). Requiere revisión del endpoint `backend/modules/early-childhood/api/license_admin.py`.
- **WhatsApp (`aigovcorex-whatsapp`):**
  - Sesión `[1]` (`593981106749:9@s.whatsapp.net`) sufrió desconexiones `408 (Connection was lost)` y `500 (Stream Errored (ack))`. El contador de intentos trató el error `408` como `QR timeout` (1/3 → 2/3 → 3/3) y bloqueó la reconexión automática (`Max QR attempts reached. Stopping auto-reconnect. Waiting for frontend init.`).
  - Existen 4 sesiones huérfanas/de prueba en BD (`channel-2`, `channel-3`, `channel-999`, `probe-qr-test`) que intenta restaurar en cada arranque.
- **Dashboard & Portal (Next.js):**
  - Errores `Failed to find Server Action "x"` y `TypeError: Cannot read properties of null (reading 'digest')` (`unhandledRejection`). Corresponden a escaneos automatizados de bots (probes tipo CVE-2025-55182) y no a fallos de usuarios reales.

---

## 4. ESTADO DE LA BASE DE DATOS LOCAL (`kindicore` — MariaDB `127.0.0.1:3306`)

### 4.1 Volumen y Tablas Principales (~41 MB totales)
| Tabla | Filas | Tamaño (MB) |
|---|---|---|
| `attendance` | 21,548 | 3.11 |
| `milestones` | 4,437 | 1.89 |
| `bailey_sessions` | 3,061 | 4.23 |
| `bailey_sessions__backup_405` | 1,328 | 1.52 |
| `health_records` | 654 | 0.30 |
| `ludic_plannings` | 617 | 3.56 |
| `families` / `representatives` / `children` | 351 / 345 / 340 | 0.36 |
| `conversation_history` | 214 | 0.30 |
| `child_nutritional_assessments` | 200 | 0.19 |
| `monthly_reports` | 179 | **17.08** |
| `menus` | 176 | 0.11 |
| `users` | 49 (todos activos, 10 roles) | 6.63 |
| `applications` | 30 | 0.06 |
| `socioeconomic_assessments` / `vulnerability_assessments` | 27 / 11 | 0.30 |

### 4.2 Actividad de Usuarios del Día (`2026-12-02` – `2026-12-03 00:00`)
- **8 usuarios iniciaron sesión:** `cmci_guasmo@gasiba.org` (`2026-12-03 00:00:58`), `psicosocial.cmci.orquideas@gasiba.org` (`23:44`), `jgastiaburo@gasiba.org` (`23:38`), `cmci_bahia@gasiba.org` (`21:53`), `educadora.bahia07@gasiba.org` (`20:36`), `medico2_cmci@gasiba.org` (`19:29`), `educadora.guasmo03@gasiba.org` (`03:02`), `cmci_orquideas@gasiba.org` (`00:30`).
- **Registros creados/actualizados el `2026-12-02`:**
  - `children` actualizados: **142**
  - `socioeconomic_assessments`: **9**
  - `vulnerability_assessments`: **9**
  - `ludic_plannings`: **6**
  - `health_records`: **5**
  - `attendance`: **5**
  - `monthly_reports`: **2**

### 4.3 Replicación hacia Hostinger (`82.197.82.185:3306`)
- **Conectividad TCP:** `82.197.82.185:3306` responde correctamente (`TCP REACHABLE`).
- **Respaldo local generado:** `/root/backups/kindicore_20261203_010551.sql.gz` (**7.69 MB**, fuera del repositorio para no exponer PII).
- **Estado de replicación:** **Pendiente de credenciales remotas** — los archivos `.env` del VPS solo contienen la conexión local (`127.0.0.1`). En cuanto se indiquen `REMOTE_DB_USER`, `REMOTE_DB_PASSWORD` y `REMOTE_DB_NAME`, se ejecuta:
  ```bash
  zcat /root/backups/kindicore_20261203_010551.sql.gz | mysql -h 82.197.82.185 -P 3306 -u <REMOTE_DB_USER> -p'<REMOTE_DB_PASSWORD>' <REMOTE_DB_NAME>
  ```

---

## 5. DIAGNÓSTICO DE RECURSOS DEL VPS Y CAPACIDAD

| Recurso | Total VPS | En Uso | Disponible | Estado |
|---|---|---|---|---|
| **CPU** | 8 vCPU (AMD EPYC) | Load `1.77 / 1.73 / 1.56` | ~78% libre | ✅ Holgado |
| **RAM** | 23 GiB | 9.3 GiB | **14 GiB** | ✅ Holgado |
| **Swap** | 11 GiB | 22 MiB | 11 GiB | ✅ Saludable |
| **Disco (`/`)** | 387 GB | 293 GB (**76%**) | 94 GB | ⚠️ Vigilar |

- **Consumo total de `aigovcorex`:** ~**2.1–2.2 GB RAM** (menos del 10% del VPS) + MariaDB compartida (625 MB).
- **Veredicto de capacidad:** **NO es necesario aumentar la capacidad del VPS en este momento.** Hay 14 GB de RAM libre y carga de CPU baja.
- **Optimizaciones recomendadas (sin ampliar hardware):**
  1. **Reciclaje de workers Gunicorn:** añadir `--max-requests 1000 --max-requests-jitter 100` en `ecosystem.config.js` porque uno de los 4 workers creció a **818 MB RSS** (posible retención de memoria al generar reportes/PDFs) y `max_memory_restart` de PM2 solo vigila al proceso master (26 MB).
  2. **Limpieza de sesiones WhatsApp:** depurar sesiones de prueba (`channel-2`, `channel-3`, `channel-999`, `probe-qr-test`) y corregir el manejador de reconexión `408` en `services/whatsapp-voice`.
  3. **Auditoría de seguridad del VPS:** investigar y eliminar `@reboot cd /var/tmp && nohup ./cpu-logind -c config.json` del `crontab` de root.
  4. **Monitoreo de disco:** el disco está al 76% (94 GB libres); revisar retención de logs y archivos temporales de otros proyectos (ej. MediaSuite).

---

## 📜 HISTÓRICO PREVIO — AUDITORÍA 2026-10-01
**Fecha:** 2026-10-01 | **Commit:** `0a35432` (main) / `3500a1f` (dev) | **Branchs sincronizados:** `main` ↔ `dev` ↔ `origin`

---

## ✅ RESUMEN EJECUTIVO
Despliegue completo y sincronizado de todas las mejoras al módulo **CMCI (Primera Infancia / KindiCore AI)**. Ambos branches `main` y `dev` están alineados con `origin`. Servicios en producción: **backend 200**, **dashboard 307→200**, **portal 3002**, **whatsapp-voice 3001**.

---

## 🏗️ CAMBIOS PRINCIPALES IMPLEMENTADOS

### 1. FICHAS CMCI — CÓDIGO ÚNICO COMPARTIDO + CENTRO CORRECTO
**Archivos:** `src/lib/cmci/child-code.ts` (nuevo), `components/cmci/vulnerability-wizard.tsx`, `components/cmci/socioeconomic-form.tsx`, `services/children.service.ts`, `api/children.py`, `api/cmci.py`

| Problema | Solución |
|----------|----------|
| Vulnerabilidad `FV-*` y Socioeconómica `FS-*` generaban códigos distintos | **Unificado:** `FICHA-{CENTRO}-{AÑO}-{ID:03d}` en ambas fichas |
| Al seleccionar niño, el campo **Centro** quedaba vacío | **Fix:** `findMatchingCmci(centerName, tenantId, CMCI_LIST)` con match por `tenant_id` (memoria) + normalización NFD sin acentos + match bidireccional |
| `center_name` llegaba `None` para license_admin | **Backend:** `joinedload(Child.tenant)` en TODOS los roles + `get_child` eager load tenant |
| Código no se regeneraba al reelegir niño | **Inmediato:** `setCodigo(fallbackCode)` al click, luego corrige con `last_vuln.code \|\| last_socio.code` |

**Resultado:** Mismo niño → mismo código en ambas fichas, centro se selecciona automático al click.

---

### 2. BÚSQUEDA DE NIÑOS — DESDE 1ª LETRA, SIN ACENTOS, RELEVANCIA
**Archivos:** `api/children.py:search_children`, `services/children.service.ts`, ambos formularios

| Mejora | Detalle |
|--------|---------|
| **1 carácter** | Prefijo `X%` en apellido/nombre/cédula (no `%X%`) |
| **Múltiples tokens** | Relevancia: `CASE` prefijo completo → primer nombre → apellido → `else` |
| **Acentos/Unicode** | Frontend: `normalize('NFD').replace(/[\u0300-\u036f]/g,'')` para match `Orquídeas`=`orquideas` |
| **Mapeo `tenant_id`→CMCI** | Memoria `TENANT_ID_TO_CMCI[tenantId]=cmciName` para lookups instantáneos |
| **Placeholder** | "Escribe desde la 1ª letra (filtra por apellido)..." |

---

### 3. FILTRO DE FECHAS PERSONALIZADO — DASHBOARD + MONITOREO
**Archivos nuevos:** `components/dashboard/date-range-filter.tsx`
**Archivos modificados:** `monitoreo/page.tsx`, `dashboard/page.tsx`, `admision/dashboard-cmci/page.tsx`, `services/monitoring.service.ts`, `services/dashboard.service.ts`, `api/monitoring.py`, `api/dashboard.py`

| Componente | Presets | Backend params |
|------------|---------|----------------|
| **Monitoreo** | Mes / 7d / 30d / 90d / Custom | `?from=YYYY-MM-DD&to=YYYY-MM-DD` en KPIs + 4 charts |
| **Dashboard general** | Mismos presets | Stats + RecentAdmissions + DevelopmentChart |
| **Dashboard CMCI** | Mismos presets | Ya soportaba `?from&to` en backend, ahora UI conectada |

**Backend changes:**
- `monitoring.py`: `_parse_date_range()` helper, todos endpoints usan `period_start/period_end` vs `first_of_month` hardcodeado
- `dashboard.py`: `get_stats` + `get_recent_applications` aceptan `from/to`

---

### 4. UI/UX — DROPDOWN Z-INDEX + PLACEHOLDERS
**Archivos:** `vulnerability-wizard.tsx`, `socioeconomic-form.tsx`

| Fix | Detalle |
|-----|---------|
| **Dropdown detrás de Card Vivienda** | Primera `Card` → `relative z-20 overflow-visible`; input `z-30`; Cards hermanas `relative z-0` |
| **Placeholder actualizado** | "Escribe desde la 1ª letra (filtra por apellido)..." |
| **Clear limpia código** | `handleClearChild` ahora `setCodigo("")` |

---

### 5. BACKEND COMMON — MÓDULOS CORE AUDITORÍA/IDENTIDAD
**Archivos nuevos (creados en merge):** `backend/common/{audit.py,events.py,identity.py,mask.py,pseudonym.py,core_engine/*}`

| Módulo | Propósito |
|--------|-----------|
| `audit.py` | HashChainAuditLog (append-only, verificación criptográfica) |
| `events.py` | Event sourcing / domain events |
| `identity.py` | Pseudonimización determinista, claves derivadas |
| `mask.py` | Enmascaramiento PII para logs/export |
| `pseudonym.py` | PolicyFilter por rol/tenant |

---

## 📊 ESTADO DE SERVICIOS (PM2)
| Servicio | Puerto | Estado | PID | Uptime |
|----------|--------|--------|-----|--------|
| **aigovcorex-backend** | 5000 | ✅ online | 2491078 | 0s (reiniciado) |
| **aigovcorex-dashboard** | 9002 | ✅ online (307→/dashboard) | 2491080 | 0s |
| **aigovcorex-portal** | 3002 | ✅ online | 2405511 | 35h |
| **aigovcorex-whatsapp** | 3001 | ✅ online | 2405510 | 35h |
| **aikrofy-* / ms-* / lefri-app** | — | ✅ online (sin cambios) | — | — |

**Health checks:** `curl -s http://127.0.0.1:5000/` → `200` | `http://127.0.0.1:9002/` → `307` (redirect a `/dashboard` → `200`)

---

## 📁 ARCHIVOS CLAVE MODIFICADOS/CREADOS (RESUMEN)

### Backend (Python Flask)
```
backend/modules/early-childhood/api/
├── children.py           # search_children + get_child: eager load tenant, 1-char prefix
├── monitoring.py         # _parse_date_range, all endpoints: from/to params
├── dashboard.py          # get_stats + get_recent_applications: from/to params
├── cmci.py               # dashboard: ya soportaba from/to
└── document_templates.py # nuevo: gestión plantillas
backend/common/
├── audit.py, events.py, identity.py, mask.py, pseudonym.py
└── core_engine/          # contratos, keys, audit chain
```

### Frontend Dashboard (Next.js 14)
```
src/
├── components/
│   ├── dashboard/
│   │   ├── date-range-filter.tsx      # NUEVO: presets + custom range
│   │   ├── stats-cards.tsx            # from/to props
│   │   ├── recent-admissions.tsx      # from/to props
│   │   └── development-chart.tsx      # from/to props
│   ├── cmci/
│   │   ├── vulnerability-wizard.tsx   # z-index, unified code, findMatchingCmci
│   │   └── socioeconomic-form.tsx     # z-index, unified code, findMatchingCmci
│   └── monitoreo/
│       ├── monitoring-client.tsx      # from/to props
│       └── monitoring-charts.tsx      # from/to props, dynamic description
├── lib/cmci/
│   ├── child-code.ts                  # NUEVO: buildUnifiedChildCode, pickUnifiedCode, findMatchingCmci
│   ├── engine.ts, params.ts           # tipos compartidos
└── services/
    ├── children.service.ts            # search: retorna center_name, tenant_id, family_id
    ├── monitoring.service.ts          # todos métodos aceptan {from,to}
    ├── dashboard.service.ts           # getStats + getRecentApplications con from/to
    └── cmci.service.ts                # dashboard(filters) con from/to
src/app/(app)/
├── monitoreo/page.tsx                 # DateRangeFilter + key con from/to
├── dashboard/page.tsx                 # DateRangeFilter + key con from/to
└── admision/
    └── dashboard-cmci/page.tsx        # DateRangeFilter + cmciService.dashboard({from,to})
```

---

## 🔄 GIT STATUS
```
Branch: main (y dev) → origin/main, origin/dev
Last commit: 0a35432 "merge: sync dev -> main (CMCI fichas, date filters, bug fixes)"
Status: clean, sin conflictos, ambos branches empujados
```

---

## 🧪 VERIFICACIONES PENDIENTES / PRÓXIMOS PASOS
- [ ] Test E2E: license_admin selecciona niño de centro distinto → centro se autoselecciona
- [ ] Test E2E: educadora (single-center) → centro ya por defecto, búsqueda filtra solo su centro
- [ ] Test E2E: ficha vulnerabilidad → guardar → editar → recalcula puntaje → guardar nueva versión
- [ ] Test E2E: filtro fechas monitoreo → KPIs/charts se actualizan al cambiar preset
- [ ] Documentar en `docs/cmci/` el flujo unificado de código FICHA-*

---

## 🛡️ BLINDAJE OPERATIVO — CANALES DE MENSAJERÍA Y ANALÍTICA (2026-10-18)

### 1. Mensajería WhatsApp Inteligente y Asignación de Roles
- **Herramienta central:** `send_message_to_staff` (definida en `backend/modules/early-childhood/agents/tools/messaging_tools.py`).
- **Regla inmutable:** Cuando el usuario pide enviar un mensaje a una persona o directivo por su nombre natural (ej: *"Envía un mensaje a Gabriela Orellana..."*), el sistema:
  1. NO requiere que el usuario mencione la palabra "WhatsApp".
  2. Resuelve de forma unívoca al colaborador en la base de datos bajo el alcance de la organización (multi-tenant estricto con `resolve_license_scope`).
  3. Despacha directamente vía API interna de WhatsApp (`http://127.0.0.1:3001/lead`).
  4. Si se solicita envío a todo el equipo (*"a todos los colaboradores y equipo"*), invoca `send_message_to_staff` con `all_staff=True`, incluyendo espaciado anti-spam entre mensajes.

### 2. Precisión Semántica en Analítica y Tendencias
- **Herramientas:** `GetTenantAnalyticsTool` y `AnalyzeTrendsTool` (en `backend/modules/early-childhood/agents/tools/analytics_tools.py`).
- **Resiliencia de Conexión:** Manejo de reintentos automáticos con `db.session.rollback()` y remoción de sesión limpia ante desincronización de sockets PyMySQL (`Command Out of Sync` / `Packet sequence number wrong`).
- **Especificidad Semántica:**
  - `total_attendance_records` / `total_records`: Representa exclusivamente **tomas individuales de asistencia registradas en el aula durante el periodo** (últimos 30 días o semana).
  - PROHIBIDO reportar "X registros" sin calificar: el sistema califica explícitamente como *"tomas de asistencia"* para evitar confusiones con el censo de niños matriculados o usuarios.
  - El censo de niños matriculados se reporta exclusivamente mediante `active_children` de `GetTenantAnalyticsTool`.

---

## 📝 NOTAS TÉCNICAS PARA FUTUROS DESARROLLADORES
1. **`joinedload(Child.tenant)` es crítico** en `search_children` y `get_child` para license_admin; sin él `child.tenant` es `None` y `center_name` falla.
2. **`CMCI_LIST` usa nombres completos** (`"CMCI Guasmo"`) pero `tenant.name` devuelve slug (`"Guasmo"`). El match normalizado resuelve esto.
3. **Código unificado `FICHA-*`** no es retroactivo: fichas existentes con `FV-*`/`FS-*` conviven; la primera vez que se abre la ficha "hermana" se reutiliza ese código.
4. **Date filter keys** (`key={\`${tenantId}-${from}-${to}\`}`) fuerzan remount del componente para refetch limpio.
5. **`TENANT_ID_TO_CMCI`** es mapa en memoria; si el usuario cambia de centro en el selector superior, la próxima búsqueda re-mapea automáticamente.
6. **Políticas VPS:** Nunca reiniciar procesos ajenos (`aikrofy-*`, `ms-*`, `lefri-*`). Toda recarga se hace estrictamente con `pm2 reload aigovcorex-backend` de forma aislada.

---

*Actualizado y blindado post-auditoría 2026-10-18*