/**
 * CMCI 2026 — Motores deterministas TypeScript (paridad 1:1 con Python).
 */
import {
  VULN_DIMS, VULN_INDICATORS, VULN_OPTIONS, VULN_LEGACY_OPTIONS,
  VULN_RANGES, VULN_THRESHOLDS, VULN_PROTECTION_INDICATORS,
  POVERTY_LINES, NSE_QUESTIONS, NSE_STRATA,
  SOCIO_WEIGHTS, SOCIO_THRESHOLDS, SOCIO_RANGES, COUNTRY_CONFIGS, DEFAULT_COUNTRY,
} from "./params";

export type Answers = Record<string, number>;
export interface Hogar {
  ingresoTotal: number;
  gastoTotal?: number;
  integrantes: number;
  perceptores: number;
  nna: number;
  dormitorios: number;
  nbiCount?: number;
  socioVulnAlta?: boolean;
  i32NoAplica?: boolean;
}

export const I32_NA_TEXT = "No aplica (hogar con un solo cuidador)";
const SEM_RANK: Record<string, number> = { VERDE: 1, AMARILLO: 2, NARANJA: 3, ROJO: 4 };

export function optionScore(indicatorId: string, text: string): number {
  const o =
    VULN_OPTIONS.find((x) => x.indicator === indicatorId && x.text === text) ??
    VULN_LEGACY_OPTIONS.find((x) => x.indicator === indicatorId && x.text === text);
  return o ? o.score : 0;
}

/** 6 Auto-indicadores CMCI 2026: I1.1, I1.2, I1.4, I1.5, I2.2, I5.2 */
export function autoScores(h: Hogar, rsScore = 0): Answers {
  const t = VULN_THRESHOLDS;
  const lp = t.LineaPobreza ?? POVERTY_LINES.linea_pobreza ?? 92.4;
  const lpe = t.LineaPobrezaExtrema ?? POVERTY_LINES.linea_pobreza_extrema ?? 52.07;

  const perCapita = h.integrantes > 0 ? h.ingresoTotal / Math.max(h.integrantes, 1) : 0;
  const ratioLp = lp > 0 ? perCapita / lp : 0;
  const i11 =
    h.ingresoTotal <= 0 || perCapita < lpe ? 4
    : ratioLp >= (t.RatioLP_200 ?? 2.0) ? 0
    : ratioLp >= (t.RatioLP_150 ?? 1.5) ? 1
    : ratioLp >= (t.RatioLP_100 ?? 1.0) ? 2
    : 3;

  const gasto = h.gastoTotal ?? 0;
  const saldo = h.ingresoTotal - gasto;
  const i12 =
    h.ingresoTotal <= 0 ? 4
    : saldo >= (t.SaldoPctOptimo ?? 0.1) * h.ingresoTotal ? 0
    : saldo >= 0 ? 1
    : saldo >= (t.SaldoPctDeficitModerado ?? -0.2) * h.ingresoTotal ? 3
    : 4;

  const dep = h.perceptores > 0 ? h.integrantes / h.perceptores : h.integrantes;
  const i14 =
    h.perceptores <= 0 ? 4
    : dep <= (t.DepT_2 ?? 2) ? 0
    : dep <= (t.DepT_3 ?? 3) ? 1
    : dep <= (t.DepT_4 ?? 4) ? 2
    : dep <= (t.DepT_5 ?? 5) ? 3
    : 4;

  const povScore = h.ingresoTotal <= 0 || perCapita < lpe ? 4 : perCapita < lp ? 3 : 0;
  const nbiCount = h.nbiCount ?? 0;
  const nbiScore = nbiCount >= 2 ? 4 : nbiCount === 1 ? 3 : 0;
  const i15 = Math.max(rsScore, povScore, nbiScore);

  const i22 = h.nna <= (t.NnaT_2 ?? 2) ? 0 : h.nna === (t.NnaT_3 ?? 3) ? 1 : h.nna === (t.NnaT_4 ?? 4) ? 2 : 3;

  const hac = h.dormitorios > 0 ? h.integrantes / h.dormitorios : h.integrantes;
  const i52 = h.dormitorios <= 0 ? 4 : hac <= (t.HacT_2 ?? 2) ? 0 : hac <= (t.HacT_3 ?? 3) ? 2 : 4;

  return { "I1.1": i11, "I1.2": i12, "I1.4": i14, "I1.5": i15, "I2.2": i22, "I5.2": i52 };
}

