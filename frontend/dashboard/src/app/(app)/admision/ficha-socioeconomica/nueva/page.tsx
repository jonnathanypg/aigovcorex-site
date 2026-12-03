import { SocioeconomicForm } from "@/components/cmci/socioeconomic-form";
import { CmciFichaSearchDialog } from "@/components/cmci/ficha-search-dialog";

export default function NuevaFichaSocioeconomicaPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Ficha Socioeconómica — Nuevo registro</h1>
          <p className="text-sm text-muted-foreground">B64/B65/B68 literales §10.1 · E62 SUMPRODUCT · E63 clasificación.</p>
        </div>
        <CmciFichaSearchDialog defaultType="socioeconomica" triggerLabel="Buscar / Imprimir Ficha" />
      </div>
      <SocioeconomicForm />
    </div>
  );
}
