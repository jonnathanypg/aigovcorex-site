import { VulnerabilityWizard } from "@/components/cmci/vulnerability-wizard";
import { CmciFichaSearchDialog } from "@/components/cmci/ficha-search-dialog";

export default function NuevaFichaVulnerabilidadPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Ficha de Vulnerabilidad — Nueva valoración</h1>
          <p className="text-sm text-muted-foreground">Wizard D1-D8 · Guardar crea un registro nuevo (sin bug macro) · Borrador auto “En proceso”.</p>
        </div>
        <CmciFichaSearchDialog defaultType="vulnerabilidad" triggerLabel="Buscar / Imprimir Ficha" />
      </div>
      <VulnerabilityWizard />
    </div>
  );
}