export interface ActiveFloor { code: string; min_semaphore: string; condition: string; }

export interface VulnResult {
  subtotals: Record<string, number>;
  total: number;
  ratio: number;
  level: string;
  semaphore: string;
  color: string;
  activeFloors: ActiveFloor[];
  protectionAlert: boolean;
  priority: string;
  childcareNeed: string;
  d4Pct: number;
  isProvisional: boolean;
  missingCount: number;
  provisionalLabel: string;
  alerts: { key: string; label: string; active: boolean }[];
  perCapita: number;
  saldo: number;
  dependencia: number;
  hacinamiento: number;
  contributions: { id: string; score: number; weight: number; aporte: number }[];
}

export function computeVulnerability(
  selectScores: Record<string, number | null | undefined>,
  hogar: Hogar,
  options?: { treatMissingAsProvisional?: boolean }
): VulnResult {
  const rsScore = typeof selectScores["I1.5"] === "number" ? selectScores["I1.5"] : 0;
  const auto = autoScores(hogar, rsScore);
  const perCapita = hogar.integrantes > 0 ? hogar.ingresoTotal / Math.max(hogar.integrantes, 1) : 0;
  const gasto = hogar.gastoTotal ?? 0;
  const saldo = hogar.ingresoTotal - gasto;
  const dependencia = hogar.perceptores > 0 ? hogar.integrantes / hogar.perceptores : hogar.integrantes;
  const hacinamiento = hogar.dormitorios > 0 ? hogar.integrantes / hogar.dormitorios : hogar.integrantes;

  const scoresMap: Record<string, number | null> = {};
  let missingCount = 0;

  for (const ind of VULN_INDICATORS) {
    if (ind.id in auto) {
      scoresMap[ind.id] = auto[ind.id];
    } else if (ind.id === "I3.2" && hogar.i32NoAplica) {
      scoresMap[ind.id] = null;
    } else {
      const val = selectScores[ind.id];
      if (typeof val === "number") {
        scoresMap[ind.id] = val;
      } else if (options?.treatMissingAsProvisional) {
        scoresMap[ind.id] = null;
        missingCount += 1;
      } else {
        scoresMap[ind.id] = 0;
      }
    }
  }

  const subtotals: Record<string, number> = {};
  const contribMap: Record<string, number> = {};

  for (const dim of VULN_DIMS) {
    const dimInds = VULN_INDICATORS.filter((i) => i.dim === dim.code);
    const answered = dimInds.filter((i) => scoresMap[i.id] !== null);
    const sumW = answered.reduce((acc, i) => acc + i.weight_in_dim, 0);
    let dimSub = 0;
    for (const i of dimInds) {
      const sc = scoresMap[i.id];
      if (sc === null || sumW <= 0) {
        contribMap[i.id] = 0;
      } else {
        const effW = dim.weight * (i.weight_in_dim / sumW);
        const c = (sc / 4) * effW;
        contribMap[i.id] = c;
        dimSub += c;
      }
    }
    subtotals[dim.code] = dimSub;
  }

  const contributions = VULN_INDICATORS.map((ind) => ({
    id: ind.id,
    score: scoresMap[ind.id] ?? 0,
    weight: ind.weight_global,
    aporte: contribMap[ind.id] ?? 0,
  }));

  const total = Math.round(Object.values(subtotals).reduce((a, b) => a + b, 0) * 100) / 100;
  const ratio = total / 100;

  const protectionAlert = VULN_PROTECTION_INDICATORS.some((id) => (scoresMap[id] ?? 0) >= 3);

  const lp = VULN_THRESHOLDS.LineaPobreza ?? POVERTY_LINES.linea_pobreza ?? 92.4;
  const lpe = VULN_THRESHOLDS.LineaPobrezaExtrema ?? POVERTY_LINES.linea_pobreza_extrema ?? 52.07;

  const activeFloors: ActiveFloor[] = [];
  if (hogar.ingresoTotal <= 0 || perCapita < lpe) {
    activeFloors.push({ code: "P-1", min_semaphore: "NARANJA", condition: `Sin ingresos o per cápita < $${lpe.toFixed(2)}` });
  } else if (perCapita < lp) {
    activeFloors.push({ code: "P-2", min_semaphore: "AMARILLO", condition: `Per cápita < $${lp.toFixed(2)}` });
  }
  if (hogar.socioVulnAlta) {
    activeFloors.push({ code: "P-3", min_semaphore: "AMARILLO", condition: "Ficha socioeconómica con VULNERABILIDAD ALTA" });
  }
  if (protectionAlert) {
    activeFloors.push({ code: "P-4", min_semaphore: "NARANJA", condition: "Alerta de protección activa" });
  }
  if (["I4.1", "I4.2", "I4.3", "I4.4"].some((id) => (scoresMap[id] ?? 0) >= 3)) {
    activeFloors.push({ code: "P-5", min_semaphore: "AMARILLO", condition: "Indicador de cuidado infantil I4.1-I4.4 >= 3" });
  }

  let range = VULN_RANGES.find((r) => total >= r.from && total <= r.to) ?? VULN_RANGES[0];
  for (const fl of activeFloors) {
    if ((SEM_RANK[fl.min_semaphore] ?? 0) > (SEM_RANK[range.semaphore] ?? 0)) {
      const upgraded = VULN_RANGES.find((r) => r.semaphore === fl.min_semaphore);
      if (upgraded) range = upgraded;
    }
  }

  const d4Weight = VULN_DIMS.find((d) => d.code === "D4")?.weight ?? 25;
  const d4Pct = d4Weight > 0 ? ((subtotals["D4"] ?? 0) / d4Weight) * 100 : 0;
  const childcareNeed = d4Pct >= 60 ? "ALTA" : d4Pct >= 30 ? "MEDIA" : "BAJA";

  const priority =
    protectionAlert || range.semaphore === "NARANJA" || range.semaphore === "ROJO" || d4Pct >= (VULN_THRESHOLDS.D4Prio1Pct ?? 75)
      ? "PRIORIDAD 1"
      : range.semaphore === "AMARILLO"
      ? "PRIORIDAD 2"
      : "PRIORIDAD 3";

  const g = (id: string) => scoresMap[id] ?? 0;
  const alerts = [
    { key: "proteccion", label: "Alerta de protección — requiere revisión profesional", active: protectionAlert },
    { key: "sin_cuidador", label: "Sin cuidador permanente", active: g("I4.1") >= 4 },
    { key: "monoparental", label: "Monoparental sin apoyo", active: g("I2.1") >= 3 },
    { key: "desempleo", label: "Desempleo en el hogar", active: g("I3.1") === 4 || g("I3.2") === 4 },
    { key: "hacinamiento", label: "Hacinamiento crítico", active: g("I5.2") >= 4 },
    { key: "sin_servicios", label: "Sin servicios básicos", active: g("I5.3") >= 4 },
    { key: "cuidado_urgente", label: "Necesidad urgente de cuidado", active: g("I4.3") >= 3 || g("I4.4") === 4 },
    { key: "discapacidad", label: "Discapacidad / barrera de cuidado", active: g("I6.1") >= 4 || g("I6.2") >= 4 },
    { key: "sin_red", label: "Sin red de apoyo", active: g("I8.1") >= 4 },
    { key: "otro_riesgo", label: "Otro riesgo social", active: g("I7.5") >= 4 },
  ];

  const isProvisional = missingCount > 0;
  const provisionalLabel = isProvisional ? `PROVISIONAL (faltan ${missingCount})` : "COMPLETA";

  return {
    subtotals, total, ratio, level: range.level, semaphore: range.semaphore, color: range.color,
    activeFloors, protectionAlert, priority, childcareNeed, d4Pct: Math.round(d4Pct * 100) / 100,
    isProvisional, missingCount, provisionalLabel, alerts, perCapita, saldo, dependencia, hacinamiento, contributions,
  };
}

