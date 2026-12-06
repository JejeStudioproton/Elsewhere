import { Link } from "react-router-dom";
import { useState } from "react";
import { ArrowLeft, Shield, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function PrivacySettings() {
  const { toast } = useToast();
  const [confirm, setConfirm] = useState(false);
  const clearHistory = () => {
    try {
      localStorage.removeItem("elsewhere_recently_viewed");
      setConfirm(false);
      toast({ title: "Historial local borrado", description: "Se ha eliminado el historial de lugares vistos en este navegador. Tus viajes y guardados siguen intactos." });
    } catch {
      toast({ title: "No se pudo borrar el historial", description: "El navegador no permite modificar el almacenamiento local.", variant: "destructive" });
    }
  };
  return <main className="mx-auto max-w-2xl space-y-6 pb-8 pt-2">
    <Link to="/profile" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Volver a Perfil</Link>
    <header><div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary/50"><Shield className="h-6 w-6" /></div><h1 className="font-display text-3xl font-medium">Privacidad</h1><p className="mt-2 text-sm text-muted-foreground">Consulta qué controla esta pantalla y administra el historial local.</p></header>
    <section className="space-y-4 rounded-3xl border border-border bg-card p-5 sm:p-6"><div><h2 className="font-medium">Datos de tu cuenta</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Los permisos del servidor y de la base de datos determinan quién puede acceder a tus datos. Esta pantalla no cambia la visibilidad de viajes, publicaciones o perfil.</p></div><div className="rounded-2xl bg-secondary/25 p-4"><h2 className="text-sm font-medium">Historial local de lugares vistos</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Es una lista breve guardada en este navegador para mostrar lugares recientes en Inicio. Borrarla no elimina viajes, colecciones ni lugares guardados.</p></div>{!confirm ? <button onClick={() => setConfirm(true)} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm hover:border-destructive/40 hover:text-destructive"><Trash2 className="h-4 w-4" />Borrar historial local</button> : <div className="space-y-3 rounded-2xl border border-destructive/30 p-4"><p className="text-sm">¿Borrar solo el historial local de este navegador?</p><div className="flex gap-2"><button onClick={clearHistory} className="rounded-full bg-destructive px-4 py-2 text-sm text-destructive-foreground">Sí, borrar</button><button onClick={() => setConfirm(false)} className="rounded-full border border-border px-4 py-2 text-sm">Cancelar</button></div></div>}</section>
  </main>;
}
