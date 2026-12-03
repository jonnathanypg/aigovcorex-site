"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Search, Printer, ExternalLink, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import api from "@/services/api";

interface FichaItem {
  id: number;
  type: "vulnerabilidad" | "socioeconomica";
  code: string;
  child_name: string;
  center: string;
  assessed_at: string;
  score: string;
  classification: string;
}

interface CmciFichaSearchDialogProps {
  defaultType?: "all" | "vulnerabilidad" | "socioeconomica";
  triggerLabel?: string;
}

export function CmciFichaSearchDialog({
  defaultType = "all",
  triggerLabel = "Buscar / Imprimir Ficha",
}: CmciFichaSearchDialogProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "vulnerabilidad" | "socioeconomica">(defaultType);
  const [items, setItems] = useState<FichaItem[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchFichas = useCallback(async (q: string, filter: "all" | "vulnerabilidad" | "socioeconomica") => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { per_page: 25 };
      if (q.trim()) params.q = q.trim();

      const results: FichaItem[] = [];

      const requests: Promise<void>[] = [];
      if (filter === "all" || filter === "vulnerabilidad") {
        requests.push(
          api.get("/api/cmci/vulnerability", { params }).then((res) => {
            const rows = res.data?.data || [];
            for (const r of rows) {
              results.push({
                id: r.id,
                type: "vulnerabilidad",
                code: r.code || `FV-${r.id}`,
                child_name: r.child_name || "Sin nombre",
                center: r.center || "—",
                assessed_at: (r.assessed_at || "").slice(0, 10),
                score: r.result?.total != null ? `${Number(r.result.total).toFixed(1)} pts` : "—",
                classification: r.result?.priority || r.result?.level || "—",
              });
            }
          }).catch(() => {})
        );
      }

      if (filter === "all" || filter === "socioeconomica") {
        requests.push(
          api.get("/api/cmci/socioeconomic", { params }).then((res) => {
            const rows = res.data?.data || [];
            for (const r of rows) {
              results.push({
                id: r.id,
                type: "socioeconomica",
                code: r.code || `FS-${r.id}`,
                child_name: r.child_name || "Sin nombre",
                center: r.center || "—",
                assessed_at: (r.assessed_at || "").slice(0, 10),
                score: r.result?.total != null ? `${Number(r.result.total).toFixed(1)} pts` : "—",
                classification: r.result?.classification || "—",
              });
            }
          }).catch(() => {})
        );
      }

      await Promise.all(requests);
      results.sort((a, b) => (b.assessed_at || "").localeCompare(a.assessed_at || "") || b.id - a.id);
      setItems(results);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      fetchFichas(query, typeFilter);
    }, 250);
    return () => clearTimeout(t);
  }, [open, query, typeFilter, fetchFichas]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Search className="h-4 w-4" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Buscar e Imprimir Fichas CMCI Guardadas
          </DialogTitle>
          <DialogDescription>
            Busca por código de ficha (FICHA-...), nombre del niño/a o cédula y abre o imprime directamente.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col sm:flex-row gap-2 py-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por código, nombre, apellido o cédula..."
              className="pl-9"
            />
          </div>
          <div className="flex gap-1">
            <Button
              type="button"
              size="sm"
              variant={typeFilter === "all" ? "default" : "outline"}
              onClick={() => setTypeFilter("all")}
            >
              Todas
            </Button>
            <Button
              type="button"
              size="sm"
              variant={typeFilter === "vulnerabilidad" ? "default" : "outline"}
              onClick={() => setTypeFilter("vulnerabilidad")}
            >
              Vulnerabilidad
            </Button>
            <Button
              type="button"
              size="sm"
              variant={typeFilter === "socioeconomica" ? "default" : "outline"}
              onClick={() => setTypeFilter("socioeconomica")}
            >
              Socioeconómica
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto border rounded-md">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Buscando fichas guardadas...
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-12 text-sm text-muted-foreground">
              No se encontraron fichas guardadas con ese criterio.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/50 sticky top-0">
                <tr className="text-left border-b">
                  <th className="p-2.5 font-medium">Código</th>
                  <th className="p-2.5 font-medium">Niño / Niña</th>
                  <th className="p-2.5 font-medium">Tipo</th>
                  <th className="p-2.5 font-medium">Fecha</th>
                  <th className="p-2.5 font-medium">Resultado</th>
                  <th className="p-2.5 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((item) => {
                  const basePath =
                    item.type === "vulnerabilidad"
                      ? `/admision/ficha-vulnerabilidad/${item.id}`
                      : `/admision/ficha-socioeconomica/${item.id}`;
                  return (
                    <tr key={`${item.type}-${item.id}`} className="hover:bg-muted/30">
                      <td className="p-2.5 font-mono text-xs">{item.code}</td>
                      <td className="p-2.5">
                        <div className="font-medium">{item.child_name}</div>
                        <div className="text-xs text-muted-foreground">{item.center}</div>
                      </td>
                      <td className="p-2.5">
                        <Badge variant={item.type === "vulnerabilidad" ? "secondary" : "outline"}>
                          {item.type === "vulnerabilidad" ? "Vulnerabilidad" : "Socioeconómica"}
                        </Badge>
                      </td>
                      <td className="p-2.5 text-xs">{item.assessed_at || "—"}</td>
                      <td className="p-2.5 text-xs">
                        <div>{item.score}</div>
                        <div className="text-muted-foreground">{item.classification}</div>
                      </td>
                      <td className="p-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button asChild size="sm" variant="ghost" className="h-7 px-2 gap-1">
                            <Link href={basePath} onClick={() => setOpen(false)}>
                              <ExternalLink className="h-3.5 w-3.5" />
                              Ver
                            </Link>
                          </Button>
                          <Button asChild size="sm" variant="outline" className="h-7 px-2 gap-1">
                            <Link href={`${basePath}/print`} onClick={() => setOpen(false)}>
                              <Printer className="h-3.5 w-3.5" />
                              Imprimir
                            </Link>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
