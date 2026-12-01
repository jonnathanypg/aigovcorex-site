"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal, FileEdit, Trash2, UserPlus, Loader2, Users, TrendingUp, FileDown, Eye, Printer, LogOut, UserCheck } from "lucide-react";
import { Progress } from "../ui/progress";
import { completeness } from "@/lib/cmci/engine";
import Link from "next/link";
import { Input } from "../ui/input";
import { useRole } from "@/hooks/use-role";
import { CreateEditChildDialog } from "./create-edit-child-dialog";
import { RepresentativesEditDialog } from "./representatives-edit-dialog";
import { GrowthChartDialog } from "./growth-chart-dialog";
import { childrenService } from "@/services/children.service";
import { reportsService } from "@/services/reports.service";
import { useAgentRefresh } from "@/hooks/use-agent-refresh";
import type { Child } from "@/types";
import type { ChildRecordFormValues } from "./child-record-form";
import { useToast } from "@/hooks/use-toast";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

const statusVariantMap: { [key: string]: "default" | "outline" | "secondary" | "destructive" } = {
    activo: "default",
    inactivo: "outline",
    egresado: "secondary",
    lista_espera: "outline",
    eliminado: "destructive",
};

const statusLabelMap: { [key: string]: string } = {
    activo: "Activo",
    inactivo: "Inactivo",
    egresado: "Egresado",
    lista_espera: "Lista de Espera",
    eliminado: "Eliminado",
};

function formatDisplayDate(val?: string | null): string {
    if (!val) return "—";
    const m = String(val).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return String(val);
}

interface RegisterClientProps {
    readOnly?: boolean;
    tenantId?: number;
}

