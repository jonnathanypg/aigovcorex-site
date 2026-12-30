/**
 * CMCI 2026 — Parámetros oficiales generados desde seeds/cmci/cmci_params_v1.json (v2_cmci_2026).
 */

export interface DimWeight { code: string; name: string; weight: number; }
export interface Indicator { id: string; dim: string; variable: string; weight_in_dim: number; weight_global: number; auto?: boolean; }
export interface Option { indicator: string; text: string; score: number; }
export interface FloorRule { code: string; condition: string; min_semaphore: string; }
export interface NseDimension { name: string; max_score: number; }
export interface NseStratum { stratum: string; from: number; to: number; level: string; vulnerability: "ALTA" | "MEDIA" | "BAJA"; }
export interface NseQuestion { id: string; dim: string; question: string; options: { text: string; score: number }[]; }

export const VULN_VERSION = "v2_cmci_2026";

export const VULN_DIMS: DimWeight[] = [
  {
    "code": "D1",
    "name": "Situación económica del hogar",
    "weight": 30
  },
  {
    "code": "D2",
    "name": "Composición y estructura familiar",
    "weight": 10
  },
  {
    "code": "D3",
    "name": "Situación laboral y educativa de los cuidadores",
    "weight": 10
  },
  {
    "code": "D4",
    "name": "Condiciones de cuidado infantil",
    "weight": 25
  },
  {
    "code": "D5",
    "name": "Condiciones de vivienda",
    "weight": 5
  },
  {
    "code": "D6",
    "name": "Salud y discapacidad",
    "weight": 5
  },
  {
    "code": "D7",
    "name": "Protección y riesgos sociales",
    "weight": 10
  },
  {
    "code": "D8",
    "name": "Redes de apoyo familiar y comunitario",
    "weight": 5
  }
];

export const VULN_INDICATORS: Indicator[] = [
  {
    "id": "I1.1",
    "dim": "D1",
    "variable": "Ingreso por persona frente a la línea de pobreza",
    "weight_in_dim": 20.0,
    "weight_global": 6.0,
    "auto": true
  },
  {
    "id": "I1.2",
    "dim": "D1",
    "variable": "Capacidad del hogar para cubrir sus gastos (saldo ingresos − gastos)",
    "weight_in_dim": 20.0,
    "weight_global": 6.0,
    "auto": true
  },
  {
    "id": "I1.3",
    "dim": "D1",
    "variable": "Estabilidad de los ingresos familiares",
    "weight_in_dim": 20.0,
    "weight_global": 6.0
  },
  {
    "id": "I1.4",
    "dim": "D1",
    "variable": "Personas por cada perceptor de ingreso",
    "weight_in_dim": 20.0,
    "weight_global": 6.0,
    "auto": true
  },
  {
    "id": "I1.5",
    "dim": "D1",
    "variable": "Situación de pobreza (Registro Social, pobreza por ingresos o NBI)",
    "weight_in_dim": 20.0,
    "weight_global": 6.0,
    "auto": true
  },
  {
    "id": "I2.1",
    "dim": "D2",
    "variable": "Estructura y jefatura del hogar",
    "weight_in_dim": 33.333333,
    "weight_global": 3.333333
  },
  {
    "id": "I2.2",
    "dim": "D2",
    "variable": "Número de niños, niñas y adolescentes dependientes en el hogar",
    "weight_in_dim": 33.333333,
    "weight_global": 3.333333,
    "auto": true
  },
  {
    "id": "I2.3",
    "dim": "D2",
    "variable": "Personas adicionales dependientes en el hogar",
    "weight_in_dim": 33.333334,
    "weight_global": 3.333334
  },
  {
    "id": "I3.1",
    "dim": "D3",
    "variable": "Situación laboral del cuidador/a principal",
    "weight_in_dim": 25.0,
    "weight_global": 2.5
  },
  {
    "id": "I3.2",
    "dim": "D3",
    "variable": "Situación laboral del segundo cuidador/a (si existe)",
    "weight_in_dim": 25.0,
    "weight_global": 2.5
  },
  {
    "id": "I3.3",
    "dim": "D3",
    "variable": "Compatibilidad del horario laboral/educativo con el cuidado del niño/a",
    "weight_in_dim": 25.0,
    "weight_global": 2.5
  },
  {
    "id": "I3.4",
    "dim": "D3",
    "variable": "Condición de estudios del cuidador/a principal",
    "weight_in_dim": 25.0,
    "weight_global": 2.5
  },
  {
    "id": "I4.1",
    "dim": "D4",
    "variable": "Existencia de cuidador/a permanente durante la jornada",
    "weight_in_dim": 20.0,
    "weight_global": 5.0
  },
  {
    "id": "I4.2",
    "dim": "D4",
    "variable": "Fragilidad del arreglo de cuidado actual (dependencia de familiares)",
    "weight_in_dim": 20.0,
    "weight_global": 5.0
  },
  {
    "id": "I4.3",
    "dim": "D4",
    "variable": "Horas diarias sin cuidador/a adulto responsable",
    "weight_in_dim": 20.0,
    "weight_global": 5.0
  },
  {
    "id": "I4.4",
    "dim": "D4",
    "variable": "Riesgo de interrupción del cuidado actual",
    "weight_in_dim": 20.0,
    "weight_global": 5.0
  },
  {
    "id": "I4.5",
    "dim": "D4",
    "variable": "Acceso actual a un servicio de cuidado infantil",
    "weight_in_dim": 20.0,
    "weight_global": 5.0
  },
  {
    "id": "I5.1",
    "dim": "D5",
    "variable": "Tenencia de la vivienda",
    "weight_in_dim": 25.0,
    "weight_global": 1.25
  },
  {
    "id": "I5.2",
    "dim": "D5",
    "variable": "Hacinamiento (personas por dormitorio)",
    "weight_in_dim": 25.0,
    "weight_global": 1.25,
    "auto": true
  },
  {
    "id": "I5.3",
    "dim": "D5",
    "variable": "Acceso a servicios básicos",
    "weight_in_dim": 25.0,
    "weight_global": 1.25
  },
  {
    "id": "I5.4",
    "dim": "D5",
    "variable": "Condiciones de riesgo físico o ambiental",
    "weight_in_dim": 25.0,
    "weight_global": 1.25
  },
  {
    "id": "I6.1",
    "dim": "D6",
    "variable": "Necesidades de cuidado especial del niño/a por salud o discapacidad",
    "weight_in_dim": 25.0,
    "weight_global": 1.25
  },
  {
    "id": "I6.2",
    "dim": "D6",
    "variable": "Barreras de cuidado por discapacidad o enfermedad del cuidador/a",
    "weight_in_dim": 25.0,
    "weight_global": 1.25
  },
  {
    "id": "I6.3",
    "dim": "D6",
    "variable": "Enfermedad crónica o catastrófica en el hogar con impacto en el cuidado",
    "weight_in_dim": 25.0,
    "weight_global": 1.25
  },
  {
    "id": "I6.4",
    "dim": "D6",
    "variable": "Acceso a servicios de salud",
    "weight_in_dim": 25.0,
    "weight_global": 1.25
  },
  {
    "id": "I7.1",
    "dim": "D7",
    "variable": "Indicios de violencia intrafamiliar identificados",
    "weight_in_dim": 20.0,
    "weight_global": 2.0
  },
  {
    "id": "I7.2",
    "dim": "D7",
    "variable": "Indicios de negligencia o abandono identificados",
    "weight_in_dim": 20.0,
    "weight_global": 2.0
  },
  {
    "id": "I7.3",
    "dim": "D7",
    "variable": "Ausencia de redes de protección familiar o comunitaria",
    "weight_in_dim": 20.0,
    "weight_global": 2.0
  },
  {
    "id": "I7.4",
    "dim": "D7",
    "variable": "Situación de movilidad humana o desplazamiento reciente",
    "weight_in_dim": 20.0,
    "weight_global": 2.0
  },
  {
    "id": "I7.5",
    "dim": "D7",
    "variable": "Otras condiciones de riesgo social o comunitario",
    "weight_in_dim": 20.0,
    "weight_global": 2.0
  },
  {
    "id": "I8.1",
    "dim": "D8",
    "variable": "Disponibilidad de familiares cercanos que apoyen el cuidado",
    "weight_in_dim": 33.333333,
    "weight_global": 1.666667
  },
  {
    "id": "I8.2",
    "dim": "D8",
    "variable": "Frecuencia y consistencia del apoyo disponible",
    "weight_in_dim": 33.333333,
    "weight_global": 1.666667
  },
  {
    "id": "I8.3",
    "dim": "D8",
    "variable": "Apoyo comunitario o institucional disponible",
    "weight_in_dim": 33.333334,
    "weight_global": 1.666666
  }
];

