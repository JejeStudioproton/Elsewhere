import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Brain, Gamepad2, Plane, Volume2, BookOpen, MapPin, Globe2, Languages, Lightbulb } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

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
  const [showPlayingPreview, setShowPlayingPreview] = useState(true);
  const [showSnakeVariants, setShowSnakeVariants] = useState(false);
  const [selectedMental, setSelectedMental] = useState(null);
  const [mentalAnswer, setMentalAnswer] = useState(null);
  const [destinationExperience, setDestinationExperience] = useState(null);
  const [showDestinationExperience, setShowDestinationExperience] = useState(false);
  const [experienceLoading, setExperienceLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const cacheKey = "elsewhere:destination-experience:latest:v1";
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
      if (cached?.status === "ready" && cached?.content) setDestinationExperience(cached);
    } catch {}
    async function loadExperience() {
      if (!supabase) { if (active) setExperienceLoading(false); return; }
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData?.user) return;
        const { data, error } = await supabase.from("destination_experiences")
          .select("id,destination,status,progress,content,asset_manifest,source_manifest,generated_at,updated_at")
          .eq("user_id", userData.user.id).eq("status", "ready")
          .order("generated_at", { ascending: false }).limit(1).maybeSingle();
        if (error) throw error;
        if (active && data?.content) {
          setDestinationExperience(data);
          try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch {}
          if ("caches" in window && Array.isArray(data.asset_manifest)) {
            const cache = await caches.open("elsewhere-destination-assets-v1");
            await Promise.allSettled(data.asset_manifest.filter((asset) => asset?.url && /^https:\/\//i.test(asset.url)).map(async (asset) => {
              const response = await fetch(asset.url, { mode: "cors" });
              if (response.ok && response.type !== "opaque") await cache.put(asset.url, response);
            }));
          }
        }
      } catch (error) {
        console.warn("Could not load destination experience; keeping offline copy if available.", error?.message || "");
      } finally { if (active) setExperienceLoading(false); }
    }
    loadExperience();
    return () => { active = false; };
  }, []);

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
        .airplane-passport-card { display:grid; grid-template-columns:104px minmax(0,1fr) 22px; gap:17px; align-items:center; width:100%; margin-top:26px; padding:14px; border:1px solid rgba(180,232,208,.22); border-radius:22px; background:linear-gradient(115deg,rgba(35,81,66,.94),rgba(14,39,34,.97)); color:#f7f4ee; text-align:left; cursor:pointer; }
        .airplane-passport-art { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; min-height:116px; border-radius:15px; background:radial-gradient(circle at 50% 35%,#6aa68c,#1a473b 65%,#102b25); color:#e4f6e9; }
        .airplane-passport-art span { font-size:7px; letter-spacing:.12em; font-weight:700; }
        .airplane-passport-copy { display:flex; flex-direction:column; min-width:0; gap:7px; }
        .airplane-passport-kicker { display:flex; align-items:center; gap:6px; color:#9bdcbd; font-size:9px; font-weight:700; letter-spacing:.13em; }
        .airplane-passport-title { font-size:clamp(18px,3vw,25px); font-weight:600; letter-spacing:-.04em; }
        .airplane-passport-description { display:-webkit-box; overflow:hidden; -webkit-line-clamp:2; -webkit-box-orient:vertical; color:rgba(247,244,238,.67); font-size:12px; line-height:1.5; }
        .airplane-passport-meta { color:#b8e4ce; font-size:10px; }
        .airplane-passport-arrow { color:#b8e4ce; font-size:21px; }
        .airplane-destination-overlay { position:absolute; z-index:11; inset:0; overflow-y:auto; padding:76px 20px 30px; background:radial-gradient(ellipse at top,#23443a,#071d19 65%); }
        .airplane-destination-inner { width:min(820px,100%); margin:0 auto; }
        .airplane-destination-intro { max-width:700px; margin:15px 0 25px; color:rgba(247,244,238,.72); line-height:1.7; }
        .airplane-destination-section { margin:24px 0; }
        .airplane-destination-section h3 { margin:0 0 12px; color:#b8e4ce; font-size:12px; font-weight:700; letter-spacing:.13em; text-transform:uppercase; }
        .airplane-destination-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
        .airplane-destination-item { padding:15px; border:1px solid rgba(180,232,208,.15); border-radius:15px; background:rgba(255,255,255,.035); }
        .airplane-destination-item strong { display:block; margin-bottom:6px; color:#f7f4ee; font-size:14px; }
        .airplane-destination-item p { margin:0; color:rgba(247,244,238,.68); font-size:12px; line-height:1.6; }
        .airplane-destination-item img { width:100%; height:130px; margin-bottom:10px; border-radius:10px; object-fit:cover; }
        .airplane-destination-item a { display:inline-block; margin-top:9px; color:#9bdcbd; font-size:11px; text-decoration:underline; }
        @media(max-width:560px) { .airplane-passport-card { grid-template-columns:76px minmax(0,1fr) 14px; gap:11px; padding:10px; } .airplane-passport-art { min-height:100px; } .airplane-destination-list { grid-template-columns:1fr; } }
        .airplane-game-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; margin-top:28px; }
        .airplane-cover { position:relative; display:block; height:150px; margin:-20px -20px 17px; overflow:hidden; background:radial-gradient(ellipse at 70% 30%,#356a62,#101e2b 62%,#09121e); }\n        .airplane-cover::before { content:""; position:absolute; inset:0; background-image:radial-gradient(#fff 1px,transparent 1px),radial-gradient(#b8d7ff 1px,transparent 1px); background-size:37px 37px,59px 59px; background-position:4px 7px,19px 25px; opacity:.5; }\n        .airplane-real-game-shot { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:center; }
        .airplane-playing-preview { position:absolute; z-index:7; left:max(14px,env(safe-area-inset-left)); bottom:max(14px,env(safe-area-inset-bottom)); width:clamp(112px,22vw,190px); overflow:hidden; border:1px solid rgba(180,232,208,.42); border-radius:14px; background:#102b25; box-shadow:0 8px 30px rgba(0,0,0,.4); }
        .airplane-playing-preview img { display:block; width:100%; aspect-ratio:16/10; object-fit:cover; }
        .airplane-playing-preview-caption { padding:7px 9px; color:#d5f2e3; font-size:10px; font-weight:600; }
        .airplane-playing-preview-close { position:absolute; top:5px; right:5px; width:26px; height:26px; border:1px solid rgba(255,255,255,.3); border-radius:50%; color:white; background:rgba(0,0,0,.65); cursor:pointer; font-size:17px; line-height:1; }\n        .airplane-cover-snake { position:absolute; width:145px; height:82px; left:50%; top:50%; transform:translate(-50%,-50%) rotate(-12deg); filter:drop-shadow(0 8px 10px rgba(0,0,0,.4)); }\n        .airplane-cover-label { position:absolute; left:14px; bottom:12px; color:#f7f4ee; font-size:10px; font-weight:700; letter-spacing:.16em; text-transform:uppercase; }\n        .airplane-variant-card { padding:0; }\n        .airplane-variant-card .airplane-cover { margin:0 0 15px; height:155px; }\n        .airplane-variant-card .airplane-game-name,.airplane-variant-card .airplane-game-subtitle,.airplane-variant-card .airplane-game-detail { margin-left:17px; margin-right:17px; }\n        .airplane-variant-card .airplane-game-detail { margin-bottom:18px; }\n        .airplane-game-card { position:relative; min-height:170px; padding:20px; overflow:hidden; border:1px solid rgba(180,232,208,.15); border-radius:22px; background:linear-gradient(145deg,rgba(31,71,59,.92),rgba(12,39,33,.94)); color:#f7f4ee; text-align:left; cursor:pointer; transition:transform .18s ease,border-color .18s ease,background .18s ease; }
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
/* Editorial destination passport */
        .airplane-destination-overlay { background:#f7f4ee; color:#202522; padding:0 0 56px; }
        .airplane-destination-overlay .airplane-exit-button { position:sticky; top:max(12px,env(safe-area-inset-top)); left:16px; margin:14px 0 -58px 16px; background:rgba(24,59,53,.92); color:#f7f4ee; border-color:rgba(247,244,238,.35); }
        .airplane-destination-inner { width:min(1060px,100%); margin:0 auto; padding:0 28px; }
        .airplane-destination-inner > .airplane-eyebrow { color:#526f61; padding-top:24px; }
        .airplane-destination-inner > .airplane-title { color:#183b35; font-family:Georgia,'Times New Roman',serif; font-size:clamp(2.8rem,8vw,6.6rem); font-weight:400; letter-spacing:-.065em; line-height:.92; max-width:900px; margin:22px 0 12px; }
        .airplane-destination-inner > .airplane-description { color:#52635a; font-size:13px; letter-spacing:.12em; text-transform:uppercase; }
        .airplane-destination-intro { max-width:720px; margin:18px 0 30px; color:#48534d; font-family:Georgia,'Times New Roman',serif; font-size:clamp(17px,2.4vw,23px); line-height:1.55; }
        .airplane-passport-hero { position:relative; min-height:clamp(280px,46vw,500px); overflow:hidden; border-radius:4px; background:#183b35; margin:24px 0 38px; }
        .airplane-passport-hero img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
        .airplane-passport-hero::after { content:""; position:absolute; inset:0; background:linear-gradient(0deg,rgba(8,24,20,.82),rgba(8,24,20,.04) 68%); pointer-events:none; }
        .airplane-passport-hero-copy { position:absolute; z-index:1; left:clamp(20px,5vw,48px); right:24px; bottom:clamp(22px,5vw,42px); color:#fff; }
        .airplane-passport-hero-copy span { display:block; font-size:10px; font-weight:700; letter-spacing:.2em; text-transform:uppercase; color:#e4d5b8; margin-bottom:10px; }
        .airplane-passport-hero-copy h2 { margin:0; font-family:Georgia,'Times New Roman',serif; font-size:clamp(28px,5vw,52px); font-weight:400; letter-spacing:-.04em; }
        .airplane-passport-hero-copy p { margin:9px 0 0; color:rgba(255,255,255,.82); font-size:13px; }
        .airplane-destination-section { margin:42px 0; }
        .airplane-destination-section h3 { display:flex; align-items:center; gap:10px; margin:0 0 18px; color:#183b35; font-size:11px; font-weight:800; letter-spacing:.16em; text-transform:uppercase; }
        .airplane-destination-section h3::after { content:""; height:1px; flex:1; background:#d8d1c3; }
        .airplane-destination-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }
        .airplane-destination-item { padding:20px; border:1px solid #e4ded2; border-radius:3px; background:#fffdf8; color:#202522; }
        .airplane-destination-item strong { display:block; margin-bottom:8px; color:#183b35; font-family:Georgia,'Times New Roman',serif; font-size:20px; font-weight:400; line-height:1.2; }
        .airplane-destination-item p { color:#59615b; font-size:13px; line-height:1.7; }
        .airplane-destination-item img { height:clamp(150px,22vw,230px); margin:-20px -20px 17px; width:calc(100% + 40px); border-radius:0; object-fit:cover; }
        .airplane-destination-item a { color:#356b56; font-weight:700; }
        /* Closed cultural passport: a tactile, editorial travel document. */
        .airplane-passport-card {
          position:relative; isolation:isolate; grid-template-columns:clamp(94px,13vw,132px) minmax(0,1fr) 24px;
          gap:clamp(14px,2.4vw,25px); margin-top:30px; padding:clamp(13px,2vw,20px);
          overflow:hidden; border:1px solid rgba(216,199,166,.7); border-radius:20px;
          background:linear-gradient(112deg,#f7f4ee 0%,#eee5d5 100%); color:#202522;
          box-shadow:0 18px 45px rgba(0,0,0,.19), inset 0 0 0 4px rgba(255,255,255,.32);
          transition:transform .24s ease, box-shadow .24s ease, border-color .24s ease;
        }
        .airplane-passport-card::before { content:""; position:absolute; z-index:-1; width:220px; height:220px; right:-74px; top:-120px; border:1px solid rgba(24,59,53,.12); border-radius:50%; box-shadow:0 0 0 18px rgba(24,59,53,.025),0 0 0 38px rgba(24,59,53,.02); pointer-events:none; }
        .airplane-passport-card::after { content:""; position:absolute; z-index:-1; inset:0; background:linear-gradient(90deg,transparent 0%,rgba(255,255,255,.22) 70%,transparent 100%); pointer-events:none; }
        .airplane-passport-card:hover { transform:translateY(-3px); border-color:#bba77e; box-shadow:0 24px 54px rgba(0,0,0,.25), inset 0 0 0 4px rgba(255,255,255,.42); }
        .airplane-passport-card:focus-visible { outline:3px solid #d8c7a6; outline-offset:4px; }
        .airplane-passport-art { position:relative; min-height:142px; gap:12px; overflow:hidden; border-radius:12px; border:1px solid rgba(216,199,166,.55); background:radial-gradient(circle at 50% 32%,#477968 0%,#244e43 48%,#183b35 100%); color:#f7f4ee; box-shadow:inset 0 0 0 5px rgba(247,244,238,.07); }
        .airplane-passport-art::before { content:""; position:absolute; width:74px; height:74px; border:1px solid rgba(216,199,166,.6); border-radius:50%; top:13px; left:50%; transform:translateX(-50%); }
        .airplane-passport-art::after { content:"ELSEWHERE  ·  CULTURE"; position:absolute; bottom:10px; left:0; right:0; text-align:center; font-size:6px; letter-spacing:.12em; color:#e4d5b8; }
        .airplane-passport-art svg { position:relative; z-index:1; margin-top:5px; color:#e4d5b8; }
        .airplane-passport-art span { font-size:7px; letter-spacing:.16em; color:#f7f4ee; }
        .airplane-passport-copy { gap:8px; padding:3px 0; }
        .airplane-passport-kicker { color:#627766; font-size:9px; letter-spacing:.16em; }
        .airplane-passport-title { color:#183b35; font-family:Georgia,'Times New Roman',serif; font-size:clamp(23px,3.2vw,35px); font-weight:400; letter-spacing:-.045em; line-height:1.04; }
        .airplane-passport-description { color:#59615b; font-size:12px; line-height:1.6; -webkit-line-clamp:2; }
        .airplane-passport-meta { display:flex; flex-wrap:wrap; gap:5px; color:#4e6758; font-size:10px; font-weight:650; line-height:1.5; }
        .airplane-passport-arrow { align-self:center; display:grid; place-items:center; width:31px; height:31px; border:1px solid rgba(24,59,53,.2); border-radius:50%; color:#183b35; font-size:18px; transition:transform .2s ease,background .2s ease; }
        .airplane-passport-card:hover .airplane-passport-arrow { transform:translate(2px,-2px); background:#183b35; color:#f7f4ee; }
        @media(max-width:600px) {
          .airplane-passport-card { grid-template-columns:76px minmax(0,1fr) 20px; gap:11px; padding:10px; border-radius:16px; }
          .airplane-passport-art { min-height:118px; border-radius:10px; }
          .airplane-passport-art::before { width:56px; height:56px; top:13px; }
          .airplane-passport-art svg { width:27px; height:27px; }
          .airplane-passport-art span { font-size:6px; }
          .airplane-passport-art::after { font-size:5px; bottom:8px; }
          .airplane-passport-copy { gap:6px; }
          .airplane-passport-kicker { font-size:8px; letter-spacing:.1em; }
          .airplane-passport-title { font-size:clamp(21px,6vw,27px); }
          .airplane-passport-description { font-size:11px; -webkit-line-clamp:2; }
          .airplane-passport-meta { font-size:9px; }
          .airplane-passport-arrow { width:25px; height:25px; font-size:15px; }
        }
        @media(prefers-reduced-motion:reduce) { .airplane-passport-card,.airplane-passport-arrow { transition:none; } }
        .airplane-fact-number { display:block; margin-bottom:12px; color:#a18a5d; font-size:10px; letter-spacing:.15em; font-weight:800; }
        .airplane-destination-phrase { display:flex; flex-direction:column; gap:8px; }
        .airplane-destination-phrase strong { font-family:inherit; font-size:17px; font-weight:650; }
        .airplane-destination-phrase em { color:#a18a5d; font-size:12px; font-style:normal; }
        .airplane-destination-challenge { background:#183b35; border-color:#183b35; color:#f7f4ee; }
        .airplane-destination-challenge strong { color:#f7f4ee; }
        .airplane-destination-challenge p { color:rgba(247,244,238,.78); }
        .airplane-destination-footer { padding:22px 0 10px; border-top:1px solid #d8d1c3; color:#6d756e; font-size:11px; line-height:1.7; }
        @media(max-width:600px) {
          .airplane-destination-inner { padding:0 17px; }
          .airplane-destination-inner > .airplane-eyebrow { padding-top:18px; }
          .airplane-passport-hero { min-height:310px; margin:20px 0 30px; }
          .airplane-destination-section { margin:32px 0; }
          .airplane-destination-list { grid-template-columns:1fr; gap:10px; }
          .airplane-destination-item { padding:17px; }
          .airplane-destination-item img { margin:-17px -17px 15px; width:calc(100% + 34px); }
        }

      `}
      </style>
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
                {destinationExperience?.content && (
                  <button type="button" className="airplane-passport-card" onClick={() => setShowDestinationExperience(true)}>
                    <span className="airplane-passport-art" aria-hidden="true"><Globe2 size={38} strokeWidth={1.15} /><span>TRAVEL EDITION</span></span>
                    <span className="airplane-passport-copy">
                      <span className="airplane-passport-kicker"><BookOpen size={13} /> TU PASAPORTE CULTURAL</span>
                      <span className="airplane-passport-title">{destinationExperience.content.destination || destinationExperience.destination}</span>
                      <span className="airplane-passport-description">{destinationExperience.content.introduction || "Una guía cultural preparada para explorar durante el viaje."}</span>
                      <span className="airplane-passport-meta"><span>{destinationExperience.content.quick_facts?.length || 0} curiosidades</span><span aria-hidden="true">·</span><span>{destinationExperience.content.places?.length || 0} lugares</span><span aria-hidden="true">·</span><span>{destinationExperience.content.language?.phrases?.length || 0} frases</span></span>
                    </span>
                    <span className="airplane-passport-arrow">↗</span>
                  </button>
                )}
                {experienceLoading && !destinationExperience && <p className="airplane-offline-note">Buscando tu pasaporte de destino guardado…</p>}
                <h2 className="airplane-section-heading"><Gamepad2 size={20} /> Arcade</h2>
                <p className="airplane-section-caption">Cada juego es independiente; elige uno para abrirlo a pantalla completa.</p>
                <div className="airplane-game-grid" aria-label="Juegos disponibles">
                  <button type="button" className="airplane-game-card" onClick={() => { setShowPlayingPreview(true); setSelectedGame("carry-on"); }}>
                    <span className="airplane-cover">
                      
                      <img className="airplane-real-game-shot" src={`${import.meta.env.BASE_URL}airplane-games/previews/cloud-snake_juego4_(Snake_pixel_run).jpeg`} alt="Portada de Snake Pixel Run" />
                      <span className="airplane-cover-label">ELSEWHERE ARCADE</span>
                    </span>
                    <span className="airplane-game-name">Snake</span>
                    <span className="airplane-game-subtitle">Una versión disponible</span>
                    <span className="airplane-game-detail">La serpiente con el tren de equipaje.</span>
                  </button>
                  <button type="button" className="airplane-game-card" onClick={() => setSelectedGame("mini-2048")}>
                    <span className="airplane-cover" style={{background:"radial-gradient(ellipse at 50% 20%,#f2d89a,#b77e45 45%,#292b35 100%)"}}><span style={{position:"absolute",inset:0,display:"grid",gridTemplateColumns:"repeat(4,38px)",gridTemplateRows:"repeat(2,38px)",gap:6,placeContent:"center",transform:"rotate(-8deg)"}}>{[2,4,8,16,32,64,128,2048].map((n,i)=><span key={n} style={{display:"grid",placeItems:"center",borderRadius:8,background:["#eee4da","#ede0c8","#f2b179","#f59563","#f67c5f","#f65e3b","#edcf72","#183b35"][i],color:i>3?"#fff":"#66594d",fontWeight:850,fontSize:n===2048?10:13,boxShadow:"0 4px 10px #0003"}}>{n}</span>)}</span><span className="airplane-cover-label">ELSEWHERE · 2048</span></span>
                    <span className="airplane-game-name">2048</span>
                    <span className="airplane-game-subtitle">Números y estrategia</span>
                    <span className="airplane-game-detail">Combina fichas iguales hasta llegar a 2048. Funciona sin conexión.</span>
                  </button>
                  <button type="button" className="airplane-game-card" onClick={() => setSelectedGame("memory-match")}>
                    <span className="airplane-cover" style={{background:"radial-gradient(ellipse at 70% 15%,#4d8c86,#172b3b 72%)"}}><span style={{position:"absolute",inset:0,display:"grid",gridTemplateColumns:"repeat(4,38px)",gridTemplateRows:"repeat(2,44px)",gap:7,placeContent:"center",transform:"rotate(7deg)"}}>{["✦","◈","✦","●","●","△","◈","△"].map((s,i)=><span key={i} style={{display:"grid",placeItems:"center",border:"1px solid #b6e9d477",borderRadius:8,background:i%3===0?"#d8c7a6":"#204d4a",color:i%3===0?"#183b35":"#c7f5df",fontSize:22,boxShadow:"0 5px 12px #0004"}}>{s}</span>)}</span><span className="airplane-cover-label">ELSEWHERE · MEMORIA</span></span>
                    <span className="airplane-game-name">Memoria exprés</span>
                    <span className="airplane-game-subtitle">Encuentra las parejas</span>
                    <span className="airplane-game-detail">Descubre las parejas de símbolos y entrena tu memoria sin conexión.</span>
                  </button>
                  <button type="button" className="airplane-game-card" onClick={() => setSelectedGame("word-of-day")}>
                    <span className="airplane-cover" style={{background:"radial-gradient(ellipse at 50% 15%,#9c7bc8,#3c315f 60%,#17182d)"}}><span style={{position:"absolute",inset:0,display:"grid",placeItems:"center",gap:7}}><span style={{display:"flex",gap:6}}>{["V","O","C","A","L"].map((s,i)=><span key={s} style={{width:29,height:35,display:"grid",placeItems:"center",borderRadius:5,background:[ "#d8c7a6","#b7e5d0","#f7f4ee","#e2b9ec","#8ed6d1"][i],color:"#27243c",fontWeight:850,fontSize:15,boxShadow:"0 5px 12px #0004"}}>{s}</span>)}</span><span style={{fontSize:9,letterSpacing:4,color:"#f7f4ee",opacity:.8}}>DAILY WORD CHALLENGE</span></span><span className="airplane-cover-label">ELSEWHERE · PALABRA</span></span>
                    <span className="airplane-game-name">Palabra del día</span>
                    <span className="airplane-game-subtitle">Reto de vocabulario</span>
                    <span className="airplane-game-detail">Adivina la palabra oculta en seis intentos. Un reto breve para cada día.</span>
                  </button>
                  <button type="button" className="airplane-game-card" onClick={() => setSelectedGame("dodge-runner")}>
                    <span className="airplane-cover"><img className="airplane-real-game-shot" src={`${import.meta.env.BASE_URL}airplane-games/previews/dodge-runner.png`} alt="Portada del juego Dodge Runner" /><span className="airplane-cover-label">ELSEWHERE · DODGE</span></span>
                    <span className="airplane-game-name">Dodge Runner</span>
                    <span className="airplane-game-subtitle">Reflejos y esquiva</span>
                    <span className="airplane-game-detail">Esquiva los obstáculos y sobrevive el máximo tiempo posible, también sin conexión.</span>
                  </button>
                  <button type="button" className="airplane-game-card airplane-mental-card" onClick={() => setSelectedGame("offline-logic")}>
                    <span className="airplane-cover"><img className="airplane-real-game-shot" src={`${import.meta.env.BASE_URL}airplane-games/previews/offline-logic.png`} alt="Captura real del juego de lógica" /><span className="airplane-cover-label">ELSEWHERE · LOGIC</span></span>
                    <span className="airplane-game-name">Lógica de viaje</span>
                    <span className="airplane-game-subtitle">Juego de lógica</span>
                    <span className="airplane-game-detail">Resuelve retos de razonamiento sin conexión.</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="airplane-section-heading" style={{ marginTop: 18 }}>Snake Pixel Run</h2>
                <p className="airplane-section-caption">La versión de la serpiente con el tren de equipaje.</p>
                <div className="airplane-game-grid" aria-label="Juego disponible">
                  <button type="button" className="airplane-game-card airplane-variant-card" data-tone="mint" onClick={() => { setShowPlayingPreview(true); setSelectedGame("carry-on"); }}>
                    <span className="airplane-cover">
                      <img className="airplane-real-game-shot" src={`${import.meta.env.BASE_URL}airplane-games/previews/cloud-snake_juego4_(Snake_pixel_run).jpeg`} alt="Captura de Snake Pixel Run" />
                      <span className="airplane-cover-label">SNAKE PIXEL RUN</span>
                    </span>
                    <span className="airplane-game-name">Snake Pixel Run</span>
                    <span className="airplane-game-subtitle">Pixel challenge</span>
                    <span className="airplane-game-detail">La última variación de Snake, con el tren de equipaje.</span>
                  </button>
                </div>
              </>
            )}
            <p className="airplane-offline-note"><Volume2 size={15} /> Los juegos se cargan desde la app; el audio puede activarse al empezar.</p>
          </section>
        </>
      )}
      {showDestinationExperience && destinationExperience?.content && (
        <section className="airplane-destination-overlay" aria-label="Pasaporte cultural">
          <button type="button" className="airplane-exit-button" onClick={() => setShowDestinationExperience(false)} aria-label="Volver al modo avión"><ArrowLeft size={21} /></button>
          <div className="airplane-destination-inner">
            <div className="airplane-eyebrow"><Globe2 size={14} /> ELSEWHERE · CUADERNO DE DESTINO</div>
            <h1 className="airplane-title">{destinationExperience.content.destination || destinationExperience.destination}</h1>
            {destinationExperience.content.country && <p className="airplane-description">{destinationExperience.content.country}</p>}
            {destinationExperience.content.introduction && <p className="airplane-destination-intro">{destinationExperience.content.introduction}</p>}
            {destinationExperience.content.places?.[0]?.image_url && (
              <div className="airplane-passport-hero">
                <img src={destinationExperience.content.places[0].image_url} alt={destinationExperience.content.places[0].name || destinationExperience.destination} />
                <div className="airplane-passport-hero-copy">
                  <span>Una primera mirada</span>
                  <h2>{destinationExperience.content.places[0].name || destinationExperience.destination}</h2>
                  {destinationExperience.content.places[0].category && <p>{destinationExperience.content.places[0].category}</p>}
                </div>
              </div>
            )}
            {destinationExperience.content.quick_facts?.length > 0 && <section className="airplane-destination-section"><h3><Lightbulb size={14}/> Pequeños grandes descubrimientos</h3><div className="airplane-destination-list">{destinationExperience.content.quick_facts.map((item,i)=><article className="airplane-destination-item" key={i}><span className="airplane-fact-number">DATO {String(i+1).padStart(2,"0")}</span><p>{item.fact}</p>{item.source_urls?.[0] && <a href={item.source_urls[0]} target="_blank" rel="noreferrer">Ver fuente ↗</a>}</article>)}</div></section>}
            {destinationExperience.content.places?.length > 0 && <section className="airplane-destination-section"><h3><MapPin size={14}/> Lugares con historia</h3><div className="airplane-destination-list">{destinationExperience.content.places.map((item,i)=><article className="airplane-destination-item" key={i}>{item.image_url && <img loading="lazy" src={item.image_url} alt={item.name || "Lugar de destino"} /> }<strong>{item.name}</strong>{item.category && <p>{item.category}</p>}{item.why_it_matters && <p>{item.why_it_matters}</p>}{item.source_url && <a href={item.source_url} target="_blank" rel="noreferrer">Explorar fuente ↗</a>}</article>)}</div></section>}
            {destinationExperience.content.culture?.customs?.length > 0 && <section className="airplane-destination-section"><h3>Cómo se vive aquí</h3><div className="airplane-destination-list">{destinationExperience.content.culture.customs.map((item,i)=><article className="airplane-destination-item" key={i}><strong>{item.title}</strong><p>{item.explanation}</p></article>)}</div></section>}
            {destinationExperience.content.culture?.traditions?.length > 0 && <section className="airplane-destination-section"><h3>Tradiciones que perduran</h3><div className="airplane-destination-list">{destinationExperience.content.culture.traditions.map((item,i)=><article className="airplane-destination-item" key={i}><strong>{item.title}</strong><p>{item.explanation}</p></article>)}</div></section>}
            {destinationExperience.content.culture?.food?.length > 0 && <section className="airplane-destination-section"><h3>Qué merece probarse</h3><div className="airplane-destination-list">{destinationExperience.content.culture.food.map((item,i)=><article className="airplane-destination-item" key={i}><strong>{item.name}</strong><p>{item.explanation}</p></article>)}</div></section>}
            {destinationExperience.content.language?.phrases?.length > 0 && <section className="airplane-destination-section"><h3><Languages size={14}/> Palabras para llevarte</h3><div className="airplane-destination-list">{destinationExperience.content.language.phrases.map((item,i)=><article className="airplane-destination-item airplane-destination-phrase" key={i}><strong>{item.local}</strong><p>{item.meaning}</p>{item.pronunciation && <em>Pronunciación: {item.pronunciation}</em>}{item.context && <p>{item.context}</p>}</article>)}</div></section>}
            {destinationExperience.content["3d_scenes"]?.length > 0 && <section className="airplane-destination-section"><h3>Escenarios por descubrir</h3><div className="airplane-destination-list">{destinationExperience.content["3d_scenes"].map((item,i)=><article className="airplane-destination-item" key={i}><strong>{item.title}</strong><p>{item.scene_brief}</p></article>)}</div><p className="airplane-destination-footer">Estas fichas describen posibles escenas; todavía no son modelos 3D interactivos ni recorridos virtuales.</p></section>}
            {destinationExperience.content.challenges?.length > 0 && <section className="airplane-destination-section"><h3>Comprueba lo que has descubierto</h3><div className="airplane-destination-list">{destinationExperience.content.challenges.map((item,i)=><article className="airplane-destination-item airplane-destination-challenge" key={i}><span className="airplane-fact-number">RETO {String(i+1).padStart(2,"0")}</span><strong>{item.title}</strong><p>{item.question}</p>{Array.isArray(item.options) && <p>{item.options.join("  ·  ")}</p>}<p>{item.explanation}</p></article>)}</div></section>}
            <p className="airplane-destination-footer">Cuaderno preparado para este destino. Los enlaces externos necesitan conexión; la disponibilidad sin conexión de cada fotografía depende de que el dispositivo haya podido guardarla.</p>
          </div>
        </section>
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
            title={selectedGame === "offline-logic" ? "Lógica de viaje" : selectedGame === "pocket-arcade" ? "Pocket Arcade" : selectedGame === "mini-2048" ? "2048" : selectedGame === "memory-match" ? "Memoria exprés" : selectedGame === "word-of-day" ? "Palabra del día" : selectedGame === "dodge-runner" ? "Dodge Runner" : GAMES.find((game) => game.id === selectedGame)?.title || "Juego"}
            src={`${import.meta.env.BASE_URL}airplane-games/${selectedGame}/index.html`}
            allow="autoplay; fullscreen; gamepad"
            allowFullScreen
          />
          {selectedGame === "carry-on" && showPlayingPreview && (
            <aside className="airplane-playing-preview" aria-label="Captura real de Snake Pixel Run">
              <img src={`${import.meta.env.BASE_URL}airplane-games/previews/cloud-snake_juego4_(Snake_pixel_run).jpeg`} alt="Captura real de Snake Pixel Run" />
              <div className="airplane-playing-preview-caption">SNAKE PIXEL RUN · CAPTURA DEL JUEGO</div>
              <button type="button" className="airplane-playing-preview-close" aria-label="Ocultar captura" onClick={() => setShowPlayingPreview(false)}>×</button>
            </aside>
          )}
          <button type="button" className="airplane-game-back" onClick={() => { setSelectedGame(null); setShowPlayingPreview(true); }}><ArrowLeft size={17} /> Volver a juegos</button>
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
