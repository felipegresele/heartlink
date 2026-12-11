import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { RetrospectiveData } from "../../../../../../schema/retrospectiva";
import {
  motion,
  AnimatePresence,
  animate,
  useMotionValue,
  useTransform,
} from "framer-motion";
import type { PanInfo, Variants } from "framer-motion";
import {
  FiChevronLeft,
  FiChevronRight,
  FiClock,
  FiX,
  FiZoomIn,
} from "react-icons/fi";
import { FaHeart } from "react-icons/fa6";

// ════════════════════════════════════════════════════════════════════════════
// CONFIGURAÇÃO VISUAL (ajuste aqui sem mexer no resto do código)
// ════════════════════════════════════════════════════════════════════════════

/** Frase que aparece embaixo do carrossel no último momento. Deixe "" para remover. */
const END_TEXT = "e a nossa história continua…";

/** Corações decorativos flutuando suavemente ao fundo. */
const AMBIENT_HEARTS = true;

const COLORS = {
  title: "#ff4d88", // título (mês/ano) e coração do Polaroid
  endText: "rgba(255,255,255,0.8)",
  ambient: "rgba(255,130,175,0.35)",
  controlBg: "rgba(255,255,255,0.2)", // botões anterior/próximo
  controlFg: "#ffffff",
  dotOn: "#ffffff",
  dotOff: "rgba(255,255,255,0.4)",
  // fitas adesivas (washi tape) no topo do Polaroid
  tapes: ["#ffc2d6", "#ffe6a8", "#c8ecd9"],
};

// Inclinação de cada Polaroid em graus
const ROTATIONS = [-3, 2.5, -2, 3, -1.5, 2];

// Linha do tempo da animação de abertura (segundos, a partir da montagem)
const INTRO = {
  spreadDelay: 0.55, // monte parado antes de abrir
  spreadDuration: 1.1, // monte -> órbita
  orbitHold: 0.9, // tempo girando em órbita antes da 1ª foto sair
  flightDuration: 1.0, // duração do voo de cada foto
  maxStagger: 0.18, // intervalo máximo entre uma foto e a próxima
  maxFlightSpan: 1.6, // limite do intervalo total (muitas fotos)
  angularSpeed: 2.4, // rad/s da órbita
  get launch() {
    return this.spreadDelay + this.spreadDuration + this.orbitHold;
  },
};

// NOVO ─ Prelúdio: carrossel no escuro + flash + saída/volta (segundos)
const PRELUDE = {
  fadeIn: 0.7, // Polaroids escuras surgindo
  darkHold: 1.0, // tempo parado no escuro antes do flash
  flash1: 0.55, // flash: acende tudo
  litHold: 0.35, // tempo aceso depois do pico do flash, antes de sair
  exitDur: 0.75, // carrossel saindo pela esquerda
  gap: 0.15, // pausa com a tela vazia
  returnDur: 0.95, // monte de fotos entrando pela direita
  exitFade: 0.35, // dissolve da camada do prelúdio quando a animação original assume
  darkBrightness: 0.06, // 0 = preto total; quanto menor, mais escuro
};

// NOVO ─ Polaroids "espiando" atrás da principal (efeito carrossel).
// dx = deslocamento lateral (fração da largura), r = inclinação, s = escala.
const DECK = [
  { side: 1, dx: 0.1, r: 4, s: 0.96 },
  { side: -1, dx: 0.1, r: -4, s: 0.96 },
  { side: 1, dx: 0.18, r: 8, s: 0.93 },
  { side: -1, dx: 0.18, r: -8, s: 0.93 },
] as const;

/**
 * Espessura extra do título (mês/ano), em px. Funciona mesmo se a fonte não tiver
 * o peso 900 carregado. 0 = sem reforço; 1 = mais grosso; 2 = bem grosso.
 */
const TITLE_THICKNESS = 1.6;

/** Largura do Polaroid grande do carrossel */
const SLOT_WIDTH = "min(76vw, 290px)";

const POLAROID_BOX = "relative bg-white p-3 pb-5 shadow-2xl";

const AMBIENT_POSITIONS = [
  { side: "left", top: "6%", size: 12, delay: 0 },
  { side: "right", top: "20%", size: 10, delay: 1.2 },
  { side: "left", top: "42%", size: 9, delay: 2.1 },
  { side: "right", top: "58%", size: 13, delay: 0.6 },
  { side: "left", top: "78%", size: 11, delay: 1.7 },
  { side: "right", top: "92%", size: 9, delay: 2.6 },
] as const;

type TimelineItem = RetrospectiveData["timeline"][0];
type Phase = "prelude" | "intro" | "assemble" | "done"; // NOVO: "prelude"

type Geo = { cx: number; cy: number; rx: number; ry: number };
type Target = { cx: number; cy: number; w: number };

