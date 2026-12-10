import { useEffect, useRef, useState } from "react";
import {
  motion,
  animate,
  AnimatePresence,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
  type Variants,
} from "framer-motion";
import { FaChevronLeft, FaChevronRight, FaHeart } from "react-icons/fa";
import type { RetrospectiveData } from "../../../../../../schema/retrospectiva";

type EnigmaItem = RetrospectiveData["enigma"][number];

// ── Ajustes rápidos (mude aqui sem mexer na animação) ───────────────────────
const TITULO_CARTA = "Uma coisa que eu amo em você…";
const TITULO_PALCO = "O que eu amo em você";
const ASSINATURA = "Guardado com carinho";

const PAPEL = "#f4ece1";
const PAPEL_ABA_1 = "#efe4d4";
const PAPEL_ABA_2 = "#e2d4c0";
const TINTA = "#2a1630";
const ROSA = "#ff4d88";
const LACRE_BG =
  "radial-gradient(circle at 35% 30%, #ff6b8e 0%, #e11d48 45%, #9f1239 100%)";
const FUNDO_PALCO =
  "linear-gradient(180deg, #ff6ba0 0%, #f43f77 55%, #d91e5c 100%)";

const ABA_FRENTE = "polygon(0 0, 100% 0, 50% 100%)";
const ABA_VERSO = "polygon(0 100%, 100% 100%, 50% 0)";
const GAP_CARTA = 20;
const TRILHO_SPRING = { type: "spring" as const, stiffness: 280, damping: 34 };
const DRAG_VELOCIDADE = 450;
const DRAG_FRACAO = 0.25;
const TRAVAMENTO_MS = 1600;

