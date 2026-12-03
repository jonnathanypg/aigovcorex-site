import { Loader2 } from 'lucide-react';

export default function LicenseAdminLoading() {
  return (
    <div className="flex items-center justify-center min-h-[50vh] w-full">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <span className="text-xs font-medium tracking-wide">Cargando sección...</span>
      </div>
    </div>
  );
}