// ════════════════════════════════════════════════════════════════════════════
// UTILITÁRIOS
// ════════════════════════════════════════════════════════════════════════════

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Encontra o container que realmente rola (no seu caso, o `overflow-y-auto` do modal). */
function getScrollParent(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null;
  while (node) {
    const overflowY = getComputedStyle(node).overflowY;
    if (
      overflowY === "auto" ||
      overflowY === "scroll" ||
      overflowY === "overlay"
    ) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

/** Parâmetros da órbita de cada foto (determinísticos, sem Math.random). */
function buildOrbit(i: number, n: number) {
  const rings = n > 10 ? 2 : 1; // com muitas fotos, usa dois anéis
  const ring = i % rings;
  const idxInRing = Math.floor(i / rings);
  const ringCount = Math.ceil((n - ring) / rings);

  return {
    angle0:
      (idxInRing / ringCount) * Math.PI * 2 -
      Math.PI / 2 +
      (ring * Math.PI) / ringCount,
    k: ring === 0 ? 1 : 0.58, // raio relativo do anel
    dir: ring === 0 ? 1 : -0.75, // anel interno gira ao contrário, mais devagar
    heapRot: ((i * 47) % 41) - 20, // inclinação no monte
    jx: (((i * 37) % 11) - 5) * 1.6, // deslocamento no monte
    jy: (((i * 53) % 9) - 4) * 1.6,
    cardW: n <= 6 ? 112 : n <= 12 ? 96 : 78, // largura da foto enquanto orbita (px)
  };
}

type Orbit = ReturnType<typeof buildOrbit>;

// ════════════════════════════════════════════════════════════════════════════
// POLAROID
// ════════════════════════════════════════════════════════════════════════════

/** Conteúdo do Polaroid: foto grande + descrição manuscrita embaixo.
 *  Usado pelo slide real E pela foto voadora da abertura (mesma aparência e tamanho).
 *  O pai precisa ter `relative`. */
function PolaroidContent({
  item,
  variant,
  onZoom,
}: {
  item: TimelineItem;
  variant: number;
  onZoom?: () => void;
}) {
  return (
    <>
      {/* Fita adesiva */}
      <span
        aria-hidden
        className="absolute left-1/2 block h-5 w-16 rounded-[2px]"
        style={{
          top: -11,
          background: COLORS.tapes[variant % COLORS.tapes.length],
          opacity: 0.9,
          boxShadow: "0 1px 2px rgba(0,0,0,0.15)",
          transform: `translateX(-50%) rotate(${variant % 2 ? 4 : -4}deg)`,
          zIndex: 1,
        }}
      />

      {item.imagem ? (
        <div
          className={`relative ${onZoom ? "cursor-zoom-in" : ""}`}
          onClick={onZoom}
          role={onZoom ? "button" : undefined}
          tabIndex={onZoom ? 0 : undefined}
          aria-label={onZoom ? `Ampliar foto: ${item.titulo}` : undefined}
          onKeyDown={
            onZoom
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onZoom();
                  }
                }
              : undefined
          }
        >
          <img
            src={item.imagem}
            alt={item.titulo}
            className="block w-full object-cover"
            style={{ aspectRatio: "1 / 1" }}
            draggable={false}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm"
          >
            <FiZoomIn size={16} />
          </span>
        </div>
      ) : (
        // Momento sem foto: bloco rosa com coração no lugar da imagem
        <div
          className="flex w-full items-center justify-center"
          style={{
            aspectRatio: "1 / 1",
            background: "linear-gradient(145deg, #ffb3cf, #ff6fa3)",
          }}
        >
          <FaHeart size={44} color="#ffffff" />
        </div>
      )}

      {/* Descrição manuscrita (altura mínima evita o carrossel "pular" entre slides) */}
      <div className="mt-4 px-1 text-center" style={{ minHeight: 64 }}>
        {item.descricao && (
          <p
            className="leading-snug text-gray-700"
            style={{
              fontFamily: "'Caveat', cursive",
              fontSize: 22,
              fontWeight: 700,
            }}
          >
            {item.descricao}
          </p>
        )}
      </div>
    </>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// NOVO ─ POLAROIDS ESPIANDO ATRÁS DA PRINCIPAL
// ════════════════════════════════════════════════════════════════════════════

/** Desenha as Polaroids de trás, com o mesmo tamanho da principal, deslocadas para
 *  os lados. Só as bordas aparecem (a principal cobre o resto).
 *  O pai precisa ter `relative` e o mesmo tamanho do Polaroid principal.
 *  Deve vir ANTES da Polaroid principal no DOM, para ficar atrás dela. */
function PeekDeck({
  others,
  startVariant = 1,
}: {
  others: TimelineItem[];
  startVariant?: number;
}) {
  const cards = DECK.slice(0, others.length);
  // As mais distantes são pintadas primeiro (ficam mais ao fundo)
  return (
    <>
      {cards
        .map((d, k) => ({ d, k, item: others[k] }))
        .reverse()
        .map(({ d, k, item }) => (
          <div
            key={String(item.id)}
            aria-hidden
            className={`${POLAROID_BOX} pointer-events-none`}
            style={{
              position: "absolute",
              inset: 0,
              transform: `translateX(${d.side * d.dx * 100}%) rotate(${d.r}deg) scale(${d.s})`,
              transformOrigin: "50% 60%",
            }}
          >
            <PolaroidContent item={item} variant={startVariant + k} />
          </div>
        ))}
    </>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// NOVO ─ PRELÚDIO: CARROSSEL NO ESCURO + FLASH + SAÍDA/VOLTA
// ════════════════════════════════════════════════════════════════════════════

/**
 * Camada temporária inicial:
 *  1. o carrossel (Polaroid principal + as de trás) aparece escuro;
 *  2. um flash acende tudo;
 *  3. o carrossel sai da tela pela esquerda;
 *  4. o monte de fotos (mesma pose do início da animação original) volta pela
 *     direita até o centro;
 *  5. a animação original assume exatamente nessa posição.
 * O overlay branco do flash vive no TimelineView (valor `flash`).
 */
function FlashPrelude({
  items,
  target,
  geo,
  flash,
  onDone,
}: {
  items: RetrospectiveData["timeline"];
  target: React.MutableRefObject<Target>;
  geo: React.MutableRefObject<Geo>;
  flash: ReturnType<typeof useMotionValue<number>>;
  onDone: () => void;
}) {
  // Snapshot da medição feita antes da primeira pintura
  const snap = useRef({
    cx: target.current.cx,
    cy: target.current.cy,
    w: target.current.w,
    hx: geo.current.cx, // centro do monte (igual ao da animação original)
    hy: geo.current.cy,
    rootW: geo.current.cx * 2,
  });
  const { cx, cy, w, hx, hy, rootW } = snap.current;

  const [lit, setLit] = useState(false);
  const [mode, setMode] = useState<"deck" | "heap">("deck");
  const shift = useMotionValue(0); // deslocamento horizontal do grupo inteiro

  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const others = useMemo(() => items.slice(1, 1 + DECK.length), [items]);

  // Mesmos parâmetros do monte da animação original (spread = 0)
  const heap = useMemo(() => {
    const entries = items.filter((i) => Boolean(i.imagem));
    return entries.map((item, order) => ({
      item,
      order,
      count: entries.length,
      idx: items.indexOf(item),
      orbit: buildOrbit(order, entries.length),
    }));
  }, [items]);

  useEffect(() => {
    const timers: number[] = [];
    const anims: ReturnType<typeof animate>[] = [];

    flash.set(0);
    shift.set(0);

    // 1) Flash: sobe rápido, desce devagar; no pico, acende o carrossel
    const t1 = PRELUDE.darkHold;
    const peak = PRELUDE.flash1 * 0.22;
    timers.push(
      window.setTimeout(() => {
        anims.push(
          animate(flash, [0, 0.9, 0], {
            duration: PRELUDE.flash1,
            times: [0, 0.22, 1],
            ease: "easeOut",
          }),
        );
      }, t1 * 1000),
    );
    timers.push(window.setTimeout(() => setLit(true), (t1 + peak) * 1000));

    // 2) Carrossel sai pela esquerda
    const t2 = t1 + peak + PRELUDE.litHold;
    timers.push(
      window.setTimeout(() => {
        anims.push(
          animate(shift, -(cx + w * 2), {
            duration: PRELUDE.exitDur,
            ease: [0.6, 0, 0.9, 0.5],
          }),
        );
      }, t2 * 1000),
    );

    // 3) Monte de fotos volta pela direita até o centro
    const t3 = t2 + PRELUDE.exitDur + PRELUDE.gap;
    timers.push(
      window.setTimeout(() => {
        shift.set(rootW - hx + 200);
        setMode("heap");
        anims.push(
          animate(shift, 0, {
            duration: PRELUDE.returnDur,
            ease: [0.22, 1, 0.36, 1],
          }),
        );
      }, t3 * 1000),
    );

    // 4) Chegou: a animação original assume exatamente nessa posição
    timers.push(
      window.setTimeout(
        () => onDoneRef.current(),
        (t3 + PRELUDE.returnDur) * 1000,
      ),
    );

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      anims.forEach((a) => a.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <motion.div
      className="absolute inset-0 pointer-events-none"
      style={{ zIndex: 20, overflow: "hidden" }}
      aria-hidden
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: PRELUDE.fadeIn } }}
      exit={{ opacity: 0, transition: { duration: PRELUDE.exitFade } }}
    >
      <motion.div className="absolute inset-0" style={{ x: shift }}>
        {mode === "deck" ? (
          <div
            className="absolute"
            style={{
              left: cx,
              top: cy,
              width: w,
              transform: "translate(-50%, -50%)",
              filter: lit ? "none" : `brightness(${PRELUDE.darkBrightness})`,
              transition: "filter 0.15s ease-out",
            }}
          >
            <PeekDeck others={others} />
            <div
              className={POLAROID_BOX}
              style={{ transform: `rotate(${ROTATIONS[0]}deg)` }}
            >
              <PolaroidContent item={items[0]} variant={0} />
            </div>
          </div>
        ) : (
          heap.map(({ item, order, count, idx, orbit }) => (
            <motion.div
              key={String(item.id)}
              className="absolute left-0 top-0"
              style={{
                x: hx + orbit.jx,
                y: hy + orbit.jy,
                rotate: orbit.heapRot,
                scale: (orbit.cardW / Math.max(w, 1)) * 0.72,
                zIndex: count - order,
              }}
            >
              <div style={{ width: w, transform: "translate(-50%, -50%)" }}>
                <div className={POLAROID_BOX}>
                  <PolaroidContent item={item} variant={idx} />
                </div>
              </div>
            </motion.div>
          ))
        )}
      </motion.div>
    </motion.div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// FOTO VOADORA (camada temporária da abertura)
// ════════════════════════════════════════════════════════════════════════════

/**
 * Cada foto voadora é posicionada por 3 valores:
 *  - theta  : ângulo global da órbita (compartilhado)
 *  - spread : 0 = monte no centro, 1 = órbita aberta (compartilhado)
 *  - p      : 0 = na órbita, 1 = no slot do carrossel (individual)
 *
 * posição = lerp(posição na órbita, posição do slot, p)
 *
 * Todas as fotos voam para o MESMO ponto (o Polaroid central). As que não são
 * a primeira somem ao chegar, formando um "baralho"; a primeira foto chega por
 * último, por cima, e vira o slide real.
 */
function GhostPhoto({
  item,
  order,
  zIndex,
  variant,
  orbit,
  rotation,
  fadeOnArrival,
  theta,
  spread,
  geo,
  target,
  launched,
  flightDelay,
  onLanded,
}: {
  item: TimelineItem;
  order: number;
  zIndex: number;
  variant: number;
  orbit: Orbit;
  rotation: number;
  fadeOnArrival: boolean;
  theta: ReturnType<typeof useMotionValue<number>>;
  spread: ReturnType<typeof useMotionValue<number>>;
  geo: React.MutableRefObject<Geo>;
  target: React.MutableRefObject<Target>;
  launched: boolean;
  flightDelay: number;
  onLanded: (key: string) => void;
}) {
  const key = String(item.id);
  const p = useMotionValue(0);
  const onLandedRef = useRef(onLanded);
  onLandedRef.current = onLanded;

  const pose = (t: number, s: number, f: number) => {
    const g = geo.current;
    const tg = target.current;
    const a = orbit.angle0 + orbit.dir * t;

    const ox = g.cx + s * g.rx * orbit.k * Math.cos(a) + (1 - s) * orbit.jx;
    const oy = g.cy + s * g.ry * orbit.k * Math.sin(a) + (1 - s) * orbit.jy;
    const orot = lerp(orbit.heapRot, rotation * 2 + 7 * Math.sin(a), s);
    // escala = largura desejada na órbita / largura real do Polaroid
    const oscale = (orbit.cardW / Math.max(tg.w, 1)) * (0.72 + 0.28 * s);

    return {
      x: lerp(ox, tg.cx, f),
      y: lerp(oy, tg.cy, f),
      r: lerp(orot, rotation, f),
      s: lerp(oscale, 1, f),
    };
  };

  const x = useTransform(
    [theta, spread, p],
    (v: number[]) => pose(v[0], v[1], v[2]).x,
  );
  const y = useTransform(
    [theta, spread, p],
    (v: number[]) => pose(v[0], v[1], v[2]).y,
  );
  const rotate = useTransform(
    [theta, spread, p],
    (v: number[]) => pose(v[0], v[1], v[2]).r,
  );
  const scale = useTransform(
    [theta, spread, p],
    (v: number[]) => pose(v[0], v[1], v[2]).s,
  );
  const fade = useTransform(p, [0, 0.8, 1], [1, 1, fadeOnArrival ? 0 : 1]);

  // Quando a fase "assemble" começa, cada foto sai da órbita no seu próprio tempo
  useEffect(() => {
    if (!launched) return;
    const controls = animate(p, 1, {
      duration: INTRO.flightDuration,
      delay: flightDelay,
      ease: [0.5, 0, 0.15, 1],
      onComplete: () => onLandedRef.current(key),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launched]);

  return (
    <motion.div
      className="absolute left-0 top-0 pointer-events-none"
      style={{ x, y, rotate, scale, opacity: fade, zIndex }}
    >
      {/* O ponto (0,0) do motion.div é o CENTRO da foto: rotação/escala giram em torno dele */}
      <motion.div
        style={{ width: target.current.w, transform: "translate(-50%, -50%)" }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, delay: Math.min(order * 0.04, 0.5) }}
      >
        <div className={POLAROID_BOX}>
          <PolaroidContent item={item} variant={variant} />
        </div>
      </motion.div>
    </motion.div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// ZOOM DA FOTO
// ════════════════════════════════════════════════════════════════════════════

/** Renderizado em portal no <body>: o modal da retrospectiva tem transform
 *  (animação de x), o que faria um `position: fixed` interno se comportar mal. */
function Lightbox({
  item,
  onClose,
}: {
  item: TimelineItem | null;
  onClose: () => void;
}) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {item && (
        <motion.div
          key="timeline-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={item.titulo}
          className="fixed inset-0 flex items-center justify-center p-4"
          style={{
            zIndex: 100,
            background: "rgba(10, 5, 10, 0.88)",
            backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)",
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
        >
          {/* Botão para sair do zoom */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Sair do zoom"
            className="absolute flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white/25"
            style={{ top: "max(16px, env(safe-area-inset-top))", right: 16 }}
          >
            <FiX size={18} />
            Voltar
          </button>

          <motion.figure
            className="bg-white p-3 pb-5 shadow-2xl"
            style={{ width: "min(92vw, 460px)" }}
            initial={{ scale: 0.8, opacity: 0, rotate: -3 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 0.85, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={item.imagem}
              alt={item.titulo}
              className="block w-full bg-neutral-100 object-contain"
              style={{ maxHeight: "62vh" }}
              draggable={false}
            />

            <figcaption className="mt-4 px-1 text-center">
              <p
                className="font-black leading-tight"
                style={{
                  color: COLORS.title,
                  fontFamily: "'Playfair Display', serif",
                  fontSize: 24,
                }}
              >
                {item.titulo}
              </p>
              {item.descricao && (
                <p
                  className="mt-1 text-gray-700 leading-snug"
                  style={{
                    fontFamily: "'Caveat', cursive",
                    fontSize: 20,
                    fontWeight: 700,
                  }}
                >
                  {item.descricao}
                </p>
              )}
            </figcaption>
          </motion.figure>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ════════════════════════════════════════════════════════════════════════════
// CARROSSEL
// ════════════════════════════════════════════════════════════════════════════

type SlideCustom = { dir: number; rot: number };

const slideVariants: Variants = {
  enter: ({ dir, rot }: SlideCustom) => ({
    x: dir * 70,
    opacity: 0,
    rotate: rot + dir * 6,
    scale: 0.94,
  }),
  center: ({ rot }: SlideCustom) => ({
    x: 0,
    opacity: 1,
    rotate: rot,
    scale: 1,
  }),
  exit: ({ dir, rot }: SlideCustom) => ({
    x: -dir * 70,
    opacity: 0,
    rotate: rot - dir * 6,
    scale: 0.94,
  }),
};

function TimelineView({ items }: { items: RetrospectiveData["timeline"] }) {
  const hasItems = items.length > 0;

  // Respeita "reduzir movimento": pula direto para o resultado final
  const instant = useMemo(() => prefersReducedMotion(), []);

  // NOVO: começa em "prelude" (carrossel escuro + flash) antes da "intro" original
  const [phase, setPhase] = useState<Phase>(instant ? "done" : "prelude");
  const [preludeDone, setPreludeDone] = useState(instant); // NOVO
  const [ready, setReady] = useState(false);
  const [introMinHeight, setIntroMinHeight] = useState(0);
  const [landed, setLanded] = useState<Set<string>>(() => new Set());
  const [zoomed, setZoomed] = useState<TimelineItem | null>(null);

  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const justDragged = useRef(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const target = useRef<Target>({ cx: 0, cy: 0, w: 280 });
  const geo = useRef<Geo>({ cx: 0, cy: 0, rx: 120, ry: 140 });

  // Valores de movimento compartilhados por todas as fotos da abertura
  const theta = useMotionValue(0);
  const spread = useMotionValue(0);

  // NOVO: intensidade do flash (overlay branco)
  const flash = useMotionValue(0);

  const total = items.length;
  const safeIndex = Math.min(index, Math.max(total - 1, 0));
  const current = items[safeIndex];
  const canNavigate = phase === "done";

  // ── Agenda da abertura ────────────────────────────────────────────────────
  // A primeira foto sai por ÚLTIMO (ordem invertida), para pousar por cima do monte.
  const plan = useMemo(() => {
    const photoIds = items
      .filter((i) => Boolean(i.imagem))
      .map((i) => String(i.id));
    const photoCount = photoIds.length;
    const stagger =
      photoCount > 1
        ? Math.min(INTRO.maxStagger, INTRO.maxFlightSpan / (photoCount - 1))
        : 0;

    const flight = new Map<string, number>();
    photoIds.forEach((id, rank) => {
      flight.set(id, (photoCount - 1 - rank) * stagger);
    });

    const flightSpan =
      (photoCount > 0 ? (photoCount - 1) * stagger : 0) + INTRO.flightDuration;
    const heroKey = items[0] ? String(items[0].id) : "";
    return { photoCount, flight, flightSpan, heroKey };
  }, [items]);

  const planRef = useRef(plan);
  planRef.current = plan;

  // ── Medição: centro da órbita e posição real do Polaroid central ─────────
  // Em coordenadas relativas ao root: não é afetado por scroll nem pela
  // transição de entrada (x: 30 → 0) do modal.
  const measure = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;

    const rr = root.getBoundingClientRect();
    const sp = getScrollParent(root);
    const viewTop = sp ? sp.getBoundingClientRect().top : 0;
    const viewH = sp ? sp.clientHeight : window.innerHeight;

    const g = geo.current;
    g.cx = rr.width / 2;
    g.cy = viewTop + viewH / 2 - rr.top; // centro da área visível
    g.rx = clamp(rr.width * 0.34, 70, 170);
    g.ry = clamp(viewH * 0.28, 70, 210);

    const slot = slotRef.current;
    if (slot) {
      const r = slot.getBoundingClientRect();
      target.current = {
        cx: r.left - rr.left + r.width / 2,
        cy: r.top - rr.top + r.height / 2,
        w: r.width,
      };
    }
  }, []);

  // Mede antes da primeira pintura e libera as fotos voadoras
  useLayoutEffect(() => {
    if (!hasItems || instant) return;
    const root = rootRef.current;
    if (!root) return;

    const sp = getScrollParent(root);
    if (sp) {
      const cs = getComputedStyle(sp);
      const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      // Garante espaço para a órbita mesmo com poucos itens
      setIntroMinHeight(Math.max(0, sp.clientHeight - pad));
    }

    measure();
    setReady(true);
  }, [hasItems, instant, measure]);

  // NOVO: o monte voltou ao centro → libera a animação original
  const handlePreludeDone = useCallback(() => {
    setPhase("intro");
    setPreludeDone(true);
  }, []);

  // ── Orquestra a abertura (roda UMA vez por abertura da seção) ────────────
  // NOVO: só começa depois que o prelúdio terminar.
  useEffect(() => {
    if (!ready || !preludeDone || instant) return;

    const p = planRef.current;
    const launchSec = p.photoCount > 0 ? INTRO.launch : 0.2;
    const totalSec = launchSec + p.flightSpan + 0.6;

    theta.set(0);
    spread.set(0);

    // Órbita girando continuamente até o fim da animação
    const orbitAnim = animate(theta, INTRO.angularSpeed * (totalSec + 1), {
      duration: totalSec + 1,
      ease: "linear",
    });

    // Monte -> órbita aberta
    const spreadAnim = animate(spread, 1, {
      duration: INTRO.spreadDuration,
      delay: INTRO.spreadDelay,
      ease: [0.22, 1, 0.36, 1],
    });

    // Remede logo antes de lançar (fontes/imagens podem ter mudado alturas)
    const launchTimer = window.setTimeout(() => {
      measure();
      setPhase("assemble");
    }, launchSec * 1000);

    // Rede de segurança: garante o estado final mesmo se algum onComplete falhar
    const doneTimer = window.setTimeout(
      () => {
        setPhase("done");
      },
      (launchSec + p.flightSpan + 0.5) * 1000,
    );

    // Durante a abertura, mantém o centro da órbita no meio da área visível
    const sp = getScrollParent(rootRef.current);
    const onViewChange = () => measure();
    sp?.addEventListener("scroll", onViewChange, { passive: true });
    window.addEventListener("resize", onViewChange);

    return () => {
      orbitAnim.stop();
      spreadAnim.stop();
      window.clearTimeout(launchTimer);
      window.clearTimeout(doneTimer);
      sp?.removeEventListener("scroll", onViewChange);
      window.removeEventListener("resize", onViewChange);
    };
  }, [ready, preludeDone, instant, measure, theta, spread]);

  const handleLanded = useCallback((key: string) => {
    setLanded((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  // ── Navegação ─────────────────────────────────────────────────────────────
  const goTo = useCallback(
    (n: number) => {
      if (!canNavigate || n < 0 || n >= total || n === safeIndex) return;
      setDir(n > safeIndex ? 1 : -1);
      setIndex(n);
    },
    [canNavigate, total, safeIndex],
  );

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    justDragged.current = true;
    window.setTimeout(() => {
      justDragged.current = false;
    }, 60);
    if (info.offset.x < -60 || info.velocity.x < -450) goTo(safeIndex + 1);
    else if (info.offset.x > 60 || info.velocity.x > 450) goTo(safeIndex - 1);
  };

  // Teclado: setas navegam, Esc fecha o zoom
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (zoomed) {
        if (e.key === "Escape") setZoomed(null);
        return;
      }
      if (e.key === "ArrowRight") goTo(safeIndex + 1);
      if (e.key === "ArrowLeft") goTo(safeIndex - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomed, goTo, safeIndex]);

  // ── Estado vazio (igual ao original) ──────────────────────────────────────
  if (!hasItems || !current) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-white/30 gap-3">
        <FiClock size={32} />
        <p className="text-sm text-center">
          Nenhum momento foi adicionado à linha do tempo ainda.
        </p>
      </div>
    );
  }

  // título e controles só aparecem a partir daqui (NOVO: também não aparecem no prelúdio)
  const go = phase !== "intro" && phase !== "prelude";
  const hasEnd = Boolean(END_TEXT);
  const atEnd = safeIndex === total - 1;
  const longTitle = items.some((i) => (i.titulo?.length ?? 0) > 13);
  const rot = ROTATIONS[safeIndex % ROTATIONS.length];
  const cardVisible = phase === "done" || landed.has(plan.heroKey);

  const photoEntries = items
    .map((item, idx) => ({ item, idx }))
    .filter((e) => Boolean(e.item.imagem));

  const titleDelay = Math.max(0, plan.flightSpan - 0.5);
  const controlsDelay = plan.flightSpan + 0.1;

  // NOVO: Polaroids que espiam atrás da principal (as demais, em ordem)
  const deckOthers = items
    .filter((_, i) => i !== safeIndex)
    .slice(0, DECK.length);

  return (
    <div
      ref={rootRef}
      className="relative flex flex-col items-center pt-2 pb-2"
      style={{
        overflowX: "clip", // NOVO: evita a barra de rolagem horizontal
        ...(phase !== "done" && introMinHeight
          ? { minHeight: introMinHeight }
          : {}),
      }}
    >
      {/* Corações decorativos ao fundo */}
      {AMBIENT_HEARTS && !instant && go && (
        <div className="absolute inset-0 pointer-events-none" aria-hidden>
          {AMBIENT_POSITIONS.map((h, i) => (
            <motion.span
              key={i}
              className="absolute block"
              style={{ top: h.top, [h.side]: "3%", color: COLORS.ambient }}
              initial={{ opacity: 0 }}
              animate={{ opacity: [0.35, 1, 0.35], y: [0, -10, 0] }}
              transition={{
                duration: 4.5 + (i % 3),
                repeat: Infinity,
                ease: "easeInOut",
                delay: h.delay,
              }}
            >
              <FaHeart size={h.size} />
            </motion.span>
          ))}
        </div>
      )}

      {/* Título: mês e ano, grande e grosso */}
      <motion.div
        className="relative z-10 flex w-full items-center justify-center text-center"
        style={{
          minHeight: longTitle ? "2.2em" : "1.1em",
          fontSize: "clamp(30px, 10vw, 44px)",
        }}
        initial={instant ? false : { opacity: 0, y: 14 }}
        animate={go ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
        transition={{
          duration: 0.5,
          delay: go ? titleDelay : 0,
          ease: "easeOut",
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.h2
            key={String(current.id)}
            className="leading-[1.05]"
            style={{
              color: COLORS.title,
              fontFamily: "'Playfair Display', serif",
              fontWeight: 900,
              fontSize: "1em",
              WebkitTextStroke: `${TITLE_THICKNESS}px ${COLORS.title}`,
              paintOrder: "stroke fill",
              letterSpacing: "0.01em",
            }}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18 }}
          >
            {current.titulo}
          </motion.h2>
        </AnimatePresence>
      </motion.div>

      {/* Polaroid grande no centro (este wrapper é o ponto de pouso da abertura) */}
      <div
        ref={slotRef}
        className="relative z-10 mt-5"
        style={{ width: SLOT_WIDTH, opacity: cardVisible ? 1 : 0 }}
      >
        {/* NOVO: Polaroids de trás (efeito carrossel). Aparecem só quando a animação termina. */}
        {total > 1 && (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            initial={false}
            animate={{ opacity: phase === "done" ? 1 : 0 }}
            transition={{ duration: 0.6, delay: phase === "done" ? 0.1 : 0 }}
          >
            <PeekDeck others={deckOthers} startVariant={safeIndex + 1} />
          </motion.div>
        )}

        <AnimatePresence initial={false} mode="popLayout" custom={{ dir, rot }}>
          <motion.div
            key={String(current.id)}
            custom={{ dir, rot }}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className={`${POLAROID_BOX} select-none`}
            drag={canNavigate ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.45}
            onDragEnd={handleDragEnd}
          >
            <PolaroidContent
              item={current}
              variant={safeIndex}
              onZoom={
                current.imagem
                  ? () => {
                      if (!justDragged.current && canNavigate)
                        setZoomed(current);
                    }
                  : undefined
              }
            />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Controles: anterior · indicador · próximo */}
      <motion.div
        className="relative z-10 mt-6 flex items-center gap-4"
        initial={instant ? false : { opacity: 0, y: 10 }}
        animate={go ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
        transition={{ duration: 0.4, delay: go ? controlsDelay : 0 }}
        style={{ pointerEvents: canNavigate ? "auto" : "none" }}
      >
        <button
          type="button"
          onClick={() => goTo(safeIndex - 1)}
          disabled={safeIndex === 0}
          aria-label="Momento anterior"
          className="flex h-11 w-11 items-center justify-center rounded-full transition-opacity disabled:opacity-30"
          style={{ background: COLORS.controlBg, color: COLORS.controlFg }}
        >
          <FiChevronLeft size={22} />
        </button>

        {total <= 8 ? (
          <div className="flex items-center gap-2">
            {items.map((it, i) => (
              <button
                key={String(it.id)}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Ir para o momento ${i + 1}`}
                aria-current={i === safeIndex}
                className="h-2.5 rounded-full transition-all"
                style={{
                  width: i === safeIndex ? 22 : 10,
                  background: i === safeIndex ? COLORS.dotOn : COLORS.dotOff,
                }}
              />
            ))}
          </div>
        ) : (
          <span
            className="min-w-[56px] text-center text-sm font-semibold"
            style={{ color: COLORS.controlFg }}
          >
            {safeIndex + 1} / {total}
          </span>
        )}

        <button
          type="button"
          onClick={() => goTo(safeIndex + 1)}
          disabled={atEnd}
          aria-label="Próximo momento"
          className="flex h-11 w-11 items-center justify-center rounded-full transition-opacity disabled:opacity-30"
          style={{ background: COLORS.controlBg, color: COLORS.controlFg }}
        >
          <FiChevronRight size={22} />
        </button>
      </motion.div>

      {/* Frase de fechamento no último momento */}
      {hasEnd && (
        <div className="relative z-10 mt-3 flex h-8 items-center justify-center">
          <AnimatePresence>
            {atEnd && canNavigate && (
              <motion.p
                key="end"
                className="text-center"
                style={{
                  fontFamily: "'Caveat', cursive",
                  fontSize: 22,
                  fontWeight: 700,
                  color: COLORS.endText,
                }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4 }}
              >
                {END_TEXT}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* NOVO ─────────────────────────────────────────────────────────────
          PRELÚDIO: carrossel escuro → flash → sai pela esquerda → monte volta
          pela direita → animação original assume.
      ───────────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {ready && !instant && !preludeDone && (
          <FlashPrelude
            key="flash-prelude"
            items={items}
            target={target}
            geo={geo}
            flash={flash}
            onDone={handlePreludeDone}
          />
        )}
      </AnimatePresence>

      {/* ─────────────────────────────────────────────────────────────────
          CAMADA TEMPORÁRIA: fotos em monte → órbita → voo até o Polaroid central.
          Some sozinha quando a última foto pousa.
      ───────────────────────────────────────────────────────────────── */}
      {ready && preludeDone && phase !== "done" && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ zIndex: 20 }}
          aria-hidden
        >
          {photoEntries.map(({ item, idx }, order) => {
            const key = String(item.id);
            if (landed.has(key)) return null;

            return (
              <GhostPhoto
                key={key}
                item={item}
                order={order}
                zIndex={photoEntries.length - order}
                variant={idx}
                orbit={buildOrbit(order, photoEntries.length)}
                rotation={ROTATIONS[idx % ROTATIONS.length]}
                fadeOnArrival={key !== plan.heroKey}
                theta={theta}
                spread={spread}
                geo={geo}
                target={target}
                launched={phase === "assemble"}
                flightDelay={plan.flight.get(key) ?? 0}
                onLanded={handleLanded}
              />
            );
          })}
        </div>
      )}

      {/* NOVO: overlay do flash (por cima de tudo na área do carrossel) */}
      {!instant && ready && (
        <motion.div
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          style={{
            zIndex: 30,
            opacity: flash,
            background:
              "radial-gradient(circle at 50% 45%, #ffffff 0%, #fff7ea 50%, rgba(255,240,222,0.92) 100%)",
          }}
        />
      )}

      <Lightbox item={zoomed} onClose={() => setZoomed(null)} />
    </div>
  );
}

export { TimelineView };