function Lacre({ size }: { size: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: LACRE_BG,
        boxShadow:
          "0 4px 10px rgba(0,0,0,.35), inset 0 -3px 6px rgba(0,0,0,.25), inset 0 2px 4px rgba(255,255,255,.35)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: size * 0.68,
          height: size * 0.68,
          borderRadius: "50%",
          border: "2px solid rgba(255,255,255,.25)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <FaHeart size={size * 0.3} color="rgba(255,255,255,.85)" />
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// AMBIENTE DO PALCO (brilho pulsante + corações flutuantes; nada em reduced motion)
// ════════════════════════════════════════════════════════════════════════════
function PalcoAmbiente({ reduzido }: { reduzido: boolean }) {
  if (reduzido) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* brilho ambiente (vinheta rosa escuro) */}
      <motion.div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 45% at 50% 62%, rgba(159,18,57,.3), transparent 70%)",
        }}
        animate={{ opacity: [0.35, 0.7, 0.35] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* corações flutuantes */}
      {Array.from({ length: 6 }).map((_, i) => (
        <motion.div
          key={i}
          className="absolute"
          style={{ left: `${12 + i * 13}%`, bottom: "5%" }}
          initial={{ y: 0, opacity: 0 }}
          animate={{ y: -60, opacity: [0, 0.35, 0] }}
          transition={{
            duration: 9 + i * 1.7,
            repeat: Infinity,
            ease: "easeInOut",
            delay: i * 1.1,
          }}
        >
          <FaHeart size={10 + (i % 3) * 3} color="rgba(255,255,255,.8)" />
        </motion.div>
      ))}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// NUMERO ATUAL (rolagem na direção da navegação + pop; fade curto em reduced motion)
// ════════════════════════════════════════════════════════════════════════════
function NumeroAtual({
  idx,
  total,
  direcao,
  tamanhoFonte,
  reduzido,
}: {
  idx: number;
  total: number;
  direcao: 1 | -1;
  tamanhoFonte: number;
  reduzido: boolean;
}) {
  const variantes: Variants = reduzido
    ? { enter: { opacity: 0 }, center: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        enter: (dir: 1 | -1) => ({ y: dir === 1 ? 24 : -24, opacity: 0 }),
        center: { y: 0, opacity: 1, scale: [1, 1.08, 1] },
        exit: (dir: 1 | -1) => ({ y: dir === 1 ? -24 : 24, opacity: 0 }),
      };

  return (
    <div className="mb-3 flex items-start leading-none">
      <AnimatePresence mode="wait" initial={false} custom={direcao}>
        <motion.span
          key={idx}
          custom={direcao}
          variants={variantes}
          initial="enter"
          animate="center"
          exit="exit"
          transition={
            reduzido
              ? { duration: 0.15 }
              : {
                  y: { duration: 0.22 },
                  opacity: { duration: 0.22 },
                  scale: { duration: 0.35 },
                }
          }
          style={{
            fontSize: tamanhoFonte,
            fontWeight: 900,
            lineHeight: 1,
            WebkitTextStroke: `2px rgba(255,255,255,.95)`,
            color: "transparent",
          }}
        >
          {idx + 1}
        </motion.span>
      </AnimatePresence>
      <span
        className="ml-1 mt-2 font-extrabold text-white/80"
        style={{ fontSize: Math.max(18, Math.round(tamanhoFonte * 0.28)) }}
      >
        /{total}
      </span>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// PONTOS DE PROGRESSO
// ════════════════════════════════════════════════════════════════════════════
function Pontos({
  total,
  idx,
  desabilitado,
  onSelect,
}: {
  total: number;
  idx: number;
  desabilitado: boolean;
  onSelect: (i: number) => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: total }).map((_, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Ir para a carta ${i + 1}`}
          disabled={desabilitado}
          onClick={() => onSelect(i)}
          className="h-1.5 rounded-full transition-[width,background-color]"
          style={{
            width: i === idx ? 24 : 6,
            backgroundColor:
              i === idx ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.45)",
            cursor: desabilitado ? "default" : "pointer",
          }}
        />
      ))}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// SETA DE NAVEGAÇÃO
// ════════════════════════════════════════════════════════════════════════════
function SetaNav({
  direcao,
  desabilitada,
  onClick,
}: {
  direcao: "prev" | "next";
  desabilitada: boolean;
  onClick: () => void;
}) {
  const Icone = direcao === "prev" ? FaChevronLeft : FaChevronRight;
  return (
    <motion.button
      type="button"
      aria-label={direcao === "prev" ? "Carta anterior" : "Próxima carta"}
      disabled={desabilitada}
      onClick={onClick}
      className={`absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-sm transition-[background-color,box-shadow] hover:bg-white/25 hover:shadow-[0_0_18px_rgba(159,18,57,.4)] ${
        direcao === "prev" ? "left-2.5" : "right-2.5"
      } ${desabilitada ? "pointer-events-none opacity-30" : ""}`}
      style={{ zIndex: 60 }}
      whileHover={desabilitada ? undefined : { scale: 1.08 }}
      whileTap={desabilitada ? undefined : { scale: 0.9 }}
    >
      <Icone size={16} />
    </motion.button>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// CARTA NO TRILHO (posição estática + profundidade contínua via MotionValues)
// ════════════════════════════════════════════════════════════════════════════
function CartaNoTrilho({
  item,
  desloc,
  trilhoX,
  step,
  largura,
  podeAbrir,
  aberta,
  aoAbrir,
  atrasoEntrada,
  reduzido,
}: {
  item: EnigmaItem;
  desloc: number;
  trilhoX: MotionValue<number>;
  step: number;
  largura: number;
  podeAbrir: boolean;
  aberta: boolean;
  aoAbrir: () => void;
  atrasoEntrada: number;
  reduzido: boolean;
}) {
  const d = useTransform(trilhoX, (v) => (v + desloc) / step);
  const escala = useTransform(d, (dv) =>
    Math.max(0.64, 1 - 0.18 * Math.abs(dv)),
  );
  const opacidade = useTransform(d, (dv) =>
    Math.max(0, 1 - 0.65 * Math.abs(dv)),
  );
  const rotacao = useTransform(d, (dv) => Math.max(-4, Math.min(4, 4 * dv)));
  const yDescida = useTransform(d, (dv) => 10 * Math.abs(dv));
  const zIndex = useTransform(d, (dv) => 50 - Math.round(Math.abs(dv) * 10));

  return (
    <motion.div
      className="absolute inset-0"
      style={{
        x: desloc,
        scale: escala,
        opacity: opacidade,
        rotate: rotacao,
        y: yDescida,
        zIndex,
        pointerEvents: podeAbrir ? "auto" : "none",
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{
          delay: atrasoEntrada,
          ...(reduzido
            ? { duration: 0.2 }
            : { type: "spring", stiffness: 260, damping: 24 }),
        }}
      >
        <Carta
          item={item}
          aberta={aberta}
          podeAbrir={podeAbrir}
          aoAbrir={aoAbrir}
          largura={largura}
          reduzido={reduzido}
        />
      </motion.div>
    </motion.div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// CARTA
//
// Linha do tempo ao tocar (carta ainda aberta conserva o papel; sem refazer):
//   0.00s  lacre faz "pop" e some  (+ corações explodem em 0.30s)
//   0.30s  aba do envelope gira 180° (rotateX)
//   0.75s  envelope desce e some  /  papel sobe e fica nítido
//   1.20s  palavras da mensagem aparecem uma a uma
// ════════════════════════════════════════════════════════════════════════════
function Carta({
  item,
  aberta,
  podeAbrir,
  aoAbrir,
  largura,
  reduzido,
}: {
  item: EnigmaItem;
  aberta: boolean;
  podeAbrir: boolean;
  aoAbrir: () => void;
  largura: number;
  reduzido: boolean;
}) {
  const palavras = item.texto.split(" ");
  const tamanhoFonte =
    item.texto.length > 90 ? 22 : item.texto.length > 45 ? 26 : 30;

  return (
    <div className="relative" style={{ width: largura, aspectRatio: "3 / 4" }}>
      {/* PAPEL com a mensagem (fica "dentro" do envelope até abrir) */}
      <motion.div
        className="absolute inset-0 flex flex-col"
        style={{
          borderRadius: 10,
          background: PAPEL,
          boxShadow: "0 24px 50px rgba(0,0,0,.45)",
          padding: "26px 24px 22px",
        }}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={aberta ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.9 }}
        transition={
          aberta
            ? { delay: 0.75, type: "spring", stiffness: 170, damping: 18 }
            : { duration: 0.2 }
        }
      >
        <div
          className="pointer-events-none absolute inset-2.5"
          style={{ border: "1px solid rgba(255,77,136,.3)", borderRadius: 6 }}
        />

        <p
          className="text-[11px] font-bold uppercase tracking-[0.14em]"
          style={{ color: ROSA }}
        >
          {TITULO_CARTA}
        </p>

        <div className="flex flex-1 items-center overflow-y-auto py-3">
          <p
            style={{
              fontFamily: "'Caveat', cursive",
              fontWeight: 700,
              fontSize: tamanhoFonte,
              lineHeight: 1.2,
              color: TINTA,
            }}
          >
            <span aria-hidden>“</span>
            {palavras.map((palavra, i) => (
              <motion.span
                key={i}
                className="mr-[0.26em] inline-block"
                initial={{ opacity: 0, y: 10 }}
                animate={aberta ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
                transition={
                  aberta
                    ? { delay: 1.2 + i * 0.05, duration: 0.35 }
                    : { duration: 0 }
                }
              >
                {palavra}
              </motion.span>
            ))}
            <span aria-hidden>”</span>
          </p>
        </div>

        <motion.p
          className="text-xs font-bold"
          style={{ color: ROSA }}
          initial={{ opacity: 0 }}
          animate={{ opacity: aberta ? 1 : 0 }}
          transition={{
            delay: aberta ? 1.2 + palavras.length * 0.05 + 0.1 : 0,
            duration: 0.3,
          }}
        >
          — {ASSINATURA}
        </motion.p>
      </motion.div>

      {/* ENVELOPE (cobre o papel até abrir, depois desce e some) */}
      <motion.div
        className={`absolute inset-0 z-20 ${
          aberta ? "pointer-events-none" : "cursor-pointer"
        }`}
        initial={false}
        animate={aberta ? { y: 70, opacity: 0 } : { y: 0, opacity: 1 }}
        transition={
          aberta
            ? { delay: 0.75, duration: 0.55, ease: [0.4, 0, 0.2, 1] }
            : { duration: 0.2 }
        }
        style={{ pointerEvents: aberta ? "none" : "auto", perspective: 1000 }}
        onTap={!aberta && podeAbrir ? aoAbrir : undefined}
      >
        {/* casca */}
        <div
          className="absolute inset-0"
          style={{
            borderRadius: 10,
            background: PAPEL,
            boxShadow: "0 24px 50px rgba(0,0,0,.45)",
          }}
        />
        {/* linhas de "endereço" no rodapé */}
        <div className="absolute inset-x-[12%] bottom-[10%] space-y-3">
          {[0, 1, 2].map((n) => (
            <div
              key={n}
              style={{ borderBottom: "1px dashed rgba(42,22,48,.12)" }}
            />
          ))}
        </div>

        {/* ABA 3D (vira e revela o verso quando a carta abre) */}
        <motion.div
          className="absolute inset-x-0 top-0 z-[2]"
          style={{ height: "56%", transformOrigin: "top" }}
          initial={{ rotateX: 0 }}
          animate={{ rotateX: aberta ? 180 : 0 }}
          transition={
            aberta
              ? { delay: 0.3, duration: 0.55, ease: [0.4, 0, 0.2, 1] }
              : { duration: 0 }
          }
        >
          {/* frente da aba */}
          <div
            className="absolute inset-0"
            style={{ backfaceVisibility: "hidden" }}
          >
            <div
              className="absolute inset-0"
              style={{
                clipPath: ABA_FRENTE,
                background: `linear-gradient(180deg, ${PAPEL_ABA_1}, ${PAPEL_ABA_2})`,
              }}
            />
            <p
              className="absolute inset-x-[12%] top-[12%] text-center"
              style={{
                fontFamily: "'Caveat', cursive",
                fontWeight: 700,
                fontSize: 22,
                lineHeight: 1.1,
                color: TINTA,
              }}
            >
              {TITULO_CARTA}
            </p>
          </div>
          {/* verso da aba (aparece quando vira) */}
          <div
            className="absolute inset-0"
            style={{
              backfaceVisibility: "hidden",
              transform: "rotateX(180deg)",
              clipPath: ABA_VERSO,
              background: "#d8c9b3",
            }}
          />
        </motion.div>

        {/* LACRE (pulsa; no toque estoura com os corações) */}
        <motion.button
          type="button"
          aria-label="Abrir carta"
          className="absolute z-[3] cursor-pointer"
          style={{ left: "50%", top: "56%", x: "-50%", y: "-50%" }}
          animate={
            aberta
              ? { scale: [1, 1.35, 0], rotate: [0, 8, -20], opacity: [1, 1, 0] }
              : reduzido
                ? { scale: 1 }
                : { scale: [1, 1.07, 1] }
          }
          transition={
            aberta
              ? { duration: 0.45, ease: "easeOut" }
              : reduzido
                ? { duration: 0.2 }
                : { duration: 1.8, repeat: Infinity, ease: "easeInOut" }
          }
          whileTap={!aberta && podeAbrir ? { scale: 0.88 } : undefined}
          whileHover={!aberta && podeAbrir ? { scale: 1.1 } : undefined}
          onTap={(e) => {
            e.stopPropagation();
            if (podeAbrir && !aberta) aoAbrir();
          }}
        >
          <Lacre size={58} />
        </motion.button>
      </motion.div>

      {/* Explosão de corações quando o lacre quebra */}
      {aberta && (
        <div
          className="pointer-events-none absolute z-30"
          style={{ left: "50%", top: "56%" }}
        >
          {Array.from({ length: 10 }).map((_, i) => {
            const angulo = (i / 10) * Math.PI * 2 + Math.sin(i * 7.3) * 0.25;
            const distancia = 85 + (i % 3) * 22 + Math.sin(i * 3.1) * 12;
            return (
              <motion.span
                key={i}
                className="absolute"
                style={{ left: 0, top: 0, marginLeft: -6, marginTop: -6 }}
                initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                animate={{
                  x: Math.cos(angulo) * distancia,
                  y: Math.sin(angulo) * distancia,
                  scale: [0, 1, 0.5],
                  opacity: [1, 1, 0],
                }}
                transition={{ delay: 0.3, duration: 0.9, ease: "easeOut" }}
              >
                <FaHeart size={12} color={ROSA} />
              </motion.span>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// ENIGMA VIEW — palco único com cartas no trilho (fundação; navegação: Tarefa 2)
// ════════════════════════════════════════════════════════════════════════════
export function EnigmaView({ items }: { items: RetrospectiveData["enigma"] }) {
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [idx, setIdx] = useState(0);
  const [travado, setTravado] = useState(false);
  const [medida, setMedida] = useState({ largura: 0, altura: 0 });
  const [janela, setJanela] = useState({ largura: 0, altura: 0 });
  const travadoTimerRef = useRef<number | undefined>(undefined);
  const reduzido = useReducedMotion();
  const trilhoX = useMotionValue(0);
  const direcaoRef = useRef<1 | -1>(1);
  const palcoRef = useRef<HTMLDivElement>(null);

  const TEXTO_INTRO =
    "Cada carta guarda uma lembrança nossa, escondida do resto do mundo";
  const [textoDigitado, setTextoDigitado] = useState("");

  // Reserva fixa para o chrome do template (barra de progresso + header + nav + paddings)
  const RESERVA_CHROME = 200;

  useEffect(() => {
    const medir = () =>
      setJanela({ largura: window.innerWidth, altura: window.innerHeight });
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  useEffect(() => {
    const el = palcoRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setMedida({ largura: el.clientWidth, altura: el.clientHeight });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Efeito máquina de escrever ao abrir a seção
  useEffect(() => {
    setTextoDigitado("");

    if (reduzido) {
      setTextoDigitado(TEXTO_INTRO);
      return;
    }

    let indice = 0;

    const intervalo = window.setInterval(() => {
      indice++;

      setTextoDigitado(TEXTO_INTRO.slice(0, indice));

      if (indice >= TEXTO_INTRO.length) {
        window.clearInterval(intervalo);
      }
    }, 35);

    return () => window.clearInterval(intervalo);
  }, [reduzido]);

  // Medidas derivadas do palco (definidas antes dos efeitos que as usam)
  const cardW =
    medida.largura > 0
      ? Math.min(
          medida.largura * 0.72,
          300,
          Math.max(0, (medida.altura - 120) * 0.75),
        )
      : 300;
  const step = cardW + GAP_CARTA;
  const tamanhoFonte = Math.round(Math.min(84, cardW * 0.3));

  // Trilho springa até a carta ativa sempre que idx muda
  useEffect(() => {
    const config = reduzido ? { duration: 0.25 } : TRILHO_SPRING;
    const c = animate(trilhoX, -idx * step, config);
    return () => c.stop();
  }, [idx, step, reduzido, trilhoX]);

  // Navegação por teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (travado) return;
      if (e.key === "ArrowLeft") navegar(idx - 1);
      if (e.key === "ArrowRight") navegar(idx + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // navegar é função de escopo por render; o efeito só depende de idx/travado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, travado, items.length]);

  // Timer do travamento de coreografia: sem rotação com o componente desmontado
  useEffect(() => {
    return () => window.clearTimeout(travadoTimerRef.current);
  }, []);

  function navegar(alvo: number) {
    const prox = Math.min(Math.max(alvo, 0), items.length - 1);
    if (prox === idx) return;
    direcaoRef.current = prox >= idx ? 1 : -1;
    setIdx(prox);
  }

  // Abre a carta: entra no Set e trava a navegação durante a coreografia
  function marcarAberta(id: string) {
    if (travado) return;
    window.clearTimeout(travadoTimerRef.current);
    setAbertas((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    setTravado(true);
    travadoTimerRef.current = window.setTimeout(
      () => setTravado(false),
      TRAVAMENTO_MS,
    );
  }

  if (!items.length) return null;

  // Derivadas da carta atual (só seguras depois do guard de lista vazia)
  const atual = items[idx];
  const abertaAtual = abertas.has(atual.id);
  const naUltima = idx === items.length - 1;

  return (
    <div
      className="flex w-full flex-col items-center overflow-hidden rounded-[28px] px-3 py-4"
      style={{
        minHeight: janela.altura > 0 ? janela.altura - RESERVA_CHROME : 520,
        background: FUNDO_PALCO,
      }}
    >
      <NumeroAtual
        idx={idx}
        total={items.length}
        direcao={direcaoRef.current}
        tamanhoFonte={tamanhoFonte}
        reduzido={!!reduzido}
      />

      {/* PALCO (entrada da seção: sobe com fade) */}
      <motion.div
        ref={palcoRef}
        initial={reduzido ? false : { opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="relative flex w-full flex-1 flex-col overflow-hidden rounded-[28px]"
      >
        <PalcoAmbiente reduzido={!!reduzido} />
        <div className="relative z-10 py-3 text-center text-[11px] font-bold uppercase tracking-[0.2em] text-white/80">
          {TITULO_PALCO}
        </div>

        {/* TRILHO: container carrega o trilho; cartas carregam desloc estático */}
        <div className="relative flex-1">
          <motion.div
            className="absolute inset-0 cursor-grab active:cursor-grabbing"
            style={{ x: trilhoX, touchAction: "pan-y" }}
            drag="x"
            dragConstraints={{ left: -(items.length - 1) * step, right: 0 }}
            dragElastic={0.14}
            dragListener={!travado}
            onDragEnd={(_, info) => {
              const posAtual = -trilhoX.get() / step;
              const forca =
                Math.abs(info.offset.x) > step * DRAG_FRACAO ||
                Math.abs(info.velocity.x) > DRAG_VELOCIDADE;
              const alvo = forca
                ? info.offset.x < 0 || info.velocity.x < -DRAG_VELOCIDADE
                  ? Math.ceil(posAtual)
                  : Math.floor(posAtual)
                : Math.round(posAtual);
              const prox = Math.min(Math.max(alvo, 0), items.length - 1);
              if (prox === idx) {
                // não navegou: volta com mola ao centro da carta atual
                animate(
                  trilhoX,
                  -idx * step,
                  reduzido ? { duration: 0.25 } : TRILHO_SPRING,
                );
                return;
              }
              navegar(prox);
            }}
          >
            {/* âncora central: o box da carta centralizada */}
            <div
              className="absolute left-1/2 top-1/2"
              style={{
                width: cardW,
                height: Math.round(cardW * (4 / 3)),
                transform: "translate(-50%, -50%)",
              }}
            >
              {items.map((item, i) => (
                <CartaNoTrilho
                  key={item.id}
                  item={item}
                  desloc={i * step}
                  trilhoX={trilhoX}
                  step={step}
                  largura={cardW}
                  podeAbrir={i === idx && !travado}
                  aberta={abertas.has(item.id)}
                  aoAbrir={() => marcarAberta(item.id)}
                  atrasoEntrada={0.06 * i}
                  reduzido={!!reduzido}
                />
              ))}
            </div>
          </motion.div>
        </div>

        <SetaNav
          direcao="prev"
          desabilitada={idx === 0 || travado}
          onClick={() => navegar(idx - 1)}
        />
        <SetaNav
          direcao="next"
          desabilitada={idx === items.length - 1 || travado}
          onClick={() => navegar(idx + 1)}
        />

        {/* Faixa inferior: dica pulsante ou ações da carta atual */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
          <AnimatePresence mode="wait" initial={false}>
            {!abertaAtual ? (
              <motion.p
                key="dica"
                initial={{ opacity: 0 }}
                animate={{ opacity: reduzido ? 0.6 : [0.35, 0.8, 0.35] }}
                exit={{ opacity: 0 }}
                transition={
                  reduzido
                    ? { duration: 0.2 }
                    : { duration: 2, repeat: Infinity, ease: "easeInOut" }
                }
                className="whitespace-nowrap text-[11px] font-bold uppercase tracking-[0.14em] text-white"
              >
                Toque no lacre para abrir
              </motion.p>
            ) : (
              <motion.div
                key="acoes"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.2 } }}
                transition={{ delay: 1.2, duration: 0.35 }}
                className="pointer-events-auto"
              >
                <motion.button
                  type="button"
                  disabled={travado}
                  whileTap={travado ? undefined : { scale: 0.96 }}
                  onClick={naUltima ? () => navegar(0) : () => navegar(idx + 1)}
                  className={`flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-pink-500/30 transition-opacity hover:opacity-90 ${
                    travado ? "opacity-50" : ""
                  }`}
                >
                  {naUltima ? (
                    <>
                      Rever cartas <FaHeart size={12} />
                    </>
                  ) : (
                    <>
                      Próxima carta <FaChevronRight size={12} />
                    </>
                  )}
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* INTRO — some quando a primeira carta é aberta */}
      <AnimatePresence initial={true}>
        {abertas.size === 0 && (
          <motion.div
            key="intro"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="mt-1 flex flex-col items-center text-center"
          >
            <p
              className="leading-none text-white"
              style={{
                fontFamily: "'Caveat', cursive",
                fontWeight: 800,
                fontSize: Math.round(36 + cardW * 0.04),
                textShadow: "0 2px 12px rgba(159,18,57,.4)",
              }}
            >
              Coisas que só nós entendemos
            </p>
            <p className="mt-1.5 max-w-[85%] text-[13px] font-semibold leading-snug text-white/85 min-h-[38px]">
              {textoDigitado}
              {textoDigitado.length < TEXTO_INTRO.length && (
                <motion.span
                  animate={{ opacity: [1, 0, 1] }}
                  transition={{
                    duration: 0.7,
                    repeat: Infinity,
                  }}
                  className="inline-block ml-0.5"
                >
                  |
                </motion.span>
              )}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* RODAPÉ */}
      <div className="flex w-full flex-col items-center gap-2.5 pt-3.5">
        <Pontos
          total={items.length}
          idx={idx}
          desabilitado={travado}
          onSelect={navegar}
        />
        {/* <p className="text-xs font-semibold text-white/80">
          {abertas.size} de {items.length} cartas abertas
        </p> */}
      </div>
    </div>
  );
}
