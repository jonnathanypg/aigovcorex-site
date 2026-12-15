"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { VulnerabilityWizard } from "@/components/cmci/vulnerability-wizard";
import { CmciFichaSearchDialog } from "@/components/cmci/ficha-search-dialog";

function NuevaFichaVulnerabilidadInner() {
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit") || undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">
            {editId ? `Ficha de Vulnerabilidad — Editar valoración #${editId}` : "Ficha de Vulnerabilidad — Nueva valoración"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {editId
              ? "Wizard D1-D8 · Guardar actualiza el registro existente sin duplicar."
              : "Wizard D1-D8 · Guardar actualiza la ficha vigente del niño/a (sin duplicados)."}
          </p>
        </div>
        <CmciFichaSearchDialog defaultType="vulnerabilidad" triggerLabel="Buscar / Imprimir Ficha" />
      </div>
      <VulnerabilityWizard recordId={editId} />
    </div>
  );
}

export default function NuevaFichaVulnerabilidadPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <NuevaFichaVulnerabilidadInner />
    </Suspense>
  );
}
