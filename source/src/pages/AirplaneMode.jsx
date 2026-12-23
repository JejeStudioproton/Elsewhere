import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Plane, Gamepad2, RotateCcw, ArrowUp, ArrowDown, ArrowLeft as Left, ArrowRight, WifiOff, Sparkles } from "lucide-react";

const COLS = 18;
const ROWS = 22;
const START_SNAKE = [{ x: 8, y: 11 }, { x: 7, y: 11 }, { x: 6, y: 11 }];
const MODES = [
  { id: "classic", name: "Clásica", detail: "La serpiente de siempre", speed: 155, walls: true, obstacles: false },
  { id: "wrap", name: "Sin paredes", detail: "Sal por un lado y vuelve por el otro", speed: 155, walls: false, obstacles: false },
  { id: "rush", name: "A toda velocidad", detail: "Más rápida y exigente", speed: 95, walls: true, obstacles: false },
  { id: "maze", name: "Obstáculos", detail: "Esquiva los bloques del tablero", speed: 145, walls: true, obstacles: true },
];
const same = (a, b) => a.x === b.x && a.y === b.y;
const makeFood = (snake, obstacles = []) => {
  const free = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const cell = { x, y };
    if (!snake.some((part) => same(part, cell)) && !obstacles.some((part) => same(part, cell))) free.push(cell);
  }
  return free.length ? free[Math.floor(Math.random() * free.length)] : null;
};
const OBSTACLES = [
  ...Array.from({ length: 5 }, (_, i) => ({ x: 5 + i, y: 6 })),
  ...Array.from({ length: 5 }, (_, i) => ({ x: 8 + i, y: 16 })),
];

