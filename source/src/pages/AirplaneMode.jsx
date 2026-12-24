import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Brain, Gamepad2, Plane, Volume2 } from "lucide-react";

const GAMES = [
  { id: "carry-on", title: "Carry On", subtitle: "Equipaje en pista", detail: "Recoge las maletas y guía el tren de equipaje hasta el avión.", tone: "gold" },
  { id: "sky-snake-3d", title: "Sky Snake 3D", subtitle: "Pixel Edition", detail: "Una serpiente 3D con niveles, manzanas doradas y controles táctiles.", tone: "violet" },
  { id: "sky-snake-arcade", title: "Sky Snake Arcade", subtitle: "Pixel 3D", detail: "Una versión arcade de la serpiente con controles de teclado.", tone: "blue" },
  { id: "cloud-snake", title: "Cloud Snake", subtitle: "Pixel 3D", detail: "Otra aventura de serpiente 3D con skins y progreso guardado.", tone: "mint" },
];

const MENTAL_GAMES = [
  { id: "mental-memory", title: "Memoria exprés", subtitle: "Memoria", detail: "Recuerda la secuencia y elige el orden correcto.", prompt: "¿Qué número falta en la secuencia?", options: ["4", "6", "8", "10"], answer: "8", hint: "2 · 4 · 6 · ? · 10" },
  { id: "mental-logic", title: "Lógica de viaje", subtitle: "Lógica", detail: "Resuelve un pequeño reto de razonamiento.", prompt: "Si todos los vuelos de la fila A salen antes que los de la fila B, ¿cuál sale antes?", options: ["Fila A", "Fila B", "A la vez"], answer: "Fila A", hint: "Piensa en la condición inicial." },
  { id: "mental-math", title: "Cálculo rápido", subtitle: "Agilidad mental", detail: "Entrena el cálculo mental con una pregunta rápida.", prompt: "¿Cuánto es 17 × 3 − 11?", options: ["40", "38", "42", "36"], answer: "40", hint: "Primero multiplica y después resta." },
];