export function rankRows(rows: { id: string; priority: string; protectionAlert: boolean; total: number }[]) {
  const priNum = (p: string) => (p === "PRIORIDAD 1" ? 3 : p === "PRIORIDAD 2" ? 2 : 1);
  const withY = rows.map((r) => ({ ...r, Y: priNum(r.priority) * 100000 + (r.protectionAlert ? 1000 : 0) + r.total }));
  const sorted = [...withY].sort((a, b) => b.Y - a.Y || (a.id < b.id ? -1 : 1));
  const zOf = new Map(sorted.map((r, i) => [r.id, i + 1]));
  return withY.map((r) => ({ ...r, Z: zOf.get(r.id)! })).sort((a, b) => a.Z - b.Z);
}

export function ageMonths(birthISO: string, refISO?: string): number {
  if (!birthISO) return 0;
  const b = new Date(birthISO); const r = refISO ? new Date(refISO) : new Date();
  let m = (r.getFullYear() - b.getFullYear()) * 12 + (r.getMonth() - b.getMonth());
  if (r.getDate() < b.getDate()) m -= 1;
  return Math.max(0, m);
}
export function ageInRange(months: number, countryIso = DEFAULT_COUNTRY): boolean {
  const c = COUNTRY_CONFIGS[countryIso] ?? COUNTRY_CONFIGS[DEFAULT_COUNTRY];
  return months >= c.age_min && months <= c.age_max;
}