export function RegisterClient({ readOnly = false, tenantId }: RegisterClientProps) {
    const { role, center, canDelete } = useRole();
    const { toast } = useToast();
    const [records, setRecords] = useState<Child[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filter, setFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState("activo");
    // F3 CMCI: tabs Activos|Egresados|Todos + filtro incompletos + Ver read-only
    const [tab, setTab] = useState<"activos" | "egresados" | "todos">("activos");
    const [onlyIncomplete, setOnlyIncomplete] = useState(false);
    const [viewChild, setViewChild] = useState<Child | null>(null);

    // Filtro de Educadora asignada: visible solo para coordinadores, supervisores, admin de licencia y roles generales (no educadoras)
    const isEducatorRole = ['educator', 'educadora'].includes(String(role || '').toLowerCase());
    const [educatorFilter, setEducatorFilter] = useState<string>("all");
    const [educatorsList, setEducatorsList] = useState<Array<{ id: number; full_name: string; tenant_name?: string | null }>>([]);

    /** Completitud §10.4 heurística cliente (TODO F1-backend: profile_completeness real con IDII/tomas vigentes). */
    const getCompleteness = (r: Child) => completeness({
        vuln: !!(r.cedula && r.enrollment_date),
        socio: !!(r.assigned_group && r.enrollment_date),
        idii: r.status === "activo" && !!r.assigned_group,
        medica: !!(r.cedula && r.age_months > 0),
        postulacion: !!r.enrollment_date,
    });

    const getEducatorName = useCallback((r: Child): string | null => {
        const directName = r.assigned_educator_name || r.educator_name;
        if (directName && directName.trim()) {
            return directName.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
        }
        if (r.assigned_educator_id != null) {
            const match = educatorsList.find((e) => Number(e.id) === Number(r.assigned_educator_id));
            if (match?.full_name) {
                return match.full_name.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
            }
        }
        return null;
    }, [educatorsList]);

    useEffect(() => {
        setStatusFilter(tab === "activos" ? "activo" : tab === "egresados" ? "egresado" : "all");
    }, [tab]);

    // Cargar educadoras del centro o licencia para el selector de filtro (solo roles generales/supervisión/coordinación)
    useEffect(() => {
        if (isEducatorRole) return;
        const loadEducators = async () => {
            try {
                const res = await childrenService.getEducators(tenantId);
                if (res?.educators) {
                    setEducatorsList(res.educators.map((e: any) => ({
                        id: e.id,
                        full_name: (e.full_name || `${e.first_name || ''} ${e.last_name || ''}`)
                            .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
                            .trim(),
                        tenant_name: e.tenant_name || null,
                    })));
                }
            } catch (err) {
                console.error("Error loading educators for filter:", err);
            }
        };
        loadEducators();
    }, [tenantId, isEducatorRole]);

    // Edit Dialog State
    const [editingChild, setEditingChild] = useState<Child | null>(null);
    const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

    // Reps Dialog State
    const [repsChild, setRepsChild] = useState<Child | null>(null);
    const [isRepsDialogOpen, setIsRepsDialogOpen] = useState(false);

    // Growth Chart Dialog State
    const [growthChild, setGrowthChild] = useState<Child | null>(null);
    const [isGrowthDialogOpen, setIsGrowthDialogOpen] = useState(false);

    const loadChildren = useCallback(async () => {
        try {
            setIsLoading(true);
            const data = await childrenService.getAll({
                status: statusFilter,
                tenantId,
                educatorId: educatorFilter
            });
            setRecords(data);
        } catch (error) {
            console.error("Error loading children:", error);
            toast({ title: "Error", description: "No se pudieron cargar los registros", variant: "destructive" });
        } finally {
            setIsLoading(false);
        }
    }, [statusFilter, tenantId, educatorFilter, toast]);

    useEffect(() => {
        loadChildren();
    }, [loadChildren]);
    useAgentRefresh(loadChildren);

    const [recordToDelete, setRecordToDelete] = useState<number | null>(null);

    const handleSaveRecord = async (data: ChildRecordFormValues) => {
        try {
            if (editingChild) {
                await childrenService.update(editingChild.id, data);
                toast({ title: "Actualizado", description: "Registro actualizado correctamente" });
            } else {
                await childrenService.create(data);
                toast({ title: "Creado", description: "Registro creado correctamente" });
            }
            loadChildren();
            setIsEditDialogOpen(false);
            setEditingChild(null);
        } catch (error: any) {
            console.error(error);
            const backendMsg = error.response?.data?.error;
            toast({ title: "Error", description: backendMsg || "No se pudo guardar el registro", variant: "destructive" });
        }
    };

    const confirmDelete = async () => {
        if (!recordToDelete) return;
        try {
            await childrenService.delete(recordToDelete);
            toast({ title: "Eliminado", description: "Niño/a eliminado correctamente" });
            // Optimistic update
            setRecords(prev => prev.filter(r => r.id !== recordToDelete));
        } catch (error: any) {
            console.error("Error deleting child:", error);
            toast({
                title: "Error",
                description: error.response?.data?.error || "No se pudo eliminar el registro",
                variant: "destructive"
            });
        } finally {
            setRecordToDelete(null);
        }
    };

    const openEdit = (child: Child) => {
        setEditingChild(child);
        setIsEditDialogOpen(true);
    };

    const openCreate = () => {
        setEditingChild(null);
        setIsEditDialogOpen(true);
    };

    const openReps = (child: Child) => {
        setRepsChild(child);
        setIsRepsDialogOpen(true);
    };

    const openGrowthChart = (child: Child) => {
        setGrowthChild(child);
        setIsGrowthDialogOpen(true);
    };

    const handleExportMatrix = async () => {
        try {
            toast({ title: "Generando...", description: "Estamos preparando la matriz de datos de los niños" });
            const response = await reportsService.generate({
                report_type: 'ninos_matriz',
                start_date: new Date().toISOString().split('T')[0], // Not used for matrix but required
                end_date: new Date().toISOString().split('T')[0],
                export_format: 'excel'
            }, tenantId);

            if (response.report.id) {
                const blob = await reportsService.download(response.report.id);
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `Matriz_Ninos_${new Date().toISOString().split('T')[0]}.xlsx`;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
                toast({ title: "Éxito", description: "Matriz exportada correctamente" });
            }
        } catch (error: any) {
            console.error("Error exporting matrix:", error);
            toast({ 
                title: "Error", 
                description: error.response?.data?.error || "No se pudo generar la matriz", 
                variant: "destructive" 
            });
        }
    };

    const filteredRecords = records
        .filter((record) => {
            const searchLower = filter.toLowerCase();
            const matchesSearch = (
                record.full_name.toLowerCase().includes(searchLower) ||
                (record.cedula && record.cedula.includes(searchLower))
            );
            if (!matchesSearch) return false;
            if (educatorFilter && educatorFilter !== "all") {
                if (educatorFilter === "unassigned") {
                    if (record.assigned_educator_id != null) return false;
                } else {
                    if (Number(record.assigned_educator_id) !== Number(educatorFilter)) return false;
                }
            }
            if (onlyIncomplete) return !getCompleteness(record).complete;
            return true;
        })
        .sort((a, b) => {
            const nameA = `${a.last_name || ''} ${a.first_name || ''}`.trim().toLowerCase();
            const nameB = `${b.last_name || ''} ${b.first_name || ''}`.trim().toLowerCase();
            return nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
        });

    if (isLoading) {
        return (
            <Card>
                <CardContent className="pt-6 flex justify-center py-10">
                    <Loader2 className="h-8 w-8 animate-spin" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card>
            <CardContent className="pt-6">
                {/* F3 Tabs Activos|Egresados|Todos */}
                <div className="flex gap-2 mb-4">
                    {(["activos", "egresados", "todos"] as const).map((t) => (
                        <Button key={t} variant={tab === t ? "default" : "outline"} size="sm" onClick={() => setTab(t)}>
                            {t === "activos" ? "Activos" : t === "egresados" ? "Egresados" : "Todos"}
                        </Button>
                    ))}
                    <Button variant={onlyIncomplete ? "destructive" : "ghost"} size="sm" onClick={() => setOnlyIncomplete((v) => !v)} className="ml-auto">
                        {onlyIncomplete ? "Mostrando incompletos ✕" : "Filtrar incompletos"}
                    </Button>
                </div>
                <div className="flex flex-col md:flex-row items-center justify-between mb-4 gap-4">
                    <div className="flex flex-col sm:flex-row gap-2 w-full md:max-w-3xl">
                        <Input
                            placeholder="Buscar por nombre o cédula..."
                            value={filter}
                            onChange={(e) => setFilter(e.target.value)}
                            className="bg-background/50 flex-1 min-w-[180px]"
                        />
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger className="w-full sm:w-[140px] bg-background/50">
                                <SelectValue placeholder="Estado" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Todos los estados</SelectItem>
                                <SelectItem value="activo">Activos</SelectItem>
                                <SelectItem value="inactivo">Inactivos</SelectItem>
                                <SelectItem value="egresado">Egresados</SelectItem>
                                <SelectItem value="lista_espera">Lista de Espera</SelectItem>
                            </SelectContent>
                        </Select>

                        {/* Filtro por Educadora: visible solo para coordinadores, supervisores, admin de licencia y roles generales */}
                        {!isEducatorRole && (
                            <Select value={educatorFilter} onValueChange={setEducatorFilter}>
                                <SelectTrigger className="w-full sm:w-[240px] bg-background/50">
                                    <SelectValue placeholder="Filtrar por Educadora" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Todas las educadoras</SelectItem>
                                    <SelectItem value="unassigned">Sin educadora asignada</SelectItem>
                                    {educatorsList.map((edu) => (
                                        <SelectItem key={edu.id} value={String(edu.id)}>
                                            {edu.full_name}{!tenantId && edu.tenant_name ? ` (${edu.tenant_name})` : ""}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={handleExportMatrix} className="border-primary/20 hover:bg-primary/5 text-primary">
                            <FileDown className="mr-2 h-4 w-4" /> Exportar Matriz
                        </Button>
                        {!readOnly && (
                            <Button onClick={openCreate} className="w-full md:w-auto">
                                <UserPlus className="mr-2 h-4 w-4" /> Nuevo Registro
                            </Button>
                        )}
                    </div>
                </div>

                <div className="border rounded-md overflow-hidden bg-card/50 border-border/20 backdrop-blur-lg">
                    <Table>
                        <TableHeader>
                            <TableRow className="hidden md:table-row hover:bg-transparent">
                                <TableHead>Cédula Identidad</TableHead>
                                <TableHead>Nombre Completo</TableHead>
                                <TableHead>Educadora Asignada</TableHead>
                                <TableHead>Edad</TableHead>
                                <TableHead>Ingreso</TableHead>
                                <TableHead>Completitud</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredRecords.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="text-center py-4">No se encontraron registros</TableCell>
                                </TableRow>
                            ) : filteredRecords.map((record) => {
                                const comp = getCompleteness(record);
                                const eduName = getEducatorName(record);
                                const compCell = (
                                    <div className="flex items-center gap-2 min-w-[120px]">
                                        <Progress value={comp.pct} className={comp.complete ? "[&>div]:bg-green-600" : "[&>div]:bg-red-500"} />
                                        <span className={comp.complete ? "text-green-600 text-xs font-bold" : "text-red-600 text-xs font-bold"}>{comp.pct}%</span>
                                    </div>
                                );
                                return (
                                <React.Fragment key={record.id}>
                                    <TableRow className="md:hidden flex flex-col p-4 space-y-2 border-b border-border/10">
                                        <TableCell>
                                            <div className="font-medium text-base">{record.full_name}</div>
                                            <div className="text-sm text-muted-foreground">{record.cedula || 'S/C'}</div>
                                        </TableCell>
                                        <TableCell>
                                            <span className="font-semibold md:hidden mr-2">Educadora:</span>
                                            {eduName ? (
                                                <Badge variant="outline" className="text-xs bg-primary/5 text-primary border-primary/20">
                                                    {eduName}
                                                </Badge>
                                            ) : (
                                                <Badge variant="secondary" className="text-xs text-amber-600 dark:text-amber-400">
                                                    Sin educadora
                                                </Badge>
                                            )}
                                        </TableCell>
                                        <TableCell><span className="font-semibold md:hidden mr-2">Edad:</span>{record.age_display}</TableCell>
                                        <TableCell><span className="font-semibold md:hidden mr-2">Ingreso al servicio:</span>{formatDisplayDate(record.enrollment_date)}</TableCell>
                                        <TableCell><span className="font-semibold md:hidden mr-2">Completitud:</span>{compCell}</TableCell>
                                        <TableCell>
                                            <Badge variant={statusVariantMap[record.status] || 'default'}>
                                                {statusLabelMap[record.status] || record.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-left md:text-right">
                                            <div className="flex gap-2 mt-2">
                                                <Button variant="outline" size="sm" onClick={() => setViewChild(record)}>
                                                    <Eye className="mr-1 h-3 w-3" /> Ver
                                                </Button>
                                                {!readOnly && (
                                                    <Button variant="outline" size="sm" onClick={() => openEdit(record)}>
                                                        Editar
                                                    </Button>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                    <TableRow className="hidden md:table-row hover:bg-white/5">
                                        <TableCell className="font-medium">{record.cedula || 'S/C'}</TableCell>
                                        <TableCell>{record.full_name}</TableCell>
                                        <TableCell>
                                            {eduName ? (
                                                <Badge variant="outline" className="text-xs bg-primary/5 text-primary border-primary/20">
                                                    {eduName}
                                                </Badge>
                                            ) : (
                                                <Badge variant="secondary" className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20">
                                                    Sin asignar
                                                </Badge>
                                            )}
                                        </TableCell>
                                        <TableCell>{record.age_display}</TableCell>
                                        <TableCell className="whitespace-nowrap font-mono text-xs">{formatDisplayDate(record.enrollment_date)}</TableCell>
                                        <TableCell>{compCell}</TableCell>
                                        <TableCell>
                                            <Badge variant={statusVariantMap[record.status] || 'default'}>
                                                {statusLabelMap[record.status] || record.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {!readOnly && (
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-white/10">
                                                            <span className="sr-only">Abrir menú</span>
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="bg-background/80 backdrop-blur-lg border-border/30">
                                                        <DropdownMenuLabel>Acciones</DropdownMenuLabel>
                                                        <DropdownMenuItem onClick={() => setViewChild(record)}>
                                                            <Eye className="mr-2 h-4 w-4" /> Ver ficha (solo lectura)
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => openEdit(record)}>
                                                            <FileEdit className="mr-2 h-4 w-4" /> Editar Información
                                                        </DropdownMenuItem>
                                                        {record.status === 'activo' ? (
                                                            <DropdownMenuItem
                                                                onClick={async () => {
                                                                    try {
                                                                        await childrenService.update(record.id, { status: 'egresado' });
                                                                        toast({ title: "Estado Actualizado", description: `${record.full_name} marcado como Egresado.` });
                                                                        loadChildren();
                                                                    } catch (err: any) {
                                                                        toast({ title: "Error", description: err.response?.data?.error || "No se pudo cambiar el estado", variant: "destructive" });
                                                                    }
                                                                }}
                                                                className="text-amber-500 font-medium"
                                                            >
                                                                <LogOut className="mr-2 h-4 w-4" /> Marcar como Egresado
                                                            </DropdownMenuItem>
                                                        ) : (
                                                            <DropdownMenuItem
                                                                onClick={async () => {
                                                                    try {
                                                                        await childrenService.update(record.id, { status: 'activo' });
                                                                        toast({ title: "Estado Actualizado", description: `${record.full_name} reactivado como Activo.` });
                                                                        loadChildren();
                                                                    } catch (err: any) {
                                                                        toast({ title: "Error", description: err.response?.data?.error || "No se pudo cambiar el estado", variant: "destructive" });
                                                                    }
                                                                }}
                                                                className="text-emerald-500 font-medium"
                                                            >
                                                                <UserCheck className="mr-2 h-4 w-4" /> Reactivar a Activo
                                                            </DropdownMenuItem>
                                                        )}
                                                        <DropdownMenuItem onClick={() => openReps(record)}>
                                                            <Users className="mr-2 h-4 w-4" /> Representantes
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => openGrowthChart(record)}>
                                                            <TrendingUp className="mr-2 h-4 w-4" /> Curvas de Crecimiento
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        {canDelete && (
                                                            <DropdownMenuItem className="text-destructive" onClick={() => setRecordToDelete(record.id)}>
                                                                <Trash2 className="mr-2 h-4 w-4" />
                                                                Eliminar Registro
                                                            </DropdownMenuItem>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                </React.Fragment>
                                );
                            })}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>

            {/* F3 Ver read-only separado de Editar */}
            <Dialog open={!!viewChild} onOpenChange={(o) => !o && setViewChild(null)}>
                <DialogContent className="sm:max-w-[520px]">
                    <DialogHeader>
                        <DialogTitle>Ficha — {viewChild?.full_name}</DialogTitle>
                        <DialogDescription>Solo lectura. Para modificar use Editar.</DialogDescription>
                    </DialogHeader>
                    {viewChild && (
                        <div className="grid grid-cols-2 gap-3 text-sm">
                            <div><span className="text-muted-foreground block text-xs uppercase">Cédula</span>{viewChild.cedula || "S/C"}</div>
                            <div><span className="text-muted-foreground block text-xs uppercase">Edad</span>{viewChild.age_display}</div>
                            <div><span className="text-muted-foreground block text-xs uppercase">Estado</span>{statusLabelMap[viewChild.status] || viewChild.status}</div>
                            <div><span className="text-muted-foreground block text-xs uppercase">Educadora Asignada</span>{getEducatorName(viewChild) ? getEducatorName(viewChild) : "Sin asignar"}</div>
                            <div><span className="text-muted-foreground block text-xs uppercase">Grupo</span>{viewChild.assigned_group || "—"}</div>
                            <div><span className="text-muted-foreground block text-xs uppercase">Fecha de Ingreso al Servicio</span>{formatDisplayDate(viewChild.enrollment_date)}</div>
                            <div className="col-span-2"><span className="text-muted-foreground block text-xs uppercase">Completitud</span>{getCompleteness(viewChild).pct}% {getCompleteness(viewChild).complete ? "(completo)" : "(incompleto: salud + IDII + tomas vigentes)"}</div>
                            <div className="col-span-2 flex gap-2 pt-2">
                                <Link href={`/registro/${viewChild.id}/print`}>
                                    <Button variant="outline" size="sm" onClick={() => setViewChild(null)}>
                                        <Printer className="mr-1 h-3 w-3" /> Imprimir ficha
                                    </Button>
                                </Link>
                                {!readOnly && <Button size="sm" onClick={() => { openEdit(viewChild); setViewChild(null); }}>Editar</Button>}
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            <CreateEditChildDialog
                open={isEditDialogOpen}
                onOpenChange={setIsEditDialogOpen}
                onSave={handleSaveRecord}
                recordToEdit={editingChild}
            />

            {repsChild && (
                <RepresentativesEditDialog
                    open={isRepsDialogOpen}
                    onOpenChange={setIsRepsDialogOpen}
                    child={repsChild}
                />
            )}

            <GrowthChartDialog
                open={isGrowthDialogOpen}
                onOpenChange={setIsGrowthDialogOpen}
                child={growthChild}
            />

            <AlertDialog open={!!recordToDelete} onOpenChange={(open) => !open && setRecordToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Está seguro de eliminar este niño/a?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción eliminará permanentemente el registro del niño/a, incluyendo su historial de asistencia, salud, nutrición e hitos. Esta acción no se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                            Eliminar
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
