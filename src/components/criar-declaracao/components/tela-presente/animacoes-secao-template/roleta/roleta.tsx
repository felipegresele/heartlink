import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { RetrospectiveData } from "../../../../../../schema/retrospectiva";
import { FaRedo, FaTimes } from "react-icons/fa";

// Mantido exportado por compatibilidade com o restante da aplicação.
export const WHEEL_COLORS = [
  "#FF6B9D", "#FF8E53", "#FFC857", "#A8E6CF",
  "#88D8B0", "#6EC6FF", "#B39DDB", "#F48FB1",
  "#FFCC80", "#80DEEA",
];

/* Paleta do redesign */
const RED = "#D61F26";
const CREAM = "#F8F6F3";
const BURGUNDY = "#7A0A12"; // terceira cor, só quando o número de fatias é ímpar
const DARK = "#1A0507"; // destaque: ponteiro, botões e fatia sorteada

/* Geometria do SVG (viewBox 320 x 320) */
const CX = 160;
const CY = 160;
const R = 158;
const HUB_R = 11;
const TEXT_SPAN = 100; // espaço útil do texto ao longo do raio

/*
 * Curva do giro: arranque com peso, aceleração no meio e freada longa.
 * A duração (3.6s) continua sincronizada com o setTimeout de 3600ms.
 */
const SPIN_EASE: [number, number, number, number] = [0.32, 0, 0.08, 1];