export function validateId(value: string, countryIso = DEFAULT_COUNTRY): { valid: boolean; message: string; warning?: boolean } {
  const c = COUNTRY_CONFIGS[countryIso] ?? COUNTRY_CONFIGS[DEFAULT_COUNTRY];
  const v = (value ?? "").trim();
  if (!v) return { valid: true, message: "" };
  if (c.country_iso === "EC" || c.id_type === "cedula") {
    if (!/^\d{10}$/.test(v)) {
      return { valid: false, message: "La cédula debe tener exactamente 10 dígitos numéricos" };
    }
    return { valid: true, message: "" };
  }
  const minLen = c.id_min_length ?? 5;
  return { valid: v.length >= minLen, message: v.length >= minLen ? "" : `${c.id_type || "Documento"} debe tener al menos ${minLen} caracteres` };
}

export function normalizePhone(value: string, countryIso = DEFAULT_COUNTRY): { e164: string; valid: boolean } {
  const c = COUNTRY_CONFIGS[countryIso] ?? COUNTRY_CONFIGS[DEFAULT_COUNTRY];
  const digits = (value ?? "").replace(/\D/g, "");
  if (!digits) return { e164: "", valid: false };
  let e164 = digits;
  if (digits.length === 10 && digits.startsWith("0")) e164 = c.phone_prefix + digits.slice(1);
  else if (digits.length === 9 && c.phone_prefix === "593") e164 = c.phone_prefix + digits;
  else if (!digits.startsWith(c.phone_prefix)) e164 = c.phone_prefix + digits;
  return { e164: `+${e164}`, valid: e164.length >= 11 };
}

// ─── Socioeconómica CMCI 2026 + retrocompatibilidad v1 ───
export interface IncomeSource { tipo: string; monto: number; aportante: string; }

