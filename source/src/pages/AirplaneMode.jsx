import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export default function AirplaneMode() {
  const navigate = useNavigate();
  const [confirmExit, setConfirmExit] = useState(false);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape" || event.key === "Backspace") {
        event.preventDefault();
        navigate("/profile");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  return (
    <main className="airplane-calm-screen" aria-label="Modo avión">
      <style>{`
        .airplane-exit-button { position: absolute; z-index: 4; top: max(20px, env(safe-area-inset-top)); left: max(18px, env(safe-area-inset-left)); display: grid; place-items: center; width: 44px; height: 44px; border: 1px solid rgba(180,232,208,.25); border-radius: 999px; color: #b4e8d0; background: rgba(255,255,255,.04); cursor: pointer; }\n        .airplane-exit-overlay { position: absolute; z-index: 5; inset: 0; display: grid; place-items: center; padding: 24px; background: rgba(3,14,12,.72); backdrop-filter: blur(12px); }\n        .airplane-exit-dialog { width: min(100%, 360px); padding: 26px; border: 1px solid rgba(180,232,208,.22); border-radius: 24px; background: #102b25; color: #f7f4ee; text-align: center; box-shadow: 0 20px 70px rgba(0,0,0,.3); }\n        .airplane-exit-actions { display: flex; justify-content: center; gap: 12px; margin-top: 24px; }\n        .airplane-exit-actions button { padding: 10px 22px; border-radius: 999px; cursor: pointer; font-weight: 500; }\n        .airplane-exit-cancel { background: #21483d; color: #f7f4ee; }\n        .airplane-exit-confirm { background: #62d6a1; color: #071d19; }\n        .airplane-calm-screen {
          position: fixed; inset: 0; z-index: 9999; overflow: hidden;
          width: 100vw; height: 100dvh; background: #071d19;
          display: grid; place-items: center; isolation: isolate;
        }
        .airplane-calm-title {
          position: relative; z-index: 2; color: #62d6a1;
          font-family: inherit; font-size: clamp(2.6rem, 8vw, 5.4rem);
          font-weight: 500; letter-spacing: -.055em;
          text-shadow: 0 0 32px rgba(76, 222, 157, .16);
          animation: airplane-float 7s ease-in-out infinite;
          user-select: none;
        }
        .airplane-waves { position: absolute; inset: 0; width: 100%; height: 100%; opacity: .8; }
        .airplane-wave {
          fill: none; stroke: #5bc99a; stroke-width: 1.15;
          stroke-linecap: round; opacity: .24;
          animation: airplane-drift 19s ease-in-out infinite alternate;
          vector-effect: non-scaling-stroke;
        }
        .airplane-wave:nth-child(2n) { stroke: #b4e8d0; opacity: .14; animation-duration: 25s; animation-direction: alternate-reverse; }
        .airplane-wave:nth-child(3n) { opacity: .1; animation-duration: 31s; }
        @keyframes airplane-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-13px); } }
        @keyframes airplane-drift { from { transform: translate3d(-1.5%, -1%, 0) scale(1); } to { transform: translate3d(1.5%, 1%, 0) scale(1.04); } }
        @media (prefers-reduced-motion: reduce) { .airplane-wave, .airplane-calm-title { animation: none; } }
      `}</style>
      <button type="button" className="airplane-exit-button" onClick={() => setConfirmExit(true)} aria-label="Salir del modo avión" title="Salir"><ArrowLeft size={22} /></button>\n      <svg className="airplane-waves" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path className="airplane-wave" d="M-120 210 C 150 40, 260 400, 520 230 S 900 60, 1130 250 S 1400 420, 1570 190" />
        <path className="airplane-wave" d="M-100 270 C 160 100, 300 460, 560 290 S 900 120, 1150 310 S 1400 480, 1580 250" />
        <path className="airplane-wave" d="M-120 340 C 160 170, 300 530, 570 360 S 930 190, 1170 380 S 1400 550, 1580 320" />
        <path className="airplane-wave" d="M-100 520 C 180 350, 300 710, 580 540 S 930 370, 1160 560 S 1400 730, 1580 500" />
        <path className="airplane-wave" d="M-120 590 C 160 420, 310 780, 570 610 S 920 440, 1170 630 S 1400 800, 1580 570" />
        <path className="airplane-wave" d="M-120 660 C 160 490, 300 850, 580 680 S 930 510, 1170 700 S 1400 870, 1580 640" />
        <path className="airplane-wave" d="M-100 80 C 180 260, 350 -80, 600 100 S 950 300, 1180 110 S 1400 -30, 1580 130" />
        <path className="airplane-wave" d="M-100 140 C 180 320, 350 -20, 600 160 S 950 360, 1180 170 S 1400 30, 1580 190" />
      </svg>
      <h1 className="airplane-calm-title">Modo avión</h1>\n      {confirmExit && (\n        <div className="airplane-exit-overlay" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setConfirmExit(false); }}>\n          <section className="airplane-exit-dialog" role="alertdialog" aria-modal="true" aria-labelledby="airplane-exit-title">\n            <h2 id="airplane-exit-title" className="text-xl font-medium">¿Seguro que quieres salir del modo avión?</h2>\n            <div className="airplane-exit-actions">\n              <button type="button" className="airplane-exit-cancel" onClick={() => setConfirmExit(false)}>No</button>\n              <button type="button" className="airplane-exit-confirm" onClick={() => navigate("/profile")}>Sí</button>\n            </div>\n          </section>\n        </div>\n      )}
    </main>
  );
}