export const VULN_OPTIONS: Option[] = [
  {
    "indicator": "I1.3",
    "text": "Ingresos estables y permanentes",
    "score": 0
  },
  {
    "indicator": "I1.3",
    "text": "Ingresos variables pero frecuentes",
    "score": 2
  },
  {
    "indicator": "I1.3",
    "text": "Ingresos ocasionales o esporádicos",
    "score": 3
  },
  {
    "indicator": "I1.3",
    "text": "Sin ingresos propios: depende de familiares o terceros",
    "score": 4
  },
  {
    "indicator": "I1.3",
    "text": "Sin ingresos fijos ni ocasionales",
    "score": 4
  },
  {
    "indicator": "I1.5",
    "text": "No consta clasificación de pobreza / sin dato disponible",
    "score": 0
  },
  {
    "indicator": "I1.5",
    "text": "Clasificado como en situación de vulnerabilidad",
    "score": 1
  },
  {
    "indicator": "I1.5",
    "text": "Clasificado en situación de pobreza",
    "score": 3
  },
  {
    "indicator": "I1.5",
    "text": "Clasificado en situación de pobreza extrema",
    "score": 4
  },
  {
    "indicator": "I2.1",
    "text": "Hogar biparental (ambos progenitores presentes y a cargo)",
    "score": 0
  },
  {
    "indicator": "I2.1",
    "text": "Hogar monoparental, con apoyo familiar cercano disponible",
    "score": 2
  },
  {
    "indicator": "I2.1",
    "text": "Hogar monoparental, sin apoyo familiar cercano disponible",
    "score": 3
  },
  {
    "indicator": "I2.1",
    "text": "Niño/a bajo cuidado de terceros (sin ninguno de los progenitores)",
    "score": 4
  },
  {
    "indicator": "I2.3",
    "text": "Ninguna persona adicional dependiente",
    "score": 0
  },
  {
    "indicator": "I2.3",
    "text": "1 persona adicional dependiente",
    "score": 2
  },
  {
    "indicator": "I2.3",
    "text": "2 o más personas adicionales dependientes",
    "score": 4
  },
  {
    "indicator": "I3.1",
    "text": "Con relación de dependencia y afiliado/a al IESS",
    "score": 0
  },
  {
    "indicator": "I3.1",
    "text": "Independiente con RUC/RISE y aportes al IESS",
    "score": 1
  },
  {
    "indicator": "I3.1",
    "text": "Jubilado/a o pensionista",
    "score": 1
  },
  {
    "indicator": "I3.1",
    "text": "Trabaja para un empleador SIN afiliación al IESS",
    "score": 2
  },
  {
    "indicator": "I3.1",
    "text": "Independiente informal, sin RUC",
    "score": 2
  },
  {
    "indicator": "I3.1",
    "text": "Trabajo ocasional o por jornal",
    "score": 3
  },
  {
    "indicator": "I3.1",
    "text": "Sin trabajo remunerado (quehaceres domésticos o estudia)",
    "score": 3
  },
  {
    "indicator": "I3.1",
    "text": "Desempleado/a (busca trabajo)",
    "score": 4
  },
  {
    "indicator": "I3.2",
    "text": "No aplica (hogar con un solo cuidador)",
    "score": null,
    "not_applicable": true
  },
  {
    "indicator": "I3.2",
    "text": "Con relación de dependencia y afiliado/a al IESS",
    "score": 0
  },
  {
    "indicator": "I3.2",
    "text": "Independiente con RUC/RISE y aportes al IESS",
    "score": 1
  },
  {
    "indicator": "I3.2",
    "text": "Jubilado/a o pensionista",
    "score": 1
  },
  {
    "indicator": "I3.2",
    "text": "Trabaja para un empleador SIN afiliación al IESS",
    "score": 2
  },
  {
    "indicator": "I3.2",
    "text": "Independiente informal, sin RUC",
    "score": 2
  },
  {
    "indicator": "I3.2",
    "text": "Trabajo ocasional o por jornal",
    "score": 3
  },
  {
    "indicator": "I3.2",
    "text": "Sin trabajo remunerado (quehaceres domésticos o estudia)",
    "score": 3
  },
  {
    "indicator": "I3.2",
    "text": "Desempleado/a (busca trabajo)",
    "score": 4
  },
  {
    "indicator": "I3.3",
    "text": "Horario compatible con el cuidado del niño/a",
    "score": 0
  },
  {
    "indicator": "I3.3",
    "text": "Parcialmente compatible (requiere apoyo parcial)",
    "score": 2
  },
  {
    "indicator": "I3.3",
    "text": "Incompatible (jornada completa turnos rotativos o nocturnos)",
    "score": 4
  },
  {
    "indicator": "I3.4",
    "text": "No estudia actualmente",
    "score": 0
  },
  {
    "indicator": "I3.4",
    "text": "Estudia y cuenta con apoyo para el cuidado del niño/a",
    "score": 1
  },
  {
    "indicator": "I3.4",
    "text": "Estudia y NO cuenta con apoyo para el cuidado del niño/a",
    "score": 3
  },
  {
    "indicator": "I4.1",
    "text": "Sí cuenta con cuidador/a permanente y estable",
    "score": 0
  },
  {
    "indicator": "I4.1",
    "text": "Cuenta con cuidador/a pero de forma parcial o inestable",
    "score": 2
  },
  {
    "indicator": "I4.1",
    "text": "Cuidadores ocasionales o que rotan",
    "score": 3
  },
  {
    "indicator": "I4.1",
    "text": "No cuenta con cuidador/a permanente",
    "score": 4
  },
  {
    "indicator": "I4.1",
    "text": "Sin cuidador: el niño/a acompaña al adulto a su trabajo",
    "score": 4
  },
  {
    "indicator": "I4.2",
    "text": "No depende de terceros; arreglo estable",
    "score": 0
  },
  {
    "indicator": "I4.2",
    "text": "Depende de familiares con disponibilidad limitada",
    "score": 2
  },
  {
    "indicator": "I4.2",
    "text": "Depende de cuidadores ocasionales sin disponibilidad constante",
    "score": 3
  },
  {
    "indicator": "I4.2",
    "text": "Depende de familiares con alta probabilidad de discontinuidad",
    "score": 4
  },
  {
    "indicator": "I4.3",
    "text": "Ninguna hora",
    "score": 0
  },
  {
    "indicator": "I4.3",
    "text": "1 a 2 horas",
    "score": 1
  },
  {
    "indicator": "I4.3",
    "text": "3 a 4 horas",
    "score": 3
  },
  {
    "indicator": "I4.3",
    "text": "5 horas o más",
    "score": 4
  },
  {
    "indicator": "I4.4",
    "text": "Sin riesgo identificado",
    "score": 0
  },
  {
    "indicator": "I4.4",
    "text": "Riesgo posible",
    "score": 2
  },
  {
    "indicator": "I4.4",
    "text": "Riesgo alto o inminente",
    "score": 4
  },
  {
    "indicator": "I4.5",
    "text": "Ya accede a un servicio formal de cuidado infantil",
    "score": 0
  },
  {
    "indicator": "I4.5",
    "text": "Accede parcialmente o a un servicio informal",
    "score": 2
  },
  {
    "indicator": "I4.5",
    "text": "No accede a ningún servicio de cuidado infantil",
    "score": 4
  },
  {
    "indicator": "I5.1",
    "text": "Propia y totalmente pagada",
    "score": 0
  },
  {
    "indicator": "I5.1",
    "text": "Propia (pagando), arrendada o en anticresis",
    "score": 1
  },
  {
    "indicator": "I5.1",
    "text": "Prestada, cedida o por servicios",
    "score": 2
  },
  {
    "indicator": "I5.1",
    "text": "Invasión / sin documentos o alojamiento inestable",
    "score": 4
  },
  {
    "indicator": "I5.3",
    "text": "Cuenta con los 3 servicios básicos",
    "score": 0
  },
  {
    "indicator": "I5.3",
    "text": "Cuenta con 2 de los 3 servicios básicos",
    "score": 2
  },
  {
    "indicator": "I5.3",
    "text": "Cuenta con 1 o ningún servicio básico",
    "score": 4
  },
  {
    "indicator": "I5.4",
    "text": "Sin riesgos identificados",
    "score": 0
  },
  {
    "indicator": "I5.4",
    "text": "Riesgo moderado (estado de la vivienda o ubicación)",
    "score": 2
  },
  {
    "indicator": "I5.4",
    "text": "Riesgo alto (zona de deslaves ríos inseguridad vivienda en mal estado)",
    "score": 4
  },
  {
    "indicator": "I6.1",
    "text": "Sin condición que requiera cuidado especial",
    "score": 0
  },
  {
    "indicator": "I6.1",
    "text": "Condición que requiere cuidados adicionales, actualmente cubiertos",
    "score": 1
  },
  {
    "indicator": "I6.1",
    "text": "Condición que requiere cuidados adicionales, NO cubiertos",
    "score": 4
  },
  {
    "indicator": "I6.2",
    "text": "Sin limitación",
    "score": 0
  },
  {
    "indicator": "I6.2",
    "text": "Limitación parcial para el cuidado",
    "score": 2
  },
  {
    "indicator": "I6.2",
    "text": "Limitación severa para el cuidado",
    "score": 4
  },
  {
    "indicator": "I6.3",
    "text": "No aplica",
    "score": 0
  },
  {
    "indicator": "I6.3",
    "text": "Sí, con impacto moderado en el cuidado",
    "score": 2
  },
  {
    "indicator": "I6.3",
    "text": "Sí, con impacto severo en el cuidado",
    "score": 4
  },
  {
    "indicator": "I6.4",
    "text": "Acceso regular (afiliación/atención garantizada)",
    "score": 0
  },
  {
    "indicator": "I6.4",
    "text": "Acceso limitado o intermitente",
    "score": 2
  },
  {
    "indicator": "I6.4",
    "text": "Sin acceso a servicios de salud",
    "score": 4
  },
  {
    "indicator": "I7.1",
    "text": "No se identifican indicios",
    "score": 0
  },
  {
    "indicator": "I7.1",
    "text": "Indicios que ameritan observación",
    "score": 2
  },
  {
    "indicator": "I7.1",
    "text": "Indicios claros que ameritan derivación",
    "score": 4
  },
  {
    "indicator": "I7.2",
    "text": "No se identifican indicios",
    "score": 0
  },
  {
    "indicator": "I7.2",
    "text": "Indicios que ameritan observación",
    "score": 2
  },
  {
    "indicator": "I7.2",
    "text": "Indicios claros que ameritan derivación",
    "score": 4
  },
  {
    "indicator": "I7.3",
    "text": "Cuenta con redes de protección activas",
    "score": 0
  },
  {
    "indicator": "I7.3",
    "text": "Redes de protección limitadas",
    "score": 2
  },
  {
    "indicator": "I7.3",
    "text": "Sin ninguna red de protección",
    "score": 4
  },
  {
    "indicator": "I7.4",
    "text": "No aplica",
    "score": 0
  },
  {
    "indicator": "I7.4",
    "text": "Sí, con proceso de regularización/adaptación en curso",
    "score": 1
  },
  {
    "indicator": "I7.4",
    "text": "Sí, en situación de alta vulnerabilidad (reciente, irregular, sin redes)",
    "score": 3
  },
  {
    "indicator": "I7.5",
    "text": "No se identifican",
    "score": 0
  },
  {
    "indicator": "I7.5",
    "text": "Se identifican, requieren seguimiento",
    "score": 2
  },
  {
    "indicator": "I7.5",
    "text": "Se identifican, requieren derivación inmediata",
    "score": 4
  },
  {
    "indicator": "I8.1",
    "text": "Sí, disponibilidad amplia",
    "score": 0
  },
  {
    "indicator": "I8.1",
    "text": "Disponibilidad limitada",
    "score": 2
  },
  {
    "indicator": "I8.1",
    "text": "Sin disponibilidad",
    "score": 4
  },
  {
    "indicator": "I8.2",
    "text": "Apoyo frecuente y confiable",
    "score": 0
  },
  {
    "indicator": "I8.2",
    "text": "Apoyo ocasional",
    "score": 2
  },
  {
    "indicator": "I8.2",
    "text": "Apoyo inexistente o poco confiable",
    "score": 4
  },
  {
    "indicator": "I8.3",
    "text": "Cuenta con apoyo comunitario/institucional activo",
    "score": 0
  },
  {
    "indicator": "I8.3",
    "text": "Apoyo comunitario/institucional limitado",
    "score": 2
  },
  {
    "indicator": "I8.3",
    "text": "Sin apoyo comunitario/institucional",
    "score": 4
  }
];