export default function AirplaneMode() {
  const navigate = useNavigate();
  const [confirmExit, setConfirmExit] = useState(false);
  const [selectedGame, setSelectedGame] = useState(null);
  const [showSnakeVariants, setShowSnakeVariants] = useState(false);
  const [selectedMental, setSelectedMental] = useState(null);
  const [mentalAnswer, setMentalAnswer] = useState(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape" || event.key === "Backspace") {
        event.preventDefault();
        if (selectedGame) setSelectedGame(null);
        else if (showSnakeVariants) setShowSnakeVariants(false);
        else if (selectedMental) { setSelectedMental(null); setMentalAnswer(null); }
        else setConfirmExit(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedGame, selectedMental, showSnakeVariants]);

  return (
    <main className="airplane-calm-screen" aria-label="Modo avión">
      <style>{`
        .airplane-calm-screen { position:fixed; inset:0; z-index:9999; overflow:hidden; width:100vw; height:100dvh; background:#071d19; color:#f7f4ee; isolation:isolate; font-family:inherit; }
        .airplane-waves { position:absolute; inset:0; width:100%; height:100%; opacity:.65; pointer-events:none; }
        .airplane-wave { fill:none; stroke:#5bc99a; stroke-width:1.15; stroke-linecap:round; opacity:.24; animation:airplane-drift 19s ease-in-out infinite alternate; vector-effect:non-scaling-stroke; }
        .airplane-wave:nth-child(2n) { stroke:#b4e8d0; opacity:.14; animation-duration:25s; animation-direction:alternate-reverse; }
        .airplane-wave:nth-child(3n) { opacity:.1; animation-duration:31s; }
        .airplane-exit-button,.airplane-game-back { position:absolute; z-index:8; top:max(16px,env(safe-area-inset-top)); left:max(16px,env(safe-area-inset-left)); display:flex; align-items:center; justify-content:center; gap:8px; min-width:44px; height:44px; padding:0 13px; border:1px solid rgba(180,232,208,.25); border-radius:999px; color:#d5f2e3; background:rgba(7,29,25,.86); backdrop-filter:blur(14px); cursor:pointer; }
        .airplane-game-back { left:auto; right:max(16px,env(safe-area-inset-right)); }
        .airplane-content { position:relative; z-index:2; width:min(920px,100%); max-height:100dvh; overflow-y:auto; margin:0 auto; padding:clamp(78px,10vh,110px) 22px max(28px,env(safe-area-inset-bottom)); }
        .airplane-eyebrow { display:flex; align-items:center; gap:8px; color:#9bdcbd; font-size:11px; font-weight:700; letter-spacing:.16em; text-transform:uppercase; }
        .airplane-title { margin:13px 0 8px; color:#f7f4ee; font-size:clamp(2rem,6vw,3.8rem); line-height:1.05; letter-spacing:-.055em; font-weight:550; }
        .airplane-description { max-width:540px; margin:0; color:rgba(247,244,238,.68); font-size:15px; line-height:1.6; }
        .airplane-section-heading { display:flex; align-items:center; gap:10px; margin:30px 0 -12px; color:#f7f4ee; font-size:19px; font-weight:600; letter-spacing:-.025em; }
        .airplane-section-caption { margin:16px 0 -16px; color:rgba(247,244,238,.5); font-size:12px; }
        .airplane-mental-card { background:linear-gradient(145deg,rgba(49,58,87,.9),rgba(22,31,53,.96)); border-color:rgba(174,184,255,.2); }
        .airplane-mental-card .airplane-game-icon { color:#c5caff; background:rgba(174,184,255,.14); }
        .airplane-mental-stage { position:absolute; z-index:4; inset:0; display:grid; place-items:center; overflow:auto; padding:76px 20px 28px; background:radial-gradient(ellipse at top,#243d37,#071d19 65%); }
        .airplane-mental-panel { width:min(520px,100%); padding:28px; border:1px solid rgba(180,232,208,.2); border-radius:26px; background:rgba(16,43,37,.9); box-shadow:0 24px 70px rgba(0,0,0,.24); }
        .airplane-mental-options { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin-top:20px; }
        .airplane-mental-options button { min-height:48px; padding:12px; border:1px solid rgba(180,232,208,.2); border-radius:14px; color:#f7f4ee; background:rgba(255,255,255,.04); cursor:pointer; }
        .airplane-mental-options button:disabled { cursor:default; opacity:.9; }
        .airplane-mental-feedback { min-height:24px; margin-top:16px; color:#9bdcbd; font-size:14px; }
        .airplane-game-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; margin-top:28px; }
        .airplane-cover { position:relative; display:block; height:150px; margin:-20px -20px 17px; overflow:hidden; background:radial-gradient(ellipse at 70% 30%,#356a62,#101e2b 62%,#09121e); }\n        .airplane-cover::before { content:""; position:absolute; inset:0; background-image:radial-gradient(#fff 1px,transparent 1px),radial-gradient(#b8d7ff 1px,transparent 1px); background-size:37px 37px,59px 59px; background-position:4px 7px,19px 25px; opacity:.5; }\n        .airplane-cover-snake { position:absolute; width:145px; height:82px; left:50%; top:50%; transform:translate(-50%,-50%) rotate(-12deg); filter:drop-shadow(0 8px 10px rgba(0,0,0,.4)); }\n        .airplane-cover-label { position:absolute; left:14px; bottom:12px; color:#f7f4ee; font-size:10px; font-weight:700; letter-spacing:.16em; text-transform:uppercase; }\n        .airplane-variant-card { padding:0; }\n        .airplane-variant-card .airplane-cover { margin:0 0 15px; height:155px; }\n        .airplane-variant-card .airplane-game-name,.airplane-variant-card .airplane-game-subtitle,.airplane-variant-card .airplane-game-detail { margin-left:17px; margin-right:17px; }\n        .airplane-variant-card .airplane-game-detail { margin-bottom:18px; }\n        .airplane-game-card { position:relative; min-height:170px; padding:20px; overflow:hidden; border:1px solid rgba(180,232,208,.15); border-radius:22px; background:linear-gradient(145deg,rgba(31,71,59,.92),rgba(12,39,33,.94)); color:#f7f4ee; text-align:left; cursor:pointer; transition:transform .18s ease,border-color .18s ease,background .18s ease; }
        .airplane-game-card:hover,.airplane-game-card:focus-visible { transform:translateY(-2px); border-color:rgba(98,214,161,.65); outline:none; }
        .airplane-game-card:active { transform:scale(.99); }
        .airplane-game-card::after { content:""; position:absolute; width:130px; height:130px; right:-42px; top:-45px; border:1px solid rgba(98,214,161,.18); border-radius:50%; box-shadow:0 0 0 18px rgba(98,214,161,.035),0 0 0 38px rgba(98,214,161,.025); pointer-events:none; }
        .airplane-game-icon { display:grid; place-items:center; width:42px; height:42px; margin-bottom:18px; border-radius:14px; background:rgba(98,214,161,.13); color:#8ee7b9; }
        .airplane-game-card[data-tone="gold"] .airplane-game-icon { color:#ffd16b; background:rgba(255,209,107,.13); }
        .airplane-game-card[data-tone="violet"] .airplane-game-icon { color:#c7b5ff; background:rgba(199,181,255,.13); }
        .airplane-game-card[data-tone="blue"] .airplane-game-icon { color:#9ad9ff; background:rgba(154,217,255,.13); }
        .airplane-game-name { display:block; font-size:18px; font-weight:600; letter-spacing:-.025em; }
        .airplane-game-subtitle { display:block; margin-top:3px; color:#9bdcbd; font-size:11px; letter-spacing:.06em; text-transform:uppercase; }
        .airplane-game-detail { display:block; max-width:360px; margin-top:10px; color:rgba(247,244,238,.65); font-size:12px; line-height:1.5; }
        .airplane-offline-note { display:flex; align-items:center; gap:8px; margin-top:20px; color:rgba(247,244,238,.48); font-size:12px; }
        .airplane-game-stage { position:absolute; z-index:3; inset:0; background:#070914; }
        .airplane-game-frame { display:block; width:100%; height:100%; border:0; background:#070914; }
        .airplane-exit-overlay { position:absolute; z-index:12; inset:0; display:grid; place-items:center; padding:24px; background:rgba(3,14,12,.76); backdrop-filter:blur(12px); }
        .airplane-exit-dialog { width:min(100%,360px); padding:26px; border:1px solid rgba(180,232,208,.22); border-radius:24px; background:#102b25; color:#f7f4ee; text-align:center; box-shadow:0 20px 70px rgba(0,0,0,.3); }
        .airplane-exit-actions { display:flex; justify-content:center; gap:12px; margin-top:24px; }
        .airplane-exit-actions button { min-width:82px; padding:11px 22px; border-radius:999px; cursor:pointer; font-weight:600; }
        .airplane-exit-cancel { background:#21483d; color:#f7f4ee; }
        .airplane-exit-confirm { background:#62d6a1; color:#071d19; }
        @keyframes airplane-drift { from { transform:translate3d(-1.5%,-1%,0) scale(1); } to { transform:translate3d(1.5%,1%,0) scale(1.04); } }
        @media(max-width:560px) { .airplane-cover { height:130px; margin:-16px -16px 14px; } .airplane-variant-card .airplane-cover { height:140px; margin:0 0 13px; } .airplane-content { padding-left:17px; padding-right:17px; } .airplane-game-grid { grid-template-columns:1fr; gap:10px; margin-top:21px; } .airplane-game-card { min-height:142px; padding:16px; } .airplane-game-icon { margin-bottom:12px; } .airplane-game-detail { margin-top:7px; } }
        @media(prefers-reduced-motion:reduce) { .airplane-wave { animation:none; } .airplane-game-card { transition:none; } }
      `}</style>
      {!selectedGame && (
        <>
          <svg className="airplane-waves" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <path className="airplane-wave" d="M-120 210 C 150 40, 260 400, 520 230 S 900 60, 1130 250 S 1400 420, 1570 190" />
            <path className="airplane-wave" d="M-100 270 C 160 100, 300 460, 560 290 S 900 120, 1150 310 S 1400 480, 1580 250" />
            <path className="airplane-wave" d="M-120 340 C 160 170, 300 530, 570 360 S 930 190, 1170 380 S 1400 550, 1580 320" />
            <path className="airplane-wave" d="M-100 520 C 180 350, 300 710, 580 540 S 930 370, 1160 560 S 1400 730, 1580 500" />
            <path className="airplane-wave" d="M-120 590 C 160 420, 310 780, 570 610 S 920 440, 1170 630 S 1400 800, 1580 570" />
            <path className="airplane-wave" d="M-100 80 C 180 260, 350 -80, 600 100 S 950 300, 1180 110 S 1400 -30, 1580 130" />
          </svg>
          <button type="button" className="airplane-exit-button" onClick={() => setConfirmExit(true)} aria-label="Salir del modo avión" title="Salir"><ArrowLeft size={21} /></button>
          <section className="airplane-content">
            <div className="airplane-eyebrow"><Plane size={14} /> ELSEWHERE · MODO AVIÓN</div>
            <h1 className="airplane-title">Tu tiempo, a bordo.</h1>
            <p className="airplane-description">Juegos para desconectar durante el viaje. Elige uno y juega en pantalla completa.</p>
            {!showSnakeVariants ? (
              <>
                <h2 className="airplane-section-heading"><Gamepad2 size={20} /> Arcade</h2>
                <p className="airplane-section-caption">Por ahora, un juego: elige la serpiente y después su versión.</p>
                <div className="airplane-game-grid" aria-label="Juegos disponibles">
                  <button type="button" className="airplane-game-card" onClick={() => setShowSnakeVariants(true)}>
                    <span className="airplane-cover">
                      <svg className="airplane-cover-snake" viewBox="0 0 180 100" role="img" aria-label="Ilustración de una serpiente pixel art">
                        <path d="M25 67 H58 V48 H91 V66 H119 V42 H145" fill="none" stroke="#55e3a1" strokeWidth="19" strokeLinejoin="round" strokeLinecap="round"/>
                        <path d="M25 67 H58 V48 H91 V66 H119 V42 H145" fill="none" stroke="#a9ffd0" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round"/>
                        <rect x="134" y="27" width="28" height="28" rx="5" fill="#62d6a1"/><circle cx="153" cy="36" r="3" fill="#081b17"/><circle cx="144" cy="36" r="3" fill="#081b17"/>
                        <circle cx="36" cy="20" r="7" fill="#ffcc72"/><circle cx="36" cy="20" r="3" fill="#fff1bc"/>
                      </svg>
                      <span className="airplane-cover-label">ELSEWHERE ARCADE</span>
                    </span>
                    <span className="airplane-game-name">Snake</span>
                    <span className="airplane-game-subtitle">4 versiones disponibles</span>
                    <span className="airplane-game-detail">Explora las cuatro variaciones del juego de la serpiente.</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <button type="button" className="airplane-game-back" style={{ position: "relative", top: "auto", right: "auto", marginTop: 22, marginBottom: 8, width: "fit-content" }} onClick={() => setShowSnakeVariants(false)}><ArrowLeft size={17} /> Todos los juegos</button>
                <h2 className="airplane-section-heading" style={{ marginTop: 18 }}>Snake <span style={{ color: "#9bdcbd", fontSize: 13, fontWeight: 400 }}>· Elige una versión</span></h2>
                <p className="airplane-section-caption">Elige una de las cuatro variaciones.</p>
                <div className="airplane-game-grid" aria-label="Variaciones de Snake">
                  {GAMES.filter((game) => game.id !== "carry-on").concat(GAMES.filter((game) => game.id === "carry-on")).map((game, index) => (
                    <button key={game.id} type="button" className="airplane-game-card airplane-variant-card" data-tone={game.tone} onClick={() => setSelectedGame(game.id)}>
                      <span className="airplane-cover" style={{ background: index === 0 ? "radial-gradient(ellipse at 70% 25%,#7255b7,#17162f 65%,#080b18)" : index === 1 ? "radial-gradient(ellipse at 70% 25%,#2b8cc0,#10263d 65%,#080b18)" : index === 2 ? "radial-gradient(ellipse at 70% 25%,#398d78,#102c2b 65%,#080b18)" : "radial-gradient(ellipse at 70% 25%,#b58a42,#352614 65%,#080b18)" }}>
                        <svg className="airplane-cover-snake" viewBox="0 0 180 100" role="img" aria-label={`Portada ilustrada de ${game.title}`}>
                          <path d={index === 0 ? "M22 72 H48 V44 H77 V67 H105 V35 H134 V52 H153" : index === 1 ? "M22 38 H52 V64 H81 V38 H111 V64 H139 V38 H155" : index === 2 ? "M22 67 H53 V36 H82 V55 H112 V27 H143 V47 H157" : "M22 45 H48 V68 H78 V44 H108 V68 H138 V43 H155"} fill="none" stroke={index === 0 ? "#c8adff" : index === 1 ? "#83d7ff" : index === 2 ? "#7ff0bd" : "#ffd16b"} strokeWidth="19" strokeLinejoin="round" strokeLinecap="round"/>
                          <path d={index === 0 ? "M22 72 H48 V44 H77 V67 H105 V35 H134 V52 H153" : index === 1 ? "M22 38 H52 V64 H81 V38 H111 V64 H139 V38 H155" : index === 2 ? "M22 67 H53 V36 H82 V55 H112 V27 H143 V47 H157" : "M22 45 H48 V68 H78 V44 H108 V68 H138 V43 H155"} fill="none" stroke="#f4fff9" strokeOpacity=".8" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round"/>
                          <circle cx="153" cy={index === 1 ? "38" : index === 0 ? "52" : index === 2 ? "47" : "43"} r="10" fill={index === 0 ? "#c8adff" : index === 1 ? "#83d7ff" : index === 2 ? "#7ff0bd" : "#ffd16b"}/>
                          <circle cx="156" cy={index === 1 ? "35" : index === 0 ? "49" : index === 2 ? "44" : "40"} r="2.5" fill="#101321"/><circle cx="149" cy={index === 1 ? "35" : index === 0 ? "49" : index === 2 ? "44" : "40"} r="2.5" fill="#101321"/>
                        </svg>
                        <span className="airplane-cover-label">SNAKE · VARIANT {index + 1}</span>
                      </span>
                      <span className="airplane-game-name">{game.id === "carry-on" ? "Snake Pixel Run" : game.title}</span>
                      <span className="airplane-game-subtitle">{game.id === "carry-on" ? "Pixel challenge" : game.subtitle}</span>
                      <span className="airplane-game-detail">{game.id === "carry-on" ? "Una variación extra con estilo arcade." : game.detail}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            <p className="airplane-offline-note"><Volume2 size={15} /> Los juegos se cargan desde la app; el audio puede activarse al empezar.</p>
          </section>
        </>
      )}
      {selectedMental && (
        <section className="airplane-mental-stage" aria-label="Juego mental">
          <button type="button" className="airplane-exit-button" onClick={() => { setSelectedMental(null); setMentalAnswer(null); }} aria-label="Volver a juegos"><ArrowLeft size={21} /></button>
          {MENTAL_GAMES.filter((game) => game.id === selectedMental).map((game) => (
            <div className="airplane-mental-panel" key={game.id}>
              <div className="airplane-eyebrow"><Brain size={14} /> RETO MENTAL · {game.subtitle}</div>
              <h2 className="airplane-title" style={{ fontSize: "clamp(1.8rem,5vw,2.6rem)" }}>{game.title}</h2>
              <p className="airplane-description">{game.prompt}</p>
              <p className="airplane-section-caption" style={{ margin: "14px 0 0", color: "#b7d8ca" }}>{game.hint}</p>
              <div className="airplane-mental-options">
                {game.options.map((option) => (
                  <button key={option} type="button" disabled={mentalAnswer !== null} onClick={() => setMentalAnswer(option)} style={mentalAnswer !== null && option === game.answer ? { borderColor: "#62d6a1", background: "rgba(98,214,161,.15)" } : undefined}>{option}</button>
                ))}
              </div>
              <p className="airplane-mental-feedback" aria-live="polite">{mentalAnswer === null ? "Elige una respuesta." : mentalAnswer === game.answer ? "Correcto. Buen trabajo." : `No es esa. La respuesta correcta es ${game.answer}.`}</p>
              <button type="button" className="airplane-exit-cancel" style={{ border: 0, borderRadius: 999, padding: "11px 18px", cursor: "pointer" }} onClick={() => { setSelectedMental(null); setMentalAnswer(null); }}>Volver a juegos</button>
            </div>
          ))}
        </section>
      )}
      {selectedGame && (
        <section className="airplane-game-stage" aria-label="Juego seleccionado">
          <iframe
            key={selectedGame}
            className="airplane-game-frame"
            title={GAMES.find((game) => game.id === selectedGame)?.title || "Juego"}
            src={`${import.meta.env.BASE_URL}airplane-games/${selectedGame}/index.html`}
            allow="autoplay; fullscreen; gamepad"
            allowFullScreen
          />
          <button type="button" className="airplane-game-back" onClick={() => setSelectedGame(null)}><ArrowLeft size={17} /> Volver a juegos</button>
        </section>
      )}
      {confirmExit && (
        <div className="airplane-exit-overlay" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setConfirmExit(false); }}>
          <section className="airplane-exit-dialog" role="alertdialog" aria-modal="true" aria-labelledby="airplane-exit-title">
            <h2 id="airplane-exit-title" className="text-xl font-medium">¿Seguro que quieres salir del modo avión?</h2>
            <div className="airplane-exit-actions">
              <button type="button" className="airplane-exit-cancel" onClick={() => setConfirmExit(false)}>No</button>
              <button type="button" className="airplane-exit-confirm" onClick={() => navigate("/profile")}>Sí</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
