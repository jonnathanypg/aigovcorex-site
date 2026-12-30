import { useState, useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2, Bot, Upload, Globe, ShieldCheck } from 'lucide-react';
import { licenseAdminService, type SponsorLogo } from '@/services/license-admin.service';
import { useAgentRefresh, dispatchAgentConfigChanged } from '@/hooks/use-agent-refresh';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface AgentConfigModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const TIMEZONES = [
    { value: 'America/Guayaquil', label: 'Ecuador (Guayaquil)' },
    { value: 'America/Bogota', label: 'Colombia (Bogotá)' },
    { value: 'America/Lima', label: 'Perú (Lima)' },
    { value: 'America/Mexico_City', label: 'México (CDMX)' },
    { value: 'America/Santiago', label: 'Chile (Santiago)' },
    { value: 'America/Argentina/Buenos_Aires', label: 'Argentina (Buenos Aires)' },
    { value: 'America/New_York', label: 'USA (New York)' },
    { value: 'Europe/Madrid', label: 'España (Madrid)' },
];

export function AgentConfigModal({ isOpen, onClose }: AgentConfigModalProps) {
    const queryClient = useQueryClient();
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Agent Config State
    const [agentName, setAgentName] = useState('');
    const [agentPersonality, setAgentPersonality] = useState('');
    const [agentVoice, setAgentVoice] = useState('es-EC-LuisNeural');
    const [agentIcon, setAgentIcon] = useState<string | null>(null);
    const [agentIconFile, setAgentIconFile] = useState<File | null>(null); // For upload
    const [agentAllowWhatsapp, setAgentAllowWhatsapp] = useState(true);
    const [agentAllowMulticenter, setAgentAllowMulticenter] = useState(true);

    const [availableVoices, setAvailableVoices] = useState<any[]>([]);

    // Global Config
    const [timezone, setTimezone] = useState('America/Guayaquil');

    // Sponsor Logos State
    const [logos, setLogos] = useState<SponsorLogo[]>([]);

    // Official Membrete Banners State
    const [headerBanner, setHeaderBanner] = useState<string | null>(null);
    const [footerBanner, setFooterBanner] = useState<string | null>(null);
    const [isUploadingBanner, setIsUploadingBanner] = useState<string | null>(null);

    // API URL Base for image display (assuming backend serves static files)
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

    const getImageUrl = (path: string | null) => {
        if (!path) return null;
        if (path.startsWith('http') || path.startsWith('blob:')) return path;
        return `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;
    };

    const loadData = useCallback(async () => {
        setIsLoading(true);
        try {
            // Load License Data (Agent Config + Membretes)
            const dashboardData = await licenseAdminService.getDashboard();
            if (dashboardData.license) {
                setAgentName(dashboardData.license.agent_name || 'KindiCore AI');
                setAgentPersonality(dashboardData.license.agent_personality || 'Eres un asistente útil y amable.');
                setAgentIcon(dashboardData.license.agent_icon_path || null);
                setAgentVoice(dashboardData.license.agent_voice || 'es-EC-LuisNeural');
                setAgentAllowWhatsapp(dashboardData.license.agent_allow_whatsapp_sending !== false);
                setAgentAllowMulticenter(dashboardData.license.agent_allow_multicenter_view !== false);
                setTimezone(dashboardData.license.timezone || 'America/Guayaquil');
                setHeaderBanner((dashboardData.license as any).header_banner_path || null);
                setFooterBanner((dashboardData.license as any).footer_banner_path || null);
            }

            // Load Sponsor Logos
            const logosData = await licenseAdminService.getSponsorLogos();
            setLogos(logosData || []);

            // Load Available Voices
            const { chatService } = await import('@/services/chat.service');
            const voicesData = await chatService.getVoices();
            setAvailableVoices(voicesData.voices || []);
        } catch (error) {
            console.error('Error loading config:', error);
            toast.error('Error al cargar la configuración');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            loadData();
        }
    }, [isOpen, loadData]);

    useAgentRefresh(loadData);

    const handleSaveAgent = async () => {
        setIsSaving(true);
        try {
            await licenseAdminService.updateCustomization({
                agent_name: agentName,
                agent_personality: agentPersonality,
                agent_icon: agentIconFile, // Send file if selected
                agent_voice: agentVoice,
                timezone: timezone,
                agent_allow_whatsapp_sending: agentAllowWhatsapp,
                agent_allow_multicenter_view: agentAllowMulticenter,
            });
            toast.success('Configuración actualizada');
            // Avisar al ChatWidget (botón flotante + sidebar) para que
            // recargue nombre/icono al instante, sin recargar la página
            dispatchAgentConfigChanged();
            queryClient.invalidateQueries({ queryKey: ['sponsorLogos'] });
            onClose();
        } catch (error) {
            console.error('Error saving config:', error);
            toast.error('Error al guardar la configuración');
        } finally {
            setIsSaving(false);
        }
    };

    const handleIconSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setAgentIconFile(file);
            // Create preview URL
            const previewUrl = URL.createObjectURL(file);
            setAgentIcon(previewUrl);
        }
    };

    const handleAddLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || !e.target.files[0]) return;

        const file = e.target.files[0];
        try {
            await licenseAdminService.addSponsorLogo(file);
            toast.success('Logo agregado');

            // Reload local state AND invalidate global query
            const logosData = await licenseAdminService.getSponsorLogos();
            setLogos(logosData || []);
            queryClient.invalidateQueries({ queryKey: ['sponsorLogos'] });

        } catch (error) {
            console.error('Error adding logo:', error);
            toast.error('Error al agregar logo');
        } finally {
            // Reset input
            e.target.value = '';
        }
    };

    const handleDeleteLogo = async (id: number) => {
        try {
            await licenseAdminService.deleteSponsorLogo(id);
            setLogos(prev => prev.filter(l => l.id !== id));
            queryClient.invalidateQueries({ queryKey: ['sponsorLogos'] });
            toast.success('Logo eliminado');
        } catch (error) {
            console.error('Error deleting logo:', error);
            toast.error('Error al eliminar logo');
        }
    };

    const handleUploadBanner = async (type: 'header_banner' | 'footer_banner', e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || !e.target.files[0]) return;
        const file = e.target.files[0];
        try {
            setIsUploadingBanner(type);
            const res = await licenseAdminService.uploadBanner(type, file);
            if (type === 'header_banner') {
                setHeaderBanner(res.file_path);
            } else {
                setFooterBanner(res.file_path);
            }
            queryClient.invalidateQueries({ queryKey: ['licenseAdminDashboard'] });
            queryClient.invalidateQueries({ queryKey: ['publicConfig'] });
            toast.success(type === 'header_banner' ? 'Cabecera de membrete actualizada' : 'Pie de membrete actualizado');
        } catch (error) {
            console.error('Error uploading banner:', error);
            toast.error('Error al subir imagen del membrete');
        } finally {
            setIsUploadingBanner(null);
            e.target.value = '';
        }
    };

    const handleRemoveBanner = async (type: 'header_banner' | 'footer_banner') => {
        try {
            setIsUploadingBanner(type);
            await licenseAdminService.updateOrganization(
                type === 'header_banner'
                    ? { header_banner_path: null as any }
                    : { footer_banner_path: null as any }
            );
            if (type === 'header_banner') {
                setHeaderBanner(null);
            } else {
                setFooterBanner(null);
            }
            queryClient.invalidateQueries({ queryKey: ['licenseAdminDashboard'] });
            queryClient.invalidateQueries({ queryKey: ['publicConfig'] });
            toast.success('Membrete removido');
        } catch (error) {
            console.error('Error removing banner:', error);
            toast.error('Error al remover membrete');
        } finally {
            setIsUploadingBanner(null);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[650px] max-h-[88vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Personalización de Licencia y Branding</DialogTitle>
                    <DialogDescription>
                        Personalice identidad del agente, zona horaria, logos de patrocinadores y membretes oficiales de impresión.
                    </DialogDescription>
                </DialogHeader>

                {isLoading ? (
                    <div className="flex justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <Tabs defaultValue="general" className="w-full">
                        <TabsList className="grid w-full grid-cols-3">
                            <TabsTrigger value="general">🌍 General</TabsTrigger>
                            <TabsTrigger value="agent">🤖 Agente IA</TabsTrigger>
                            <TabsTrigger value="sponsors">🤝 Sponsors</TabsTrigger>
                        </TabsList>

                        <TabsContent value="general" className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label>Zona Horaria del Proyecto</Label>
                                <Select value={timezone} onValueChange={setTimezone}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Seleccione zona horaria" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {TIMEZONES.map((tz) => (
                                            <SelectItem key={tz.value} value={tz.value}>
                                                {tz.label} ({tz.value})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <p className="text-xs text-muted-foreground">
                                    Define la hora para reportes, asistencia y notificaciones de todos sus centros.
                                </p>
                            </div>

                            <DialogFooter className="mt-6">
                                <Button onClick={handleSaveAgent} disabled={isSaving}>
                                    {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Guardar Configuración
                                </Button>
                            </DialogFooter>
                        </TabsContent>

                        <TabsContent value="agent" className="space-y-4 py-4">
                            <div className="flex items-center gap-4">
                                <div className="relative h-20 w-20 rounded-full border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer">
                                    {agentIcon ? (
                                        <img
                                            src={agentIcon.startsWith('blob:') ? agentIcon : getImageUrl(agentIcon) || ''}
                                            alt="Icon Preview"
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <Bot className="h-8 w-8 text-gray-400" />
                                    )}
                                    <Input
                                        type="file"
                                        accept="image/*"
                                        className="absolute inset-0 opacity-0 cursor-pointer"
                                        onChange={handleIconSelect}
                                    />
                                </div>
                                <div className="flex-1">
                                    <Label>Icono del Agente</Label>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        Haz clic en el círculo para subir una imagen (PNG, JPG, SVG).
                                        Se usará en el chat y las respuestas.
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="name">Nombre del Agente</Label>
                                <Input
                                    id="name"
                                    value={agentName}
                                    onChange={(e) => setAgentName(e.target.value)}
                                    placeholder="Ej: KindiBot"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="voice">Voz del Agente (Edge TTS Neuronal)</Label>
                                <Select value={agentVoice} onValueChange={setAgentVoice}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Seleccione una voz" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {availableVoices.map((v) => (
                                            <SelectItem key={v.ShortName} value={v.ShortName}>
                                                {v.FriendlyName} ({v.Gender})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <p className="text-xs text-muted-foreground">
                                    Esta voz se usará para responder mensajes de voz en la web, WhatsApp y Telegram.
                                </p>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="personality">Personalidad / Prompt del Sistema (Directivas Obligatorias)</Label>
                                <Textarea
                                    id="personality"
                                    value={agentPersonality}
                                    onChange={(e) => setAgentPersonality(e.target.value)}
                                    placeholder="Instrucciones base y restricciones obligatorias para el comportamiento del agente..."
                                    className="min-h-[100px]"
                                />
                                <p className="text-xs text-muted-foreground">
                                    Define el tono, estilo y reglas de máxima precedencia del agente.
                                </p>
                            </div>

                            <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3.5">
                                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                                    <ShieldCheck className="h-4 w-4 text-primary" />
                                    <span>Permisos y Bloqueos Deterministas de Seguridad</span>
                                </div>

                                <div className="flex items-center justify-between gap-4 border-t border-border/50 pt-2.5">
                                    <div className="space-y-0.5">
                                        <Label htmlFor="allow-whatsapp-switch" className="text-xs font-medium cursor-pointer">
                                            Permitir envío de mensajes WhatsApp por el Agente
                                        </Label>
                                        <p className="text-[11px] text-muted-foreground">
                                            Si se desactiva, bloquea a nivel de servidor el envío de mensajes y difusiones por WhatsApp.
                                        </p>
                                    </div>
                                    <Switch
                                        id="allow-whatsapp-switch"
                                        checked={agentAllowWhatsapp}
                                        onCheckedChange={setAgentAllowWhatsapp}
                                    />
                                </div>

                                <div className="flex items-center justify-between gap-4 border-t border-border/50 pt-2.5">
                                    <div className="space-y-0.5">
                                        <Label htmlFor="allow-multicenter-switch" className="text-xs font-medium cursor-pointer">
                                            Permitir respuestas multi-centro en Vista Global
                                        </Label>
                                        <p className="text-[11px] text-muted-foreground">
                                            Si se desactiva, prohíbe mostrar varios centros simultáneamente y exige consultar un centro específico.
                                        </p>
                                    </div>
                                    <Switch
                                        id="allow-multicenter-switch"
                                        checked={agentAllowMulticenter}
                                        onCheckedChange={setAgentAllowMulticenter}
                                    />
                                </div>
                            </div>

                            <DialogFooter>
                                <Button onClick={handleSaveAgent} disabled={isSaving}>
                                    {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Guardar Agente
                                </Button>
                            </DialogFooter>
                        </TabsContent>

                        <TabsContent value="sponsors" className="space-y-6 py-4">
                            {/* Membretes Oficiales para Impresión (Cabecera y Pie de página) */}
                            <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
                                <div>
                                    <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                                        📄 Membretes Oficiales para Fichas y Reportes
                                    </h3>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        Configure la cabecera institucional y el pie de página con marca de agua que se aplican automáticamente a la impresión en ancho total.
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {/* Casilla 1: Cabecera de Membrete */}
                                    <div className="flex flex-col gap-2 p-3 border rounded-lg bg-card/60">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs font-semibold">Cabecera de Membrete</Label>
                                            {headerBanner && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleRemoveBanner('header_banner')}
                                                    className="h-6 px-1.5 text-xs text-destructive hover:bg-destructive/10"
                                                    disabled={isUploadingBanner === 'header_banner'}
                                                >
                                                    <Trash2 className="h-3 w-3 mr-1" /> Quitar
                                                </Button>
                                            )}
                                        </div>
                                        <div className="relative border-2 border-dashed border-border/80 rounded-md p-3 flex flex-col items-center justify-center min-h-[90px] bg-background/50 hover:bg-background/80 transition-colors">
                                            {headerBanner ? (
                                                <img
                                                    src={getImageUrl(headerBanner) || ''}
                                                    alt="Cabecera Membrete"
                                                    className="max-h-16 w-auto object-contain rounded"
                                                />
                                            ) : (
                                                <div className="text-center">
                                                    <Upload className="h-5 w-5 text-muted-foreground mx-auto mb-1" />
                                                    <span className="text-[11px] text-muted-foreground block">
                                                        Subir Cabecera (PNG/JPG)
                                                    </span>
                                                </div>
                                            )}
                                            <Input
                                                type="file"
                                                accept="image/*"
                                                className="absolute inset-0 opacity-0 cursor-pointer"
                                                disabled={isUploadingBanner === 'header_banner'}
                                                onChange={(e) => handleUploadBanner('header_banner', e)}
                                            />
                                        </div>
                                        <p className="text-[10px] text-muted-foreground">
                                            Aparece arriba en toda la hoja (ej. DASE EP / GASIBA).
                                        </p>
                                    </div>

                                    {/* Casilla 2: Pie de Membrete */}
                                    <div className="flex flex-col gap-2 p-3 border rounded-lg bg-card/60">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs font-semibold">Pie de Membrete (Fondo)</Label>
                                            {footerBanner && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleRemoveBanner('footer_banner')}
                                                    className="h-6 px-1.5 text-xs text-destructive hover:bg-destructive/10"
                                                    disabled={isUploadingBanner === 'footer_banner'}
                                                >
                                                    <Trash2 className="h-3 w-3 mr-1" /> Quitar
                                                </Button>
                                            )}
                                        </div>
                                        <div className="relative border-2 border-dashed border-border/80 rounded-md p-3 flex flex-col items-center justify-center min-h-[90px] bg-background/50 hover:bg-background/80 transition-colors">
                                            {footerBanner ? (
                                                <img
                                                    src={getImageUrl(footerBanner) || ''}
                                                    alt="Pie de Membrete"
                                                    className="max-h-16 w-auto object-contain rounded"
                                                />
                                            ) : (
                                                <div className="text-center">
                                                    <Upload className="h-5 w-5 text-muted-foreground mx-auto mb-1" />
                                                    <span className="text-[11px] text-muted-foreground block">
                                                        Subir Pie de Membrete (PNG/JPG)
                                                    </span>
                                                </div>
                                            )}
                                            <Input
                                                type="file"
                                                accept="image/*"
                                                className="absolute inset-0 opacity-0 cursor-pointer"
                                                disabled={isUploadingBanner === 'footer_banner'}
                                                onChange={(e) => handleUploadBanner('footer_banner', e)}
                                            />
                                        </div>
                                        <p className="text-[10px] text-muted-foreground">
                                            Se posiciona al fondo por detrás del texto ocupando el ancho total.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Logos de Patrocinadores Adicionales */}
                            <div className="space-y-3">
                                <Label className="text-xs font-semibold">Logos de Patrocinadores y Aliados</Label>
                                <div className="border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg p-5 flex flex-col items-center justify-center gap-1.5 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors cursor-pointer relative">
                                    <Upload className="h-6 w-6 text-gray-400" />
                                    <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                                        Clic para agregar logo adicional
                                    </span>
                                    <Input
                                        type="file"
                                        accept="image/*"
                                        className="absolute inset-0 opacity-0 cursor-pointer"
                                        onChange={handleAddLogo}
                                    />
                                </div>

                                <div className="grid grid-cols-3 gap-3 mt-3">
                                    {logos.map((logo) => (
                                        <div key={logo.id} className="relative group border rounded-lg p-2 flex items-center justify-center bg-white aspect-square shadow-sm">
                                            <img
                                                src={getImageUrl(logo.logo_path) || ''}
                                                alt="Sponsor Logo"
                                                className="max-w-full max-h-full object-contain"
                                            />
                                            <button
                                                onClick={() => handleDeleteLogo(logo.id)}
                                                className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                                            >
                                                <Trash2 className="h-3 w-3" />
                                            </button>
                                        </div>
                                    ))}
                                    {logos.length === 0 && (
                                        <div className="col-span-3 text-center text-muted-foreground py-4 text-xs">
                                            No hay logos adicionales registrados.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </TabsContent>
                    </Tabs>
                )}
            </DialogContent>
        </Dialog>
    );
}