export default function AirplaneMode() {
  const [active, setActive] = useState(false);
  const [selectedMode, setSelectedMode] = useState("classic");
  const [snake, setSnake] = useState(START_SNAKE);
  const [direction, setDirection] = useState({ x: 1, y: 0 });
  const [food, setFood] = useState(() => makeFood(START_SNAKE));
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const mode = MODES.find((item) => item.id === selectedMode) || MODES[0];
  const obstacles = mode.obstacles ? OBSTACLES : [];
  const reset = useCallback((nextMode = selectedMode) => {
    const start = START_SNAKE.map((part) => ({ ...part }));
    setSelectedMode(nextMode);
    setSnake(start);
    setDirection({ x: 1, y: 0 });
    setFood(makeFood(start, MODES.find((item) => item.id === nextMode)?.obstacles ? OBSTACLES : []));
    setScore(0);
    setGameOver(false);
    setRunning(false);
  }, [selectedMode]);

  const turn = useCallback((next) => {
    setDirection((current) => {
      if (current.x + next.x === 0 && current.y + next.y === 0) return current;
      return next;
    });
  }, []);

  useEffect(() => {
    if (!active || !running || gameOver || !food) return undefined;
    const timer = window.setInterval(() => {
      setSnake((currentSnake) => {
        const head = currentSnake[0];
        let next = { x: head.x + direction.x, y: head.y + direction.y };
        if (!mode.walls) {
          next = { x: (next.x + COLS) % COLS, y: (next.y + ROWS) % ROWS };
        } else if (next.x < 0 || next.x >= COLS || next.y < 0 || next.y >= ROWS) {
          setRunning(false); setGameOver(true); return currentSnake;
        }
        const eating = same(next, food);
        const body = eating ? currentSnake : currentSnake.slice(0, -1);
        if (body.some((part) => same(part, next)) || obstacles.some((part) => same(part, next))) {
          setRunning(false); setGameOver(true); return currentSnake;
        }
        const updated = [next, ...currentSnake];
        if (!eating) updated.pop();
        else {
          setScore((value) => value + 1);
          setFood(makeFood(updated, obstacles));
        }
        return updated;
      });
    }, mode.speed);
    return () => window.clearInterval(timer);
  }, [active, running, gameOver, food, direction, mode, obstacles]);

  useEffect(() => {
    const onKey = (event) => {
      const keys = {
        ArrowUp: { x: 0, y: -1 }, w: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 }, d: { x: 1, y: 0 },
      };
      if (keys[event.key]) { event.preventDefault(); turn(keys[event.key]); }
      if (event.key === " " && active && !gameOver) { event.preventDefault(); setRunning((value) => !value); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn, active, gameOver]);

  const cells = useMemo(() => {
    const snakeSet = new Set(snake.map((part) => part.y * COLS + part.x));
    const obstacleSet = new Set(obstacles.map((part) => part.y * COLS + part.x));
    return Array.from({ length: ROWS * COLS }, (_, index) => {
      const x = index % COLS, y = Math.floor(index / COLS);
      const isSnake = snakeSet.has(index);
      const isHead = snake[0] && same(snake[0], { x, y });
      const isFood = food && same(food, { x, y });
      return <div key={index} className={isHead ? "rounded-[4px] bg-[#D8C7A6] ring-2 ring-[#183B35]" : isSnake ? "rounded-[3px] bg-[#52796F]" : isFood ? "rounded-full bg-[#B96D52] shadow-sm" : obstacleSet.has(index) ? "rounded-[2px] bg-[#202522]" : "rounded-[2px] bg-white/70"} />;
    });
  }, [snake, food, obstacles]);

  return (
    <div className="mx-auto max-w-3xl pb-8">
      <Link to="/home" className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Volver a Elsewhere</Link>
      <section className="overflow-hidden rounded-[28px] border border-border bg-[#F7F4EE] text-[#202522]">
        <div className="relative overflow-hidden bg-[#183B35] px-5 pb-7 pt-6 text-white sm:px-8 sm:pt-8">
          <div className="absolute -right-10 -top-14 h-48 w-48 rounded-full border border-white/10" />
          <div className="absolute -right-1 -top-5 h-32 w-32 rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10"><Plane className="h-6 w-6" /></div>
            <div><p className="text-xs uppercase tracking-[0.2em] text-white/65">ELSEWHERE · TRAVEL MODE</p><h1 className="mt-1 font-display text-3xl">Modo avión</h1></div>
          </div>
          <p className="relative mt-4 max-w-lg text-sm leading-6 text-white/75">Un pequeño espacio para desconectar y entretenerte durante el trayecto. Los juegos funcionan dentro de esta pantalla y no necesitan conexión.</p>
          <div className="relative mt-6 flex items-center justify-between gap-4 rounded-2xl border border-white/15 bg-white/10 p-4">
            <div className="flex items-center gap-3"><WifiOff className="h-5 w-5 text-[#D8C7A6]" /><div><p className="font-medium">Modo avión de Elsewhere</p><p className="text-xs text-white/65">{active ? "Zona de entretenimiento activada" : "Desliza para entrar"}</p></div></div>
            <button type="button" role="switch" aria-checked={active} aria-label="Activar modo avión de Elsewhere" onClick={() => { setActive((value) => !value); setRunning(false); }} className={`relative h-8 w-[58px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C7A6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#183B35] ${active ? "bg-[#D8C7A6]" : "bg-white/25"}`}>
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${active ? "translate-x-[29px]" : "translate-x-1"}`} />
            </button>
          </div>
          <p className="relative mt-3 text-[11px] leading-5 text-white/55">Este control solo activa el modo de entretenimiento de Elsewhere; no cambia los ajustes de conexión del dispositivo.</p>
        </div>

        <div className="p-4 sm:p-7">
          {!active ? (
            <div className="rounded-2xl border border-dashed border-[#183B35]/20 px-5 py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#183B35]/8 text-[#183B35]"><Gamepad2 className="h-7 w-7" /></div>
              <h2 className="mt-4 font-display text-xl">Tu pausa de viaje</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#202522]/65">Activa el interruptor para abrir los juegos y jugar sin conexión dentro de Elsewhere.</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-end justify-between gap-3"><div><p className="text-xs uppercase tracking-[0.16em] text-[#52796F]">MINIJUEGOS</p><h2 className="mt-1 font-display text-2xl">Elige tu partida</h2></div><span className="rounded-full bg-white px-3 py-1.5 text-xs text-[#52796F]">4 modos</span></div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MODES.map((item, index) => (
                  <button key={item.id} type="button" onClick={() => reset(item.id)} className={`rounded-2xl border p-3 text-left transition ${selectedMode === item.id ? "border-[#183B35] bg-white shadow-sm" : "border-[#183B35]/10 bg-white/50 hover:bg-white"}`}>
                    <div className="flex items-center gap-3"><div className={`flex h-10 w-10 items-center justify-center rounded-xl ${selectedMode === item.id ? "bg-[#183B35] text-white" : "bg-[#183B35]/8 text-[#183B35]"}`}><span className="font-display text-lg">0{index + 1}</span></div><div className="min-w-0"><p className="font-medium">{item.name}</p><p className="mt-0.5 text-xs text-[#202522]/60">{item.detail}</p></div></div>
                  </button>
                ))}
              </div>

              <div className="rounded-[24px] bg-white p-3 shadow-sm sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-3 px-1"><div><p className="font-medium">{mode.name}</p><p className="text-xs text-[#202522]/55">Puntuación: {score}</p></div><button type="button" onClick={() => reset()} className="inline-flex items-center gap-2 rounded-full border border-[#183B35]/15 px-3 py-2 text-xs font-medium hover:bg-[#F7F4EE]"><RotateCcw className="h-3.5 w-3.5" /> Reiniciar</button></div>
                <div className="mx-auto max-w-[390px] rounded-xl bg-[#E9E6DC] p-2">
                  <div aria-label="Tablero de la serpiente" role="img" className="grid aspect-[18/22] gap-[2px]" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))` }}>{cells}</div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {!running && !gameOver && <button type="button" onClick={() => setRunning(true)} className="rounded-full bg-[#183B35] px-6 py-2.5 text-sm font-medium text-white hover:opacity-90">{score > 0 ? "Continuar" : "Jugar"}</button>}
                  {running && <button type="button" onClick={() => setRunning(false)} className="rounded-full bg-[#183B35] px-6 py-2.5 text-sm font-medium text-white">Pausar</button>}
                  {gameOver && <><span className="self-center text-sm font-medium text-[#B96D52]">Fin de la partida · {score} puntos</span><button type="button" onClick={() => { reset(); }} className="rounded-full bg-[#183B35] px-5 py-2.5 text-sm font-medium text-white">Volver a jugar</button></>}
                </div>
                <div className="mx-auto mt-4 grid max-w-[190px] grid-cols-3 gap-2 sm:hidden">
                  <span />
                  <button aria-label="Arriba" onClick={() => turn({ x: 0, y: -1 })} className="flex h-11 items-center justify-center rounded-xl bg-[#F7F4EE]"><ArrowUp className="h-5 w-5" /></button>
                  <span />
                  <button aria-label="Izquierda" onClick={() => turn({ x: -1, y: 0 })} className="flex h-11 items-center justify-center rounded-xl bg-[#F7F4EE]"><Left className="h-5 w-5" /></button>
                  <button aria-label="Abajo" onClick={() => turn({ x: 0, y: 1 })} className="flex h-11 items-center justify-center rounded-xl bg-[#F7F4EE]"><ArrowDown className="h-5 w-5" /></button>
                  <button aria-label="Derecha" onClick={() => turn({ x: 1, y: 0 })} className="flex h-11 items-center justify-center rounded-xl bg-[#F7F4EE]"><ArrowRight className="h-5 w-5" /></button>
                </div>
                <p className="mt-3 text-center text-[11px] text-[#202522]/45">Ordenador: flechas o WASD · Espacio para pausar</p>
              </div>
              <div className="flex items-start gap-3 rounded-2xl bg-[#183B35]/5 p-4"><Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#52796F]" /><p className="text-sm leading-6 text-[#202522]/70">La partida se ejecuta localmente en tu navegador. Si vas a viajar sin conexión, abre Elsewhere antes de activar el modo avión real del dispositivo.</p></div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