export const VULN_LEGACY_OPTIONS: Option[] = [
  {
    "indicator": "I1.2",
    "text": "Ambos/el único cuidador con empleo formal",
    "score": 0
  },
  {
    "indicator": "I1.2",
    "text": "Un cuidador con empleo formal",
    "score": 1
  },
  {
    "indicator": "I1.2",
    "text": "Otro informal o sin empleo",
    "score": 1
  },
  {
    "indicator": "I1.2",
    "text": "Ambos/el único cuidador con empleo informal",
    "score": 2
  },
  {
    "indicator": "I1.2",
    "text": "Un cuidador desempleado",
    "score": 3
  },
  {
    "indicator": "I1.2",
    "text": "Busca empleo activamente",
    "score": 3
  },
  {
    "indicator": "I1.2",
    "text": "Ambos cuidadores desempleados o sin fuente de ingreso propia",
    "score": 4
  },
  {
    "indicator": "I2.1",
    "text": "Hogar monoparental_con apoyo familiar cercano disponible",
    "score": 2
  },
  {
    "indicator": "I2.1",
    "text": "Hogar monoparental con apoyo familiar cercano disponible",
    "score": 2
  },
  {
    "indicator": "I2.1",
    "text": "Hogar monoparental_sin apoyo familiar cercano disponible",
    "score": 3
  },
  {
    "indicator": "I2.1",
    "text": "Hogar monoparental sin apoyo familiar cercano disponible",
    "score": 3
  },
  {
    "indicator": "I3.1",
    "text": "Empleo formal estable",
    "score": 0
  },
  {
    "indicator": "I3.1",
    "text": "Empleo informal o actividad independiente",
    "score": 2
  },
  {
    "indicator": "I3.1",
    "text": "Desempleado/a busca empleo activamente",
    "score": 3
  },
  {
    "indicator": "I3.1",
    "text": "Sin empleo sin búsqueda activa registrada",
    "score": 1
  },
  {
    "indicator": "I3.2",
    "text": "Empleo formal estable",
    "score": 0
  },
  {
    "indicator": "I3.2",
    "text": "Empleo informal o actividad independiente",
    "score": 1
  },
  {
    "indicator": "I3.2",
    "text": "Desempleado/a",
    "score": 2
  },
  {
    "indicator": "I3.2",
    "text": "Sin empleo sin búsqueda activa",
    "score": 3
  },
  {
    "indicator": "I5.1",
    "text": "Propia",
    "score": 0
  },
  {
    "indicator": "I5.1",
    "text": "Arrendada",
    "score": 1
  },
  {
    "indicator": "I5.1",
    "text": "Prestada o cedida",
    "score": 2
  },
  {
    "indicator": "I5.1",
    "text": "Situación de alojamiento inestable (albergue compartida forzosamente etc.)",
    "score": 4
  },
  {
    "indicator": "I5.1",
    "text": "Situación de alojamiento inestable",
    "score": 4
  },
  {
    "indicator": "I6.1",
    "text": "Condición que requiere cuidados adicionales_actualmente cubiertos",
    "score": 1
  },
  {
    "indicator": "I6.1",
    "text": "Condición que requiere cuidados adicionales actualmente cubiertos",
    "score": 1
  },
  {
    "indicator": "I6.1",
    "text": "Condición que requiere cuidados adicionales_ NO cubiertos",
    "score": 4
  },
  {
    "indicator": "I6.1",
    "text": "Condición que requiere cuidados adicionales NO cubiertos",
    "score": 4
  },
  {
    "indicator": "I6.3",
    "text": "Sí_con impacto moderado en el cuidado",
    "score": 2
  },
  {
    "indicator": "I6.3",
    "text": "Sí con impacto moderado en el cuidado",
    "score": 2
  },
  {
    "indicator": "I6.3",
    "text": "Sí_con impacto severo en el cuidado",
    "score": 4
  },
  {
    "indicator": "I6.3",
    "text": "Sí con impacto severo en el cuidado",
    "score": 4
  },
  {
    "indicator": "I7.4",
    "text": "Sí_ con proceso de regularización/adaptación en curso",
    "score": 1
  },
  {
    "indicator": "I7.4",
    "text": "Sí con proceso de regularización/adaptación en curso",
    "score": 1
  },
  {
    "indicator": "I7.4",
    "text": "Sí_en situación de alta vulnerabilidad (reciente, irregular, sin redes)",
    "score": 3
  },
  {
    "indicator": "I7.4",
    "text": "Sí en situación de alta vulnerabilidad",
    "score": 3
  },
  {
    "indicator": "I7.5",
    "text": "Se identifican_requieren seguimiento",
    "score": 2
  },
  {
    "indicator": "I7.5",
    "text": "Se identifican requieren seguimiento",
    "score": 2
  },
  {
    "indicator": "I7.5",
    "text": "Se identifican_requieren derivación inmediata",
    "score": 4
  },
  {
    "indicator": "I7.5",
    "text": "Se identifican requieren derivación inmediata",
    "score": 4
  },
  {
    "indicator": "I8.1",
    "text": "Sí_disponibilidad amplia",
    "score": 0
  },
  {
    "indicator": "I8.1",
    "text": "Sí disponibilidad amplia",
    "score": 0
  }
];