export function WheelView({ items }: { items: RetrospectiveData["wheel"] }) {
  const [anguloAtual, setAnguloAtual] = useState(0);
  const [girando, setGirando] = useState(false);
  const [vencedor, setVencedor] = useState<string | null>(null);
  // Apenas visual: qual fatia destacar. Não participa da regra de sorteio.
  const [indiceVencedor, setIndiceVencedor] = useState<number | null>(null);

  // Apenas visual: controla a abertura do modal de resultado.
  const [mostrarModal, setMostrarModal] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fecharRef = useRef<HTMLButtonElement | null>(null);
  const reduceMotion = useReducedMotion();
  const tituloId = useId();

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const modalAberto = vencedor !== null && mostrarModal;

  // Esc fecha o modal; foco vai para o botão de fechar ao abrir.
  useEffect(() => {
    if (!modalAberto) return;
    fecharRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMostrarModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalAberto]);

  if (!items.length) return null;

  function girar() {
    if (items.length < 2 || girando) return;

    setGirando(true);
    setVencedor(null);
    setIndiceVencedor(null);
    setMostrarModal(false);

    const totalAngulo = anguloAtual + 5 * 360 + Math.random() * 360;

    setAnguloAtual(totalAngulo);

    timerRef.current = setTimeout(() => {
      const final = totalAngulo % 360;
      const fatia = 360 / items.length;

      // Regra original de seleção, mantida integralmente.
      const idx = Math.floor(((360 - final) % 360) / fatia) % items.length;

      setVencedor(items[idx].texto);
      setIndiceVencedor(idx);
      setMostrarModal(true);
      setGirando(false);
    }, 3600);
  }

  const n = items.length;
  const fatia = (2 * Math.PI) / n;
  const podeGirar = !girando && n >= 2;
  const baseFont = n <= 6 ? 15 : n <= 10 ? 13 : 11;
  const MIN_FONT = 8.5;
  const maxChars = Math.floor(TEXT_SPAN / (MIN_FONT * 0.66));

  return (
    <div className="relative -mx-4 -mb-4 flex min-h-[calc(100%+1rem)] flex-col overflow-hidden text-white">
      {/* Título */}
      <div className="relative z-10 px-6 pt-8 text-left">
        <h1 className="text-[clamp(28px,8.5vw,40px)] font-black uppercase leading-[1.02] tracking-tight">
          O que vamos
          <br />
          fazer juntos?
        </h1>
        <p className="mt-2 text-sm font-semibold text-white/80">
          Retrospectiva · {n} {n === 1 ? "dinâmica" : "dinâmicas"} na roleta
        </p>
        <div className="mt-3 min-h-[32px]">
          {/* Atalho para rever o resultado depois de fechar o modal */}
          {vencedor && !girando && !mostrarModal && (
          <button
            type="button"
            onClick={() => setMostrarModal(true)}
            className="max-w-full truncate rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white outline-none transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/70"
          >
            Sorteado: {vencedor}
          </button>
        )}

          {!vencedor && !girando && (
          <p className="text-center text-xs font-medium text-white/70">
            {n < 2
              ? "Adicione pelo menos duas opções para sortear."
              : "Um clique. Uma escolha. Uma nova experiência."}
          </p>
        )}
        </div>
      </div>

      {/* Espaçador flexível: ocupa a altura que sobrar e abriga o "?" */}
      <div className="relative min-h-[110px] flex-1" aria-hidden="true">
        <motion.div
          className="pointer-events-none absolute inset-x-0 bottom-0 flex select-none justify-center text-[clamp(110px,34vw,160px)] font-black leading-[0.8]"
          style={{ color: "rgba(40,0,2,0.38)" }}
          animate={
            reduceMotion
              ? { y: 0 }
              : girando
                ? { y: [0, -8, 0], rotate: [-3, 3, -3] }
                : { y: 0, rotate: 0 }
          }
          transition={
            girando
              ? { duration: 0.9, repeat: Infinity, ease: "easeInOut" }
              : { duration: 0.4 }
          }
        >
          ?
        </motion.div>
      </div>

      {/* Roleta cortada na base + ponteiro */}
      <div className="relative z-10">
        {/* Ponteiro amarelo */}
        <motion.div
          aria-hidden="true"
          className="absolute left-1/2 top-[-6px] z-30 -ml-[17px]"
          style={{
            transformOrigin: "50% 15%",
            filter: "drop-shadow(0 3px 3px rgba(0,0,0,0.45))",
          }}
          animate={
            reduceMotion
              ? { rotate: 0 }
              : girando
                ? { rotate: [0, -10, 0] }
                : vencedor
                  ? { rotate: [0, 7, -3, 0], scale: [1, 1.15, 1] }
                  : { rotate: 0 }
          }
          transition={
            girando
              ? { duration: 0.18, repeat: Infinity, ease: "easeOut" }
              : { duration: 0.55, ease: "easeOut" }
          }
        >
          <svg width="34" height="30" viewBox="0 0 34 30" fill="none">
            <path d="M1 1 H33 L17 29 Z" fill={DARK} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
        </motion.div>

        {/* Janela: mostra só a metade superior da roleta */}
        <div className="relative w-full overflow-hidden" style={{ aspectRatio: "100 / 84" }}>
          <div className="absolute left-1/2 top-0 aspect-square w-[125%] -translate-x-1/2">
            <motion.svg
              viewBox="0 0 320 320"
              className="h-full w-full"
              role="img"
              aria-label={`Roleta com ${n} opções`}
              animate={{ rotate: anguloAtual }}
              transition={{ duration: 3.6, ease: SPIN_EASE }}
            >
              {items.map((item, i) => {
                const startAngle = i * fatia - Math.PI / 2;
                const endAngle = startAngle + fatia;

                const x1 = CX + R * Math.cos(startAngle);
                const y1 = CY + R * Math.sin(startAngle);
                const x2 = CX + R * Math.cos(endAngle);
                const y2 = CY + R * Math.sin(endAngle);

                const largeArc = fatia > Math.PI ? 1 : 0;
                const midAngle = startAngle + fatia / 2;
                const midDeg = (midAngle * 180) / Math.PI;

                const d = `M${CX},${CY} L${x1},${y1} A${R},${R},0,${largeArc},1,${x2},${y2} Z`;

                // Alterna vermelho/creme; com número ímpar a última fatia usa a 3ª cor.
                const isWinner = indiceVencedor === i;
                const dimmed = indiceVencedor !== null && !isWinner;
                const ultimaImpar = n % 2 === 1 && i === n - 1;
                const onRed = ultimaImpar || i % 2 === 0;
                const fill = isWinner
                  ? DARK
                  : ultimaImpar
                    ? BURGUNDY
                    : i % 2 === 0
                      ? RED
                      : CREAM;
                const textColor = isWinner ? "#ffffff" : onRed ? "#ffffff" : RED;

                // Texto radial, sempre de pé: no lado esquerdo inverte o sentido.
                const normalized = ((midDeg % 360) + 360) % 360;
                const flip = normalized > 90 && normalized < 270;
                const textR = 90;
                const tx = CX + textR * Math.cos(midAngle);
                const ty = CY + textR * Math.sin(midAngle);
                const textRotation = flip ? midDeg + 180 : midDeg;

                const raw = item.texto.toUpperCase();
                const label =
                  raw.length > maxChars
                    ? raw.slice(0, maxChars - 1).trimEnd() + "…"
                    : raw;
                // Encolhe o texto para caber, em vez de cortar cedo demais.
                const fontSize = Math.max(
                  MIN_FONT,
                  Math.min(baseFont, TEXT_SPAN / (label.length * 0.66))
                );

                return (
                  <g key={item.id}>
                    <path
                      d={d}
                      fill={fill}
                      stroke={fill}
                      strokeWidth="0.6"
                      strokeLinejoin="round"
                      style={{ transition: "fill 400ms ease" }}
                    />
                    <text
                      x={tx}
                      y={ty}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={textColor}
                      fontSize={fontSize}
                      fontWeight="800"
                      letterSpacing="0.4"
                      transform={`rotate(${textRotation}, ${tx}, ${ty})`}
                      style={{
                        pointerEvents: "none",
                        userSelect: "none",
                        opacity: dimmed ? 0.75 : 1,
                        transition: "opacity 400ms ease",
                      }}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Cubo central */}
              <circle cx={CX} cy={CY} r={HUB_R} fill="#111111" stroke="#ffffff" strokeWidth="2.5" />
            </motion.svg>
          </div>
        </div>

        {/* Botão sobre a base da roleta */}
        <div className="absolute inset-x-0 bottom-4 z-40 flex justify-center px-6">
          <motion.button
          type="button"
          onClick={girar}
          disabled={girando || n < 2}
          aria-busy={girando}
          whileHover={podeGirar ? { y: -2 } : {}}
          whileTap={podeGirar ? { y: 4, scale: 0.98 } : {}}
          className="relative flex min-h-[56px] w-[min(100%,20rem)] items-center justify-center gap-3 overflow-hidden rounded-full px-8 py-4 text-sm font-black uppercase tracking-wide outline-none transition-colors duration-300 focus-visible:ring-4 focus-visible:ring-white/70 disabled:cursor-not-allowed"
          style={
            podeGirar
              ? {
                  background: DARK,
                  color: "#ffffff",
                  boxShadow: "0 5px 0 #000000, 0 12px 24px rgba(0,0,0,0.35)",
                }
              : {
                  background: "rgba(255,255,255,0.14)",
                  color: "rgba(255,255,255,0.65)",
                  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.18)",
                }
          }
        >
          {/* Progresso do giro (mesma duração da animação) */}
          {girando && (
            <motion.span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-[4px] w-full origin-left bg-white/70"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 3.6, ease: "linear" }}
            />
          )}

          <motion.span
            aria-hidden="true"
            className="relative"
            animate={girando && !reduceMotion ? { rotate: 360 } : { rotate: 0 }}
            transition={
              girando && !reduceMotion
                ? { repeat: Infinity, duration: 1, ease: "linear" }
                : { duration: 0.3 }
            }
          >
            <FaRedo size={15} />
          </motion.span>

          <span className="relative">
            {girando ? "Sorteando…" : "Girar a Roleta"}
          </span>
        </motion.button>
        </div>
      </div>

      {/* Modal de resultado */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {modalAberto && (
              <motion.div
                key="resultado-roleta"
                role="dialog"
                aria-modal="true"
                aria-labelledby={tituloId}
                className="fixed inset-0 z-[80] flex items-center justify-center overflow-hidden px-5"
                style={{
                  background: "rgba(40,0,2,0.74)",
                  backdropFilter: "blur(6px)",
                  WebkitBackdropFilter: "blur(6px)",
                }}
                initial={{ opacity: 0 }}
                // Pequeno atraso para ver o ponteiro parar na fatia antes da revelação.
                animate={{ opacity: 1, transition: { duration: 0.3, delay: reduceMotion ? 0 : 0.7 } }}
                exit={{ opacity: 0, transition: { duration: 0.2 } }}
                onClick={() => setMostrarModal(false)}
              >
                {/* Raios de luz girando devagar atrás do cartão */}
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 h-[130vmax] w-[130vmax] -ml-[65vmax] -mt-[65vmax]"
                  style={{
                    background:
                      "repeating-conic-gradient(from 0deg, rgba(255,255,255,0.12) 0deg 9deg, transparent 9deg 18deg)",
                    WebkitMaskImage: "radial-gradient(circle, #000 0%, transparent 42%)",
                    maskImage: "radial-gradient(circle, #000 0%, transparent 42%)",
                  }}
                  animate={reduceMotion ? { rotate: 0 } : { rotate: 360 }}
                  transition={{ duration: 60, repeat: Infinity, ease: "linear" }}
                />

                <motion.div
                  className="relative w-full max-w-sm"
                  initial={{ opacity: 0, y: 32, scale: 0.82 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    transition: {
                      type: "spring",
                      stiffness: 300,
                      damping: 22,
                      delay: reduceMotion ? 0 : 0.7,
                    },
                  }}
                  exit={{ opacity: 0, y: 12, scale: 0.96, transition: { duration: 0.2 } }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Selo */}
                  <motion.span
                    className="absolute -top-3 left-5 z-10 rounded-md px-3 py-1 text-[11px] font-black uppercase tracking-wider shadow-[0_3px_0_rgba(0,0,0,0.25)]"
                    style={{ background: RED, color: "#ffffff", border: `2px solid ${CREAM}` }}
                    initial={reduceMotion ? false : { rotate: -12, scale: 0 }}
                    animate={{ rotate: -4, scale: 1 }}
                    transition={{ type: "spring", stiffness: 420, damping: 14, delay: reduceMotion ? 0 : 1 }}
                  >
                    Sorteado!
                  </motion.span>

                  <div
                    className="overflow-hidden rounded-3xl px-6 pb-6 pt-9 text-left"
                    style={{ background: CREAM, boxShadow: "0 24px 60px rgba(0,0,0,0.5)" }}
                  >
                    <button
                      ref={fecharRef}
                      type="button"
                      onClick={() => setMostrarModal(false)}
                      aria-label="Fechar resultado"
                      className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-neutral-500 outline-none transition-colors hover:bg-black/5 hover:text-neutral-800 focus-visible:ring-2 focus-visible:ring-red-500"
                    >
                      <FaTimes size={16} />
                    </button>

                    <p
                      id={tituloId}
                      className="break-words text-[clamp(26px,8vw,36px)] font-black uppercase leading-[1.05] tracking-tight"
                      style={{ color: RED }}
                    >
                      {vencedor}
                    </p>
                    <p className="mt-2 text-sm font-medium text-neutral-600">
                      Essa é a nossa próxima dinâmica. Vamos juntos?
                    </p>

                    <button
                      type="button"
                      onClick={() => setMostrarModal(false)}
                      className="mt-5 min-h-[50px] w-full rounded-full text-sm font-black uppercase tracking-wide outline-none transition-transform active:translate-y-1 focus-visible:ring-4 focus-visible:ring-red-300"
                      style={{
                        background: DARK,
                        color: "#ffffff",
                        boxShadow: "0 5px 0 #000000",
                      }}
                    >
                      Fechar
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}