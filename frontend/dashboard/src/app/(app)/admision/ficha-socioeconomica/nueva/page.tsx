"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SocioeconomicForm } from "@/components/cmci/socioeconomic-form";
import { CmciFichaSearchDialog } from "@/components/cmci/ficha-search-dialog";

function NuevaFichaSocioeconomicaInner() {
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit") || undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">
            {editId ? `Ficha Socioeconómica — Editar registro #${editId}` : "Ficha Socioeconómica — Nuevo registro"}
          </h1>
          <p className="text-sm text-muted-foreground">
            B64/B65/B68 literales §10.1 · E62 SUMPRODUCT · Guardar actualiza el registro vigente del niño/a sin duplicar.
          </p>
        </div>
        <CmciFichaSearchDialog defaultType="socioeconomica" triggerLabel="Buscar / Imprimir Ficha" />
      </div>
      <SocioeconomicForm recordId={editId} />
    </div>
  );
}

export default function NuevaFichaSocioeconomicaPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <NuevaFichaSocioeconomicaInner />
    </Suspense>
  );
}