export const VULN_RANGES = [
  {
    "level": "Vulnerabilidad baja",
    "from": 0.0,
    "to": 24.9999,
    "semaphore": "VERDE",
    "color": "63BE7B"
  },
  {
    "level": "Vulnerabilidad moderada",
    "from": 25.0,
    "to": 49.9999,
    "semaphore": "AMARILLO",
    "color": "FFEB84"
  },
  {
    "level": "Vulnerabilidad alta",
    "from": 50.0,
    "to": 74.9999,
    "semaphore": "NARANJA",
    "color": "F8A354"
  },
  {
    "level": "Vulnerabilidad crítica",
    "from": 75.0,
    "to": 100.0,
    "semaphore": "ROJO",
    "color": "F8696B"
  }
];

export const VULN_PRIOS = [
  {
    "name": "PRIORIDAD 3",
    "from": 0.0,
    "to": 25.0,
    "desc": "Nivel VERDE sin alerta."
  },
  {
    "name": "PRIORIDAD 2",
    "from": 25.0,
    "to": 50.0,
    "desc": "Nivel AMARILLO (por puntaje o por piso)."
  },
  {
    "name": "PRIORIDAD 1",
    "from": 50.0,
    "to": 100.0,
    "desc": "Alerta de protección, nivel NARANJA o ROJO, o D4 alcanza >= 75% de su peso."
  }
];