export interface SocioInputs {
  integrantes: number; menores5: number; de5a17: number; adultos: number; mayores: number;
  discapacidad: number; enfermedad: number; trabajan: number; generanIngreso: number; dormitorios: number;
  ingresos: number[];
  egresos: number[];
  fuentesIngreso?: IncomeSource[];
  nseAnswers?: Record<string, string>;
  nbi?: { vivienda?: boolean; hacinamiento?: boolean; servicios?: boolean; educacion?: boolean; dependencia?: boolean };
  tenencia: string; tipoVivienda: string; situacionLaboral: string; educacion: string;
  servicios: boolean[];
  bono: string; ayuda: string;
}

export interface SocioResult {
  E18: number; E19: number; E29: number; E30: number; E31: number;
  B54: number; B55: number; B56: number; B57: string; B58: string;
  sub: Record<string, number>; total: number; clasificacion: string;
  povertyStatus?: string;
  povertyVuln?: "ALTA" | "MEDIA" | "BAJA";
  nseScore?: number;
  nseAnswered?: number;
  nseStratum?: string | null;
  nseVuln?: "ALTA" | "MEDIA" | "BAJA" | null;
  nseVulnIndex?: number | null;
  nbiCount?: number;
  nbiVuln?: "ALTA" | "MEDIA" | "BAJA";
  suggestedPriority?: string | null;
}

const VULN_RANK: Record<string, number> = { BAJA: 1, MEDIA: 2, ALTA: 3 };
const RANK_VULN: Record<number, "BAJA" | "MEDIA" | "ALTA"> = { 1: "BAJA", 2: "MEDIA", 3: "ALTA" };

