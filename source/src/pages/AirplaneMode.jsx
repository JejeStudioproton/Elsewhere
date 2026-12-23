import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Plane, WifiOff, Gamepad2 } from "lucide-react";

export default function AirplaneMode() {
  const [active, setActive] = useState(false);

  return (
    <div className="mx-auto max-w-3xl pb-8">
      <Link to="/home" className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Volver a Elsewhere
      </Link>

      <section className="overflow-hidden rounded-[28px] border border-border bg-[#F7F4EE] text-[#202522]">
        <div className="relative overflow-hidden bg-[#183B35] px-5 pb-7 pt-6 text-white sm:px-8 sm:pt-8">
          <div className="absolute -right-10 -top-14 h-48 w-48 rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
              <Plane className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-white/65">ELSEWHERE · TRAVEL MODE</p>
              <h1 className="mt-1 font-display text-3xl">Modo avión</h1>
            </div>
          </div>
          <p className="relative mt-4 max-w-lg text-sm leading-6 text-white/75">
            Un espacio de entretenimiento para el trayecto. Aquí añadiremos los juegos que me pases.
          </p>
          <div className="relative mt-6 flex items-center justify-between gap-4 rounded-2xl border border-white/15 bg-white/10 p-4">
            <div className="flex items-center gap-3">
              <WifiOff className="h-5 w-5 text-[#D8C7A6]" />
              <div>
                <p className="font-medium">Modo avión de Elsewhere</p>
                <p className="text-xs text-white/65">{active ? "Pantalla de entretenimiento abierta" : "Desliza para entrar"}</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={active}
              aria-label="Activar modo de entretenimiento de Elsewhere"
              onClick={() => setActive((value) => !value)}
              className={`relative h-8 w-[58px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C7A6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#183B35] ${active ? "bg-[#D8C7A6]" : "bg-white/25"}`}
            >
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${active ? "translate-x-[29px]" : "translate-x-1"}`} />
            </button>
          </div>
          <p className="relative mt-3 text-[11px] leading-5 text-white/55">
            Este interruptor solo abre esta sección; no modifica los ajustes de conexión del dispositivo.
          </p>
        </div>

        <div className="p-4 sm:p-7">
          {!active ? (
            <div className="rounded-2xl border border-dashed border-[#183B35]/20 px-5 py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#183B35]/8 text-[#183B35]">
                <Gamepad2 className="h-7 w-7" />
              </div>
              <h2 className="mt-4 font-display text-xl">Tu pausa de viaje</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#202522]/65">
                Activa el interruptor. La sección está preparada para incorporar tus juegos cuando me los envíes.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#183B35]/20 px-5 py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#183B35]/8 text-[#183B35]">
                <Gamepad2 className="h-7 w-7" />
              </div>
              <h2 className="mt-4 font-display text-xl">Juegos de viaje</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#202522]/65">
                Todavía no hay juegos añadidos. Cuando me los pases, los integraremos aquí.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