export const VULN_FLOORS: FloorRule[] = [
  {
    "code": "P-1",
    "condition": "Hogar sin ingresos, o ingreso por persona menor a la línea de pobreza extrema (USD 52,07)",
    "min_semaphore": "NARANJA"
  },
  {
    "code": "P-2",
    "condition": "Ingreso por persona menor a la línea de pobreza (USD 92,40)",
    "min_semaphore": "AMARILLO"
  },
  {
    "code": "P-3",
    "condition": "Ficha socioeconómica con resultado VULNERABILIDAD ALTA",
    "min_semaphore": "AMARILLO"
  },
  {
    "code": "P-4",
    "condition": "Alerta de protección activa",
    "min_semaphore": "NARANJA"
  },
  {
    "code": "P-5",
    "condition": "Algún indicador de cuidado infantil I4.1 a I4.4 con puntaje >= 3",
    "min_semaphore": "AMARILLO"
  }
];

export const VULN_PROTECTION_INDICATORS: string[] = [
  "I7.1",
  "I7.2",
  "I7.3",
  "I7.5"
];

export const VULN_THRESHOLDS = {
  "LineaPobreza": 92.4,
  "LineaPobrezaExtrema": 52.07,
  "CanastaRef": 92.4,
  "RatioLP_200": 2.0,
  "RatioLP_150": 1.5,
  "RatioLP_100": 1.0,
  "SaldoPctOptimo": 0.1,
  "SaldoPctDeficitModerado": -0.2,
  "DepT_2": 2,
  "DepT_3": 3,
  "DepT_4": 4,
  "DepT_5": 5,
  "NnaT_2": 2,
  "NnaT_3": 3,
  "NnaT_4": 4,
  "HacT_2": 2,
  "HacT_3": 3,
  "D4Prio1Pct": 75.0,
  "D4AltaPct": 60.0,
  "D4MediaPct": 30.0
};