export function computeSocioeconomic(s: SocioInputs): SocioResult {
  const t = SOCIO_THRESHOLDS;
  const sumFuentes = (s.fuentesIngreso ?? []).reduce((a, b) => a + (Number(b.monto) || 0), 0);
  const sumIngresos = s.ingresos.reduce((a, b) => a + (b || 0), 0);
  const E18 = sumFuentes > 0 ? sumFuentes : sumIngresos;
  const E19 = s.integrantes > 0 ? E18 / s.integrantes : 0;
  const E29 = s.egresos.reduce((a, b) => a + (b || 0), 0);
  const E30 = E18 - E29;
  const E31 = E18 > 0 ? E29 / E18 : 0;
  const B54 = s.generanIngreso > 0 ? s.integrantes / s.generanIngreso : 0;
  const B55 = s.servicios.length ? s.servicios.filter(Boolean).length / s.servicios.length : 0;
  const B56 = s.dormitorios > 0 ? s.integrantes / s.dormitorios : 0;
  const B57 = E31 >= t.carga_alta ? "Alta" : E31 >= t.carga_media ? "Media" : "Baja";
  const B58 = B54 >= 4 ? "Alta" : B54 >= 2 ? "Media" : "Baja";

  const lp = POVERTY_LINES.linea_pobreza ?? 92.4;
  const lpe = POVERTY_LINES.linea_pobreza_extrema ?? 52.07;
  const povertyStatus = E19 < lpe ? "Pobreza extrema" : E19 < lp ? "Pobreza" : "No pobre";
  const povertyVuln: "ALTA" | "MEDIA" | "BAJA" = E19 < lpe ? "ALTA" : E19 < lp ? "MEDIA" : "BAJA";

  let nseScore = 0;
  let nseAnswered = 0;
  if (s.nseAnswers) {
    for (const q of NSE_QUESTIONS) {
      const ans = s.nseAnswers[q.id];
      if (!ans) continue;
      const opt = q.options.find((o) => o.text === ans);
      if (opt) {
        nseAnswered += 1;
        nseScore += opt.score;
      }
    }
  }
  const nseComplete = NSE_QUESTIONS.length > 0 && nseAnswered === NSE_QUESTIONS.length;
  const nseStratumObj = nseComplete
    ? NSE_STRATA.find((st) => nseScore >= st.from && nseScore <= st.to) ?? NSE_STRATA[NSE_STRATA.length - 1]
    : null;
  const nseVulnIndex = nseComplete ? Math.round(((1000 - nseScore) / 10) * 100) / 100 : null;

  const nbiFlags = s.nbi ?? {};
  const nbiCount = Object.values(nbiFlags).filter(Boolean).length;
  const nbiVuln: "ALTA" | "MEDIA" | "BAJA" = nbiCount >= 2 ? "ALTA" : nbiCount === 1 ? "MEDIA" : "BAJA";

  const B62 = E19 <= 0 ? 0 : E19 >= t.corte_ingreso_alto ? 100 : E19 >= t.corte_ingreso_medio ? 60 : 20;
  const B63 = B58 === "Baja" ? 100 : B58 === "Media" ? 60 : 20;
  const B64 = (s.situacionLaboral === "Empleo formal" || s.situacionLaboral === "Jubilado/a") ? 100
    : (s.situacionLaboral === "Empleo informal" || s.situacionLaboral === "Trabajo independiente") ? 60 : 20;
  const B65 = (s.tenencia === "Propia" || s.tipoVivienda === "Casa" || s.tipoVivienda === "Departamento") ? 100
    : (s.tenencia === "Arrendada" || s.tenencia === "Prestada/Cedida" || s.tenencia === "Anticresis") ? 60 : 20;
  const B66 = B55 >= 0.8 ? 100 : B55 >= 0.5 ? 60 : 20;
  const B67 = E31 < t.carga_media ? 100 : E31 < t.carga_alta ? 60 : 20;
  const B68 = (["Bachillerato completo", "Técnico/tecnológico", "Universitario", "Posgrado"].includes(s.educacion)) ? 100
    : s.educacion === "Sin escolaridad" ? 20 : 60;
  const sub: Record<string, number> = { B62, B63, B64, B65, B66, B67, B68 };

  let total = 0;
  for (const w of SOCIO_WEIGHTS) total += (sub[w.key] ?? 0) * w.w;
  const r = SOCIO_RANGES.find((x) => total >= x.from && total <= x.to) ?? SOCIO_RANGES[0];
  let clasificacion = r.level;
  let suggestedPriority: string | null = clasificacion === "alta" ? "PRIORIDAD 1" : clasificacion === "media" ? "PRIORIDAD 2" : "PRIORIDAD 3";

  if (s.nseAnswers && Object.keys(s.nseAnswers).length > 0) {
    if (nseComplete && nseStratumObj) {
      const maxR = Math.max(VULN_RANK[nseStratumObj.vulnerability], VULN_RANK[povertyVuln], VULN_RANK[nbiVuln]);
      const finalV = RANK_VULN[maxR];
      clasificacion = finalV.toLowerCase();
      total = nseVulnIndex ?? 0;
      suggestedPriority = finalV === "ALTA" ? "PRIORIDAD 1" : finalV === "MEDIA" ? "PRIORIDAD 2" : "PRIORIDAD 3";
    } else {
      clasificacion = "incompleta";
      total = nseVulnIndex ?? 0;
      suggestedPriority = null;
    }
  }

  return {
    E18, E19, E29, E30, E31, B54, B55, B56, B57, B58, sub, total, clasificacion,
    povertyStatus, povertyVuln, nseScore, nseAnswered,
    nseStratum: nseStratumObj?.stratum ?? null,
    nseVuln: nseStratumObj?.vulnerability ?? null,
    nseVulnIndex, nbiCount, nbiVuln, suggestedPriority,
  };
}

export function completeness(parts: { vuln: boolean; socio: boolean; idii: boolean; medica: boolean; postulacion: boolean }) {
  const keys = Object.keys(parts) as (keyof typeof parts)[];
  const done = keys.filter((k) => parts[k]).length;
  return { done, total: keys.length, pct: Math.round((done / keys.length) * 100), complete: done === keys.length };
}
