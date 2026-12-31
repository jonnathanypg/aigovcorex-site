"use client";
/** Ficha socioeconómica: B64/B65/B68 literales §10.1, E62 SUMPRODUCT, E63. */
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { CMCI_LIST, SOCIO_WEIGHTS, NSE_DIMENSIONS, NSE_QUESTIONS } from "@/lib/cmci/params";
import { computeSocioeconomic, ageMonths, type SocioInputs } from "@/lib/cmci/engine";
import { cmciService } from "@/services/cmci.service";
import { ChildSearchSelect, type ChildOption, type ChildFull } from "@/components/cmci/child-search-select";
import { buildUnifiedChildCode, pickUnifiedCode, findMatchingCmci } from "@/lib/cmci/child-code";

const ING_LABELS = ["Sueldos", "Jornales", "Independiente", "Negocios", "Pensiones", "Bonos", "Ayudas", "Otros"];
const EGR_LABELS = ["Alimentación", "Arriendo", "Básicos", "Transporte", "Educación", "Salud", "Cuidado", "Deudas", "Vestimenta", "Otros"];
const SERV_LABELS = ["Agua", "Luz", "Alcantarillado", "Internet", "Recolección", "Gas"];

export function SocioeconomicForm({ recordId }: { recordId?: string } = {}) {
  const router = useRouter();
  const { toast } = useToast();
  const [codigo, setCodigo] = useState("");
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [nino, setNino] = useState("");
  const [nacimiento, setNacimiento] = useState("");
  const [cmci, setCmci] = useState(CMCI_LIST[0]);
  const [representante, setRepresentante] = useState("");
  const [telefono, setTelefono] = useState("");
  const [integrantes, setIntegrantes] = useState(1);
  const [menores5, setMenores5] = useState(0);
  const [de5a17, setDe5a17] = useState(0);
  const [adultos, setAdultos] = useState(0);
  const [mayores, setMayores] = useState(0);
  const [discapacidad, setDiscapacidad] = useState(0);
  const [enfermedad, setEnfermedad] = useState(0);
  const [trabajan, setTrabajan] = useState(0);
  const [generanIngreso, setGeneranIngreso] = useState(0);
  const [dormitorios, setDormitorios] = useState(1);
  const [ingresos, setIngresos] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0]);
  const [egresos, setEgresos] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const [tenencia, setTenencia] = useState("Arrendada");
  const [tipoVivienda, setTipoVivienda] = useState("Casa");
  const [situacionLaboral, setSituacionLaboral] = useState("Empleo informal");
  const [educacion, setEducacion] = useState("Secundaria incompleta");
  const [servicios, setServicios] = useState<boolean[]>([false, false, false, false, false, false]);
  const [nseAnswers, setNseAnswers] = useState<Record<string, string>>({});
  const [nbi, setNbi] = useState<{ vivienda: boolean; hacinamiento: boolean; servicios: boolean; educacion: boolean; dependencia: boolean }>({
    vivienda: false, hacinamiento: false, servicios: false, educacion: false, dependencia: false,
  });
  const [childId, setChildId] = useState<number | null>(null);

  useEffect(() => {
    if (!recordId) return;
    let cancelled = false;
    (async () => {
      const r = await cmciService.getSocio(recordId).catch(() => undefined);
      if (cancelled || !r) return;
      setCodigo(r.codigo || "");
      setFecha(r.fecha || new Date().toISOString().slice(0, 10));
      setNino(r.nino || "");
      setNacimiento(r.nacimiento || "");
      if (r.cmci) setCmci(r.cmci);
      if (r.child_id) setChildId(r.child_id);
      setRepresentante(r.representante || "");
      setTelefono(r.telefono || "");
      const p = (r.payload ?? {}) as Partial<SocioInputs>;
      if (typeof p.integrantes === "number") setIntegrantes(p.integrantes);
      if (typeof p.menores5 === "number") setMenores5(p.menores5);
      if (typeof p.de5a17 === "number") setDe5a17(p.de5a17);
      if (typeof p.adultos === "number") setAdultos(p.adultos);
      if (typeof p.mayores === "number") setMayores(p.mayores);
      if (typeof p.discapacidad === "number") setDiscapacidad(p.discapacidad);
      if (typeof p.enfermedad === "number") setEnfermedad(p.enfermedad);
      if (typeof p.trabajan === "number") setTrabajan(p.trabajan);
      if (typeof p.generanIngreso === "number") setGeneranIngreso(p.generanIngreso);
      if (typeof p.dormitorios === "number") setDormitorios(p.dormitorios);
      if (Array.isArray(p.ingresos) && p.ingresos.length === 8) setIngresos(p.ingresos.map((n) => Number(n) || 0));
      if (Array.isArray(p.egresos) && p.egresos.length === 10) setEgresos(p.egresos.map((n) => Number(n) || 0));
      if (typeof p.tenencia === "string" && p.tenencia) setTenencia(p.tenencia);
      if (typeof p.tipoVivienda === "string" && p.tipoVivienda) setTipoVivienda(p.tipoVivienda);
      if (typeof p.situacionLaboral === "string" && p.situacionLaboral) setSituacionLaboral(p.situacionLaboral);
      if (typeof p.educacion === "string" && p.educacion) setEducacion(p.educacion);
      if (Array.isArray(p.servicios) && p.servicios.length === 6) setServicios(p.servicios.map(Boolean));
    })();
    return () => { cancelled = true; };
  }, [recordId]);

  const resetSocioFields = () => {
    setIntegrantes(1);
    setMenores5(0);
    setDe5a17(0);
    setAdultos(0);
    setMayores(0);
    setDiscapacidad(0);
    setEnfermedad(0);
    setTrabajan(0);
    setGeneranIngreso(0);
    setDormitorios(1);
    setIngresos([0, 0, 0, 0, 0, 0, 0, 0]);
    setEgresos([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    setTenencia("Arrendada");
    setTipoVivienda("Casa");
    setSituacionLaboral("Empleo informal");
    setEducacion("Secundaria incompleta");
    setServicios([false, false, false, false, false, false]);
  };

  /** Al seleccionar un niño: limpia campos previos y precarga la última ficha socioeconómica real si existe. */
  const handleChildSelect = async (opt: ChildOption | null, full: ChildFull | null) => {
    if (!opt) {
      setChildId(null);
      setCodigo("");
      setNino("");
      setNacimiento("");
      setRepresentante("");
      setTelefono("");
      resetSocioFields();
      return;
    }
    setChildId(opt.id);
    resetSocioFields();

    // 1. Centro: autoseleccionar desde center_name o tenant_id del niño
    const matchedCenter = findMatchingCmci(opt.center_name, opt.tenant_id, CMCI_LIST);
    if (matchedCenter) {
      setCmci(matchedCenter);
    }

    // 2. Código único unificado compartido entre fichas
    const unifiedFallback = buildUnifiedChildCode(opt.id, opt.center_name || cmci);
    const chosenCode = pickUnifiedCode(full, unifiedFallback);
    if (chosenCode) {
      setCodigo(chosenCode);
    }

    const reps = full?.representatives ?? [];
    const mainRep = reps[0] ?? opt.representative;
    const birth = (full?.child?.birth_date ?? opt.birth_date ?? "") as string;
    setNino(opt.full_name);
    setNacimiento(birth ? String(birth).slice(0, 10) : "");
    const fam = (full?.family ?? {}) as Record<string, unknown>;
    const repName = mainRep?.full_name || (typeof fam.representative_name === "string" ? fam.representative_name : "") || "";
    const repPhone = mainRep?.phone || (typeof fam.phone_primary === "string" ? fam.phone_primary : "") || "";
    setRepresentante(repName);
    setTelefono(repPhone);

    // 3. Precargar última ficha socioeconómica guardada del niño (si existe)
    try {
      const prevList = await cmciService.listSocio({ child_id: String(opt.id), per_page: 1 });
      const last = prevList?.[0];
      const p = (last?.payload ?? {}) as Partial<SocioInputs>;
      if (last && p && typeof p === "object") {
        if (last.fecha) setFecha(String(last.fecha).slice(0, 10));
        if (!repName && last.representante) setRepresentante(last.representante);
        if (!repPhone && last.telefono) setTelefono(last.telefono);
        if (typeof p.integrantes === "number") setIntegrantes(p.integrantes);
        if (typeof p.menores5 === "number") setMenores5(p.menores5);
        if (typeof p.de5a17 === "number") setDe5a17(p.de5a17);
        if (typeof p.adultos === "number") setAdultos(p.adultos);
        if (typeof p.mayores === "number") setMayores(p.mayores);
        if (typeof p.discapacidad === "number") setDiscapacidad(p.discapacidad);
        if (typeof p.enfermedad === "number") setEnfermedad(p.enfermedad);
        if (typeof p.trabajan === "number") setTrabajan(p.trabajan);
        if (typeof p.generanIngreso === "number") setGeneranIngreso(p.generanIngreso);
        if (typeof p.dormitorios === "number") setDormitorios(p.dormitorios);
        if (Array.isArray(p.ingresos) && p.ingresos.length === 8) setIngresos(p.ingresos.map((n) => Number(n) || 0));
        if (Array.isArray(p.egresos) && p.egresos.length === 10) setEgresos(p.egresos.map((n) => Number(n) || 0));
        if (typeof p.tenencia === "string" && p.tenencia) setTenencia(p.tenencia);
        if (typeof p.tipoVivienda === "string" && p.tipoVivienda) setTipoVivienda(p.tipoVivienda);
        if (typeof p.situacionLaboral === "string" && p.situacionLaboral) setSituacionLaboral(p.situacionLaboral);
        if (typeof p.educacion === "string" && p.educacion) setEducacion(p.educacion);
        if (Array.isArray(p.servicios) && p.servicios.length === 6) setServicios(p.servicios.map(Boolean));
        toast({ title: "Última ficha cargada", description: `${opt.full_name} — se precargaron los datos de su última ficha socioeconómica.` });
        return;
      }
    } catch {
      // Si no hay ficha previa o falla la consulta, se mantiene limpio en 0
    }
    setFecha(new Date().toISOString().slice(0, 10));
    toast({ title: "Niño/a vinculado", description: `${opt.full_name} — sin ficha socioeconómica previa, formulario listo en blanco.` });
  };

  const inputs: SocioInputs = useMemo(() => {
    const hasNse = Object.keys(nseAnswers).length > 0;
    const hasNbi = Object.values(nbi).some(Boolean);
    return {
      integrantes, menores5, de5a17, adultos, mayores, discapacidad, enfermedad,
      trabajan, generanIngreso, dormitorios, ingresos, egresos, tenencia, tipoVivienda,
      situacionLaboral, educacion, servicios, bono: "Sí", ayuda: "No",
      ...(hasNse ? { nseAnswers } : {}),
      ...(hasNse || hasNbi ? { nbi } : {}),
    };
  }, [integrantes, menores5, de5a17, adultos, mayores, discapacidad, enfermedad, trabajan, generanIngreso, dormitorios, ingresos, egresos, tenencia, tipoVivienda, situacionLaboral, educacion, servicios, nseAnswers, nbi]);

  const r = useMemo(() => computeSocioeconomic(inputs), [inputs]);
  const edad = nacimiento ? ageMonths(nacimiento, fecha) : 0;

  const setArr = (arr: number[], i: number, v: number, set: (x: number[]) => void) => {
    const c = [...arr]; c[i] = Number.isFinite(v) ? v : 0; set(c);
  };

  const handleSave = async () => {
    if (!codigo || !nino) {
      toast({ title: "Faltan datos", description: "Código y niño/a obligatorios.", variant: "destructive" });
      return;
    }
    try {
      const rec = await cmciService.createSocio({
        codigo, fecha, nino, nacimiento, cmci, child_id: childId ?? undefined, representante, telefono,
        total: r.total, clasificacion: r.clasificacion, perCapita: r.E19,
        payload: { ...inputs, edadMeses: edad, resultado: r },
      });
      toast({ title: "Ficha guardada", description: `${codigo} — ${r.total.toFixed(1)} (${r.clasificacion})` });
      router.push(`/admision/ficha-socioeconomica/${rec.id}`);
    } catch (e) {
      toast({ title: "No se pudo guardar", description: e instanceof Error ? e.message : "Error backend (401/403/404).", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <Card><CardHeader><CardTitle>Identificación</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-4">
          <div className="md:col-span-4"><ChildSearchSelect onSelect={handleChildSelect} /></div>
          <div><Label>Código *</Label><Input value={codigo} onChange={(e) => setCodigo(e.target.value)} /></div>
          <div><Label>Fecha</Label><Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
          <div><Label>Niño/a *</Label><Input value={nino} onChange={(e) => setNino(e.target.value)} /></div>
          <div><Label>Nacimiento</Label><Input type="date" value={nacimiento} onChange={(e) => setNacimiento(e.target.value)} /></div>
          <div><Label>Centro</Label><Select value={cmci} onValueChange={setCmci}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{CMCI_LIST.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
          <div><Label>Representante</Label><Input value={representante} onChange={(e) => setRepresentante(e.target.value)} /></div>
          <div><Label>Teléfono</Label><Input value={telefono} onChange={(e) => setTelefono(e.target.value)} /></div>
          <div><Label>Edad meses (DATEDIF)</Label><Input value={nacimiento ? String(edad) : ""} readOnly /></div>
        </CardContent></Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Composición del Hogar</CardTitle>
            <p className="text-xs text-muted-foreground">Distribución etaria y económica de los miembros</p>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[["Integrantes", integrantes, setIntegrantes], ["< 5 años", menores5, setMenores5], ["5 a 17 años", de5a17, setDe5a17], ["Adultos", adultos, setAdultos], ["Adultos mayores", mayores, setMayores], ["Discapacidad", discapacidad, setDiscapacidad], ["Enfermedad grave", enfermedad, setEnfermedad], ["Trabajan", trabajan, setTrabajan], ["Generan ingreso", generanIngreso, setGeneranIngreso], ["Dormitorios", dormitorios, setDormitorios]].map(([l, v, s]) => (
              <div key={l as string}><Label className="text-xs">{l as string}</Label><Input type="number" className="h-9" value={v as number} onChange={(e) => (s as (n: number) => void)(Number(e.target.value))} /></div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Vivienda, Empleo y Educación</CardTitle>
            <p className="text-xs text-muted-foreground">Condiciones estructurales y laborales del núcleo</p>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="grid grid-cols-2 gap-2">
              <div><Label className="text-xs">Tenencia</Label><Select value={tenencia} onValueChange={setTenencia}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent>{["Propia", "Arrendada", "Prestada/Cedida", "Anticresis", "Por servicios", "Inestable"].map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
              <div><Label className="text-xs">Tipo de Vivienda</Label><Select value={tipoVivienda} onValueChange={setTipoVivienda}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent>{["Casa", "Departamento", "Cuarto", "Media agua", "Rancho", "Otro"].map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div><Label className="text-xs">Situación Laboral</Label><Select value={situacionLaboral} onValueChange={setSituacionLaboral}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent>{["Empleo formal", "Jubilado/a", "Empleo informal", "Trabajo independiente", "Desempleo", "Otro"].map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
            <div><Label className="text-xs">Nivel Educativo Principal</Label><Select value={educacion} onValueChange={setEducacion}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent>{["Sin escolaridad", "Primaria incompleta", "Primaria completa", "Secundaria incompleta", "Bachillerato completo", "Técnico/tecnológico", "Universitario", "Posgrado"].map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label className="text-xs">Servicios Básicos Disponibles</Label>
                <span className="text-xs font-semibold text-primary">{Math.round(r.B55 * 100)}% cobertura</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs bg-muted/30 p-2.5 rounded-lg border">
                {SERV_LABELS.map((l, i) => (
                  <label key={l} className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" className="rounded" checked={servicios[i]} onChange={() => setServicios((s) => s.map((v, j) => (j === i ? !v : v)))} />
                    <span>{l}</span>
                  </label>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle>Ingresos Mensuales</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">Total: <b>${r.E18.toFixed(2)}</b> · Per-cápita: <b>${r.E19.toFixed(2)}</b></p>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2.5 pt-2">
            {ING_LABELS.map((l, i) => (
              <div key={l}><Label className="text-xs">{l}</Label><Input type="number" className="h-9" value={ingresos[i]} onChange={(e) => setArr(ingresos, i, Number(e.target.value), setIngresos)} /></div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle>Egresos Mensuales</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">Total: <b>${r.E29.toFixed(2)}</b> · Carga: <b>{(r.E31 * 100).toFixed(1)}%</b></p>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2.5 pt-2">
            {EGR_LABELS.map((l, i) => (
              <div key={l}><Label className="text-xs">{l}</Label><Input type="number" className="h-9" value={egresos[i]} onChange={(e) => setArr(egresos, i, Number(e.target.value), setEgresos)} /></div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Evaluación CMCI 2026 — NSE INEC (25 preguntas) y NBI (5 carencias)</CardTitle>
          <p className="text-xs text-muted-foreground">
            Pobreza por ingresos INEC: <b>{r.povertyStatus}</b> (${r.E19.toFixed(2)}/pers) ·
            NSE respondidas: <b>{r.nseAnswered ?? 0}/25</b> {r.nseStratum ? `· Estrato ${r.nseStratum} (${r.nseScore} pts)` : ""} ·
            NBI: <b>{r.nbiCount ?? 0} carencias</b>
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs bg-muted/30 p-3 rounded-lg border">
            {(["vivienda", "hacinamiento", "servicios", "educacion", "dependencia"] as const).map((k) => (
              <label key={k} className="flex items-center gap-1.5 cursor-pointer capitalize">
                <input
                  type="checkbox"
                  className="rounded"
                  checked={nbi[k]}
                  onChange={() => setNbi((prev) => ({ ...prev, [k]: !prev[k] }))}
                />
                <span>NBI {k}</span>
              </label>
            ))}
          </div>
          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {NSE_DIMENSIONS.map((dim) => {
              const qs = NSE_QUESTIONS.filter((q) => q.dim === dim.name);
              return (
                <div key={dim.name} className="border rounded-lg p-3 space-y-2">
                  <div className="text-xs font-semibold text-primary">{dim.name} (máx. {dim.max_score} pts)</div>
                  <div className="grid gap-2 md:grid-cols-2">
                    {qs.map((q) => (
                      <div key={q.id} className="space-y-1">
                        <Label className="text-[11px]">{q.id} · {q.question}</Label>
                        <Select
                          value={nseAnswers[q.id] || ""}
                          onValueChange={(val) => setNseAnswers((prev) => ({ ...prev, [q.id]: val }))}
                        >
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                          <SelectContent>
                            {q.options.map((o) => (
                              <SelectItem key={o.text} value={o.text} className="text-xs">{o.text}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle>Puntaje Socioeconómico Consolidado</CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              {r.suggestedPriority ? `Prioridad sugerida: ${r.suggestedPriority}` : "Complete las 25 preguntas NSE para clasificación consolidada CMCI 2026"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-2xl font-black text-primary">{r.total.toFixed(1)} pts</span>
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-primary/15 text-primary border border-primary/30">
              {r.clasificacion}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            {SOCIO_WEIGHTS.map((w) => (
              <div key={w.key} className="border rounded-lg p-2.5 bg-muted/20">
                <div className="text-muted-foreground font-medium">{w.dim}</div>
                <div className="text-sm font-bold mt-1">Score {r.sub[w.key]} <span className="text-xs font-normal text-muted-foreground">(×{w.w})</span></div>
              </div>
            ))}
          </div>
          <Button className="mt-4 w-full sm:w-auto" onClick={handleSave}>Guardar ficha socioeconómica</Button>
        </CardContent>
      </Card>
    </div>
  );
}