export const DOCUMENT_TYPES: string[] = [
  "Cédula",
  "Pasaporte",
  "Cédula extranjera",
  "Documento de otro país",
  "No tiene"
];

export const CAREGIVER_LABOR_OPTIONS: string[] = [
  "Con relación de dependencia y afiliado/a al IESS",
  "Independiente con RUC/RISE y aportes al IESS",
  "Jubilado/a o pensionista",
  "Trabaja para un empleador SIN afiliación al IESS",
  "Independiente informal, sin RUC",
  "Trabajo ocasional o por jornal",
  "Sin trabajo remunerado (quehaceres domésticos o estudia)",
  "Desempleado/a (busca trabajo)"
];

export const VULN_ESTADOS = ["En proceso", "Completa", "Pendiente de revisión", "Validada", "Admitida", "No admitida", "Lista de espera"];
export const AUTO_INDICATORS = ["I1.1", "I1.2", "I1.4", "I1.5", "I2.2", "I5.2"];
export const SELECT_INDICATORS = VULN_INDICATORS.filter((i) => !AUTO_INDICATORS.includes(i.id));
export interface RangeDef { level: string; from: number; to: number; semaphore: string; color: string; }
export const CMCI_LIST = ["CMCI Guasmo", "CMCI Bahía", "CMCI Orquídeas", "Otro Centro"];
export const CMCI_CODES: Record<string, string> = { "CMCI Guasmo": "GU", "CMCI Bahía": "BH", "CMCI Orquídeas": "OR", "Otro Centro": "XX" };

/** Normaliza etiquetas de centro para que coincidan con los valores estándar de CMCI_LIST */
export function normalizeCenterLabel(label: string | undefined | null): string | null {
  if (!label) return null;
  const match = CMCI_LIST.find((c) => c.toLowerCase() === label.toLowerCase());
  if (match) return match;
  for (const c of CMCI_LIST) {
    if (label.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(label.toLowerCase())) {
      return c;
    }
  }
  return null;
}
export const AGE_MIN = 12; export const AGE_MAX = 42;

export const POVERTY_LINES = {
  "linea_pobreza": 92.4,
  "linea_pobreza_extrema": 52.07,
  "source": "INEC – ENEMDU diciembre 2025"
};
export const NSE_DIMENSIONS: NseDimension[] = [
  {
    "code": "Vivienda",
    "max_score": 236
  },
  {
    "code": "Educación",
    "max_score": 171
  },
  {
    "code": "Económica",
    "max_score": 170
  },
  {
    "code": "Bienes",
    "max_score": 163
  },
  {
    "code": "Tecnología",
    "max_score": 161
  },
  {
    "code": "Hábitos de consumo",
    "max_score": 99
  }
];
export const NSE_STRATA: NseStratum[] = [
  {
    "stratum": "A",
    "from": 845.1,
    "to": 1000.0,
    "level": "Alto",
    "vulnerability": "BAJA"
  },
  {
    "stratum": "B",
    "from": 696.1,
    "to": 845.0,
    "level": "Medio alto",
    "vulnerability": "BAJA"
  },
  {
    "stratum": "C+",
    "from": 535.1,
    "to": 696.0,
    "level": "Medio típico",
    "vulnerability": "BAJA"
  },
  {
    "stratum": "C-",
    "from": 316.1,
    "to": 535.0,
    "level": "Medio bajo",
    "vulnerability": "MEDIA"
  },
  {
    "stratum": "D",
    "from": 0.0,
    "to": 316.0,
    "level": "Bajo",
    "vulnerability": "ALTA"
  }
];
export const NSE_QUESTIONS: NseQuestion[] = [
  {
    "id": "Q1",
    "dim": "Vivienda",
    "question": "Tipo de vivienda",
    "options": [
      {
        "text": "Casa / villa",
        "score": 59
      },
      {
        "text": "Departamento en casa o edificio",
        "score": 59
      },
      {
        "text": "Cuarto(s) en casa de inquilinato",
        "score": 59
      },
      {
        "text": "Suite de lujo",
        "score": 59
      },
      {
        "text": "Mediagua",
        "score": 40
      },
      {
        "text": "Rancho",
        "score": 4
      },
      {
        "text": "Choza / covacha / otro",
        "score": 0
      }
    ]
  },
  {
    "id": "Q2",
    "dim": "Vivienda",
    "question": "Material predominante de las paredes exteriores",
    "options": [
      {
        "text": "Hormigón",
        "score": 59
      },
      {
        "text": "Ladrillo o bloque",
        "score": 55
      },
      {
        "text": "Adobe o tapia",
        "score": 47
      },
      {
        "text": "Caña revestida, bahareque o madera",
        "score": 17
      },
      {
        "text": "Caña no revestida u otros materiales",
        "score": 0
      }
    ]
  },
  {
    "id": "Q3",
    "dim": "Vivienda",
    "question": "Material predominante del piso",
    "options": [
      {
        "text": "Duela, parquet, tablón o piso flotante",
        "score": 48
      },
      {
        "text": "Cerámica, baldosa, vinil o marmetón",
        "score": 46
      },
      {
        "text": "Ladrillo o cemento",
        "score": 34
      },
      {
        "text": "Tabla sin tratar",
        "score": 32
      },
      {
        "text": "Tierra, caña u otros materiales",
        "score": 0
      }
    ]
  },
  {
    "id": "Q4",
    "dim": "Vivienda",
    "question": "Cuartos de baño con ducha de uso exclusivo del hogar",
    "options": [
      {
        "text": "Ninguno",
        "score": 0
      },
      {
        "text": "1",
        "score": 12
      },
      {
        "text": "2",
        "score": 24
      },
      {
        "text": "3 o más",
        "score": 32
      }
    ]
  },
  {
    "id": "Q5",
    "dim": "Vivienda",
    "question": "Tipo de servicio higiénico",
    "options": [
      {
        "text": "Conectado a red pública de alcantarillado",
        "score": 38
      },
      {
        "text": "Conectado a pozo séptico",
        "score": 22
      },
      {
        "text": "Conectado a pozo ciego",
        "score": 18
      },
      {
        "text": "Descarga directa al mar, río, lago o quebrada",
        "score": 18
      },
      {
        "text": "Letrina",
        "score": 15
      },
      {
        "text": "No tiene",
        "score": 0
      }
    ]
  },
  {
    "id": "Q6",
    "dim": "Educación",
    "question": "Nivel de instrucción del jefe/a de hogar",
    "options": [
      {
        "text": "Sin estudios",
        "score": 0
      },
      {
        "text": "Primaria incompleta (hasta 2 años)",
        "score": 21
      },
      {
        "text": "Primaria incompleta (3 años o más)",
        "score": 21
      },
      {
        "text": "Primaria completa",
        "score": 39
      },
      {
        "text": "Secundaria / bachillerato incompleto",
        "score": 41
      },
      {
        "text": "Secundaria / bachillerato completo",
        "score": 65
      },
      {
        "text": "Superior: hasta 3 años",
        "score": 91
      },
      {
        "text": "Superior: 4 años o más (sin posgrado)",
        "score": 127
      },
      {
        "text": "Posgrado",
        "score": 171
      }
    ]
  },
  {
    "id": "Q7",
    "dim": "Económica",
    "question": "Algún miembro del hogar está afiliado al IESS, ISSFA o ISSPOL",
    "options": [
      {
        "text": "Sí",
        "score": 39
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q8",
    "dim": "Económica",
    "question": "Algún miembro tiene seguro de salud privado o seguro de vida",
    "options": [
      {
        "text": "Sí",
        "score": 55
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q9",
    "dim": "Económica",
    "question": "Ocupación del jefe/a de hogar",
    "options": [
      {
        "text": "Docente",
        "score": 76
      },
      {
        "text": "Profesional científico o intelectual",
        "score": 69
      },
      {
        "text": "Técnico/a o profesional de nivel medio",
        "score": 46
      },
      {
        "text": "Empleado/a de oficina",
        "score": 31
      },
      {
        "text": "Fuerzas Armadas / Policía",
        "score": 54
      },
      {
        "text": "Comerciante o trabajador/a de servicios",
        "score": 18
      },
      {
        "text": "Agricultor/a o pescador/a calificado",
        "score": 17
      },
      {
        "text": "Artesano/a u oficios (albañil, mecánico, costurera…)",
        "score": 17
      },
      {
        "text": "Operador/a de máquinas o chofer",
        "score": 17
      },
      {
        "text": "Trabajo no calificado (jornalero, limpieza, vendedor ambulante…)",
        "score": 0
      },
      {
        "text": "Desocupado/a (busca trabajo)",
        "score": 14
      },
      {
        "text": "Inactivo/a (ama de casa, jubilado/a, estudiante)",
        "score": 17
      }
    ]
  },
  {
    "id": "Q10",
    "dim": "Bienes",
    "question": "Tiene teléfono convencional",
    "options": [
      {
        "text": "Sí",
        "score": 19
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q11",
    "dim": "Bienes",
    "question": "Tiene cocina con horno",
    "options": [
      {
        "text": "Sí",
        "score": 29
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q12",
    "dim": "Bienes",
    "question": "Tiene refrigeradora",
    "options": [
      {
        "text": "Sí",
        "score": 30
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q13",
    "dim": "Bienes",
    "question": "Tiene lavadora",
    "options": [
      {
        "text": "Sí",
        "score": 18
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q14",
    "dim": "Bienes",
    "question": "Tiene equipo de sonido",
    "options": [
      {
        "text": "Sí",
        "score": 18
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q15",
    "dim": "Bienes",
    "question": "Televisores a color en el hogar",
    "options": [
      {
        "text": "Ninguno",
        "score": 0
      },
      {
        "text": "1",
        "score": 9
      },
      {
        "text": "2",
        "score": 23
      },
      {
        "text": "3 o más",
        "score": 34
      }
    ]
  },
  {
    "id": "Q16",
    "dim": "Bienes",
    "question": "Vehículos de uso exclusivo del hogar",
    "options": [
      {
        "text": "Ninguno",
        "score": 0
      },
      {
        "text": "1",
        "score": 6
      },
      {
        "text": "2",
        "score": 11
      },
      {
        "text": "3 o más",
        "score": 15
      }
    ]
  },
  {
    "id": "Q17",
    "dim": "Tecnología",
    "question": "Tiene servicio de internet en el hogar",
    "options": [
      {
        "text": "Sí",
        "score": 45
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q18",
    "dim": "Tecnología",
    "question": "Tiene computadora de escritorio",
    "options": [
      {
        "text": "Sí",
        "score": 35
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q19",
    "dim": "Tecnología",
    "question": "Tiene computadora portátil (laptop)",
    "options": [
      {
        "text": "Sí",
        "score": 39
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q20",
    "dim": "Tecnología",
    "question": "Celulares activos en el hogar",
    "options": [
      {
        "text": "Ninguno",
        "score": 0
      },
      {
        "text": "1",
        "score": 8
      },
      {
        "text": "2",
        "score": 22
      },
      {
        "text": "3",
        "score": 32
      },
      {
        "text": "4 o más",
        "score": 42
      }
    ]
  },
  {
    "id": "Q21",
    "dim": "Hábitos de consumo",
    "question": "Compran la vestimenta en centros comerciales",
    "options": [
      {
        "text": "Sí",
        "score": 6
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q22",
    "dim": "Hábitos de consumo",
    "question": "Alguien usó internet en los últimos 6 meses",
    "options": [
      {
        "text": "Sí",
        "score": 26
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q23",
    "dim": "Hábitos de consumo",
    "question": "Alguien usa correo electrónico personal (no del trabajo)",
    "options": [
      {
        "text": "Sí",
        "score": 27
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q24",
    "dim": "Hábitos de consumo",
    "question": "Alguien está registrado en una red social",
    "options": [
      {
        "text": "Sí",
        "score": 28
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  },
  {
    "id": "Q25",
    "dim": "Hábitos de consumo",
    "question": "Alguien leyó un libro completo en los últimos 3 meses",
    "options": [
      {
        "text": "Sí",
        "score": 12
      },
      {
        "text": "No",
        "score": 0
      }
    ]
  }
];

export const SOCIO_WEIGHTS = [
  { key: "B62", dim: "Ingreso y capacidad económica", w: 0.30 },
  { key: "B63", dim: "Composición y dependencia", w: 0.15 },
  { key: "B64", dim: "Situación laboral", w: 0.15 },
  { key: "B65", dim: "Condiciones de vivienda", w: 0.15 },
  { key: "B66", dim: "Servicios básicos", w: 0.10 },
  { key: "B67", dim: "Gastos y carga económica", w: 0.10 },
  { key: "B68", dim: "Educación y complementarias", w: 0.05 },
];
export const SOCIO_THRESHOLDS = {
  hacinamiento_moderado: 3, hacinamiento_elevado: 4, carga_alta: 0.9, carga_media: 0.7,
  corte_ingreso_alto: 600, corte_ingreso_medio: 300,
};
export const SOCIO_RANGES = [
  { level: "alta", from: 0, to: 49.999 },
  { level: "media", from: 50, to: 74.999 },
  { level: "baja", from: 75, to: 100 },
];

export interface CountryConfig {
  country_iso: string; phone_prefix: string; id_type: string; id_validation: string;
  timezone: string; currency: string; canasta_ref: number; age_min: number; age_max: number;
  id_min_length?: number;
}
export const COUNTRY_CONFIGS: Record<string, CountryConfig> = {
  EC: { country_iso: "EC", phone_prefix: "593", id_type: "cedula", id_validation: "modulo-10", timezone: "America/Guayaquil", currency: "USD", canasta_ref: 92.4, age_min: 12, age_max: 42, id_min_length: 10 },
};
export const DEFAULT_COUNTRY = "EC";

export const BIBLIOTECA_CATEGORIAS = [
  { n: 1, slug: "protocolo-ingreso", title: "Protocolo de requisitos de ingreso" },
  { n: 2, slug: "ficha-postulacion", title: "Ficha de postulación" },
  { n: 3, slug: "ficha-cdp", title: "Ficha CDP" },
  { n: 4, slug: "ficha-socioeconomica", title: "Ficha socioeconómica (blanco)" },
  { n: 5, slug: "ficha-vulnerabilidad", title: "Ficha de vulnerabilidad (blanco)" },
  { n: 6, slug: "informe-visita", title: "Informe técnico de visita" },
  { n: 7, slug: "acta-compromiso", title: "Acta de compromiso / corresponsabilidad" },
  { n: 8, slug: "consentimiento", title: "Consentimiento informado" },
  { n: 9, slug: "autorizacion-imagen", title: "Autorización de imagen" },
  { n: 10, slug: "ficha-idii", title: "Ficha IDII" },
  { n: 11, slug: "historia-clinica", title: "Historia clínica" },
  { n: 12, slug: "monitoreo-nutricional", title: "Monitoreo nutricional + curvas" },
  { n: 13, slug: "ficha-alimentacion", title: "Ficha diaria de alimentación" },
  { n: 14, slug: "menu-semanal", title: "Menú semanal" },
  { n: 15, slug: "informe-mensual", title: "Informe mensual (por rol)" },
];

export function optionsOf(indicatorId: string): Option[] {
  return VULN_OPTIONS.filter((o) => o.indicator === indicatorId);
}
