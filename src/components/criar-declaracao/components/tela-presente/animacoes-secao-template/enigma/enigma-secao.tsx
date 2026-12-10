import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { FaChevronRight, FaHeart, FaTimes } from "react-icons/fa";
import type { RetrospectiveData } from "../../../../../../schema/retrospectiva";

type EnigmaItem = RetrospectiveData["enigma"][number];

// ── Ajustes rápidos (mude aqui sem mexer na animação) ───────────────────────
const TITULO_CARTA = "Uma coisa que eu amo em você…";
const ASSINATURA = "Guardado com carinho";
const LARGURA_CARTA = "min(76vw, 300px)";

const PAPEL = "#f4ece1";
const PAPEL_ABA_1 = "#efe4d4";
const PAPEL_ABA_2 = "#e2d4c0";
const TINTA = "#2a1630";
const ROSA = "#ff4d88";
const LACRE_BG =
  "radial-gradient(circle at 35% 30%, #ff6b8e 0%, #e11d48 45%, #9f1239 100%)";
const FUNDO_OVERLAY =
  "radial-gradient(120% 80% at 50% 30%, #3b0a3f 0%, #1a0524 55%, #0a0310 100%)";

const ABA_FRENTE = "polygon(0 0, 100% 0, 50% 100%)";
const ABA_VERSO = "polygon(0 100%, 100% 100%, 50% 0)";

// ════════════════════════════════════════════════════════════════════════════
// LACRE
// ════════════════════════════════════════════════════════════════════════════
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
// CARTA MINI (o "quadrado" da grade, agora com cara de carta)
// ════════════════════════════════════════════════════════════════════════════
function CartaMini({
  item,
  idx,
  total,
  aberta,
  escondida,
  onClick,
}: {
  item: EnigmaItem;
  idx: number;
  total: number;
  aberta: boolean;
  escondida: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 24, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        delay: idx * 0.08,
        type: "spring",
        stiffness: 260,
        damping: 22,
      }}
      whileHover={{ y: -4, rotate: idx % 2 === 0 ? -1.5 : 1.5 }}
      whileTap={{ scale: 0.96 }}
      onClick={onClick}
      className="relative h-32 w-full max-w-[220px] cursor-pointer justify-self-center"
      aria-label={`Abrir carta ${idx + 1} de ${total}`}
    >
      {/* Este é o elemento que "voa" até a carta grande (layoutId) */}
      <motion.div
        layoutId={`carta-${item.id}`}
        className="absolute inset-0"
        style={{
          borderRadius: 16,
          background: aberta ? "rgba(255,255,255,0.07)" : PAPEL,
          border: aberta ? "1px solid rgba(255,77,136,0.3)" : "none",
          boxShadow: aberta ? "none" : "0 10px 24px rgba(0,0,0,.35)",
        }}
      />

      <div
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        style={{
          borderRadius: 16,
          opacity: escondida ? 0 : 1,
          transition: "opacity .15s",
        }}
      >
        {aberta ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5">
            <FaHeart className="text-pink-300" size={18} />
            <span className="text-xs font-semibold text-white/60">
              Aberta · {idx + 1}/{total}
            </span>
          </div>
        ) : (
          <>
            <div
              className="absolute inset-x-0 top-0 h-[56%]"
              style={{
                background: `linear-gradient(180deg, ${PAPEL_ABA_1}, ${PAPEL_ABA_2})`,
                clipPath: ABA_FRENTE,
              }}
            />
            <div className="absolute left-1/2 top-[56%] -translate-x-1/2 -translate-y-1/2">
              <Lacre size={34} />
            </div>
            <span
              className="absolute inset-x-0 bottom-2 text-center text-[11px] font-bold"
              style={{ color: "#8a6a86" }}
            >
              Carta {idx + 1}
            </span>
          </>
        )}
      </div>
    </motion.button>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// CARTA GRANDE (envelope + lacre + aba 3D + papel com a mensagem)
//
// Linha do tempo ao tocar:
//   0.00s  lacre faz "pop" e some  (+ corações explodem)
//   0.30s  aba do envelope gira 180° (rotateX)
//   0.75s  envelope desce e some  /  papel sobe e fica nítido
//   1.20s  palavras da mensagem aparecem uma a uma
// ════════════════════════════════════════════════════════════════════════════
function Carta({
  item,
  aberta,
  viaGrade,
  onAbrir,
}: {
  item: EnigmaItem;
  aberta: boolean;
  viaGrade: boolean;
  onAbrir: () => void;
}) {
  // Se a carta já estava aberta quando apareceu, pula a coreografia longa
  const jaEstavaAberta = useRef(aberta).current;
  const delayEntrada = viaGrade ? 0.35 : 0.1;
  const delayPapel = jaEstavaAberta ? 0.25 : 0.75;
  const delayTexto = jaEstavaAberta ? 0.4 : 1.2;

  const palavras = item.texto.split(" ");
  const tamanhoFonte = item.texto.length > 90 ? 22 : item.texto.length > 45 ? 26 : 30;

  return (
    <div
      className="relative"
      style={{ width: LARGURA_CARTA, aspectRatio: "3 / 4" }}
    >
      {/* Pilha de cartas atrás */}
      <motion.div
        className="absolute inset-0"
        style={{ borderRadius: 10, background: "#d9cdbb" }}
        initial={{ rotate: 0, opacity: 0 }}
        animate={{ rotate: -5, opacity: 0.95 }}
        exit={{ opacity: 0, transition: { duration: 0.15 } }}
        transition={{ delay: delayEntrada, type: "spring", stiffness: 140, damping: 14 }}
      />
      <motion.div
        className="absolute inset-0"
        style={{ borderRadius: 10, background: "#c9bca9" }}
        initial={{ rotate: 0, opacity: 0 }}
        animate={{ rotate: 4, opacity: 0.9 }}
        exit={{ opacity: 0, transition: { duration: 0.15 } }}
        transition={{ delay: delayEntrada + 0.05, type: "spring", stiffness: 140, damping: 14 }}
      />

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
        exit={{ opacity: 0, transition: { duration: 0.15 } }}
        transition={{
          delay: aberta ? delayPapel : 0,
          type: "spring",
          stiffness: 170,
          damping: 18,
        }}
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
            {palavras.map((palavra: string, i: number) => (
              <motion.span
                key={i}
                className="mr-[0.26em] inline-block"
                initial={{ opacity: 0, y: 10 }}
                animate={aberta ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
                transition={{ delay: aberta ? delayTexto + i * 0.05 : 0, duration: 0.35 }}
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
          transition={{ delay: aberta ? delayTexto + palavras.length * 0.05 + 0.1 : 0 }}
        >
          — {ASSINATURA}
        </motion.p>
      </motion.div>

      {/* ENVELOPE (cobre o papel até abrir, depois desce e some) */}
      <motion.div
        className="absolute inset-0 z-20"
        initial={jaEstavaAberta ? false : { y: 0, opacity: 1 }}
        animate={aberta ? { y: 70, opacity: 0 } : { y: 0, opacity: 1 }}
        transition={
          aberta
            ? { delay: jaEstavaAberta ? 0 : 0.75, duration: 0.55, ease: [0.4, 0, 0.2, 1] }
            : { duration: 0.2 }
        }
        style={{ pointerEvents: aberta ? "none" : "auto" }}
      >
        {/* Casca que voa da grade até aqui (layoutId compartilhado) */}
        <motion.div
          layoutId={viaGrade ? `carta-${item.id}` : undefined}
          className="absolute inset-0"
          style={{
            borderRadius: 10,
            background: PAPEL,
            boxShadow: "0 24px 50px rgba(0,0,0,.45)",
          }}
        />

        {/* Decoração do envelope: aparece depois que a casca chegou */}
        <motion.div
          className="absolute inset-0 cursor-pointer"
          style={{ perspective: 1000 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: delayEntrada, duration: 0.25 }}
          onClick={onAbrir}
        >
          {/* linhas de "endereço" no rodapé */}
          <div className="absolute inset-x-[12%] bottom-[10%] space-y-3">
            {[0, 1, 2].map((n) => (
              <div
                key={n}
                style={{ borderBottom: "1px dashed rgba(42,22,48,.12)" }}
              />
            ))}
          </div>

          {/* ABA 3D */}
          <motion.div
            className="absolute inset-x-0 top-0 z-[2]"
            style={{ height: "56%", transformOrigin: "top" }}
            initial={jaEstavaAberta ? false : { rotateX: 0 }}
            animate={{ rotateX: aberta ? 180 : 0 }}
            transition={{
              delay: aberta && !jaEstavaAberta ? 0.3 : 0,
              duration: jaEstavaAberta ? 0 : 0.55,
              ease: [0.4, 0, 0.2, 1],
            }}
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

          {/* LACRE */}
          <motion.button
            type="button"
            aria-label="Abrir carta"
            className="absolute z-[3] cursor-pointer"
            style={{ left: "50%", top: "56%", x: "-50%", y: "-50%" }}
            animate={
              aberta
                ? { scale: [1, 1.35, 0], rotate: [0, 8, -20], opacity: [1, 1, 0] }
                : { scale: [1, 1.07, 1] }
            }
            transition={
              aberta
                ? { duration: 0.45, ease: "easeOut" }
                : { duration: 1.8, repeat: Infinity, ease: "easeInOut" }
            }
            whileTap={aberta ? undefined : { scale: 0.88 }}
            onClick={(e) => {
              e.stopPropagation();
              onAbrir();
            }}
          >
            <Lacre size={58} />
          </motion.button>
        </motion.div>
      </motion.div>

      {/* Explosão de corações quando o lacre quebra */}
      {aberta && !jaEstavaAberta && (
        <div
          className="pointer-events-none absolute z-30"
          style={{ left: "50%", top: "56%" }}
        >
          {Array.from({ length: 8 }).map((_, i) => {
            const ang = (i / 8) * Math.PI * 2;
            const dist = 90 + (i % 2) * 35;
            return (
              <motion.span
                key={i}
                className="absolute"
                style={{ left: 0, top: 0, marginLeft: -6, marginTop: -6 }}
                initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                animate={{
                  x: Math.cos(ang) * dist,
                  y: Math.sin(ang) * dist,
                  scale: [0, 1, 0.6],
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
// OVERLAY (tela cheia com contador, carta e botões)
// ════════════════════════════════════════════════════════════════════════════
function CartasOverlay({
  items,
  idx,
  viaGrade,
  abertas,
  onAbrir,
  onProxima,
  onFechar,
}: {
  items: EnigmaItem[];
  idx: number;
  viaGrade: boolean;
  abertas: Set<string>;
  onAbrir: (id: string) => void;
  onProxima: () => void;
  onFechar: () => void;
}) {
  const item = items[idx];
  const total = items.length;
  const aberta = abertas.has(item.id);
  const ultima = idx === total - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFechar();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onFechar]);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col items-center">
      <motion.div
        className="absolute inset-0"
        style={{ background: FUNDO_OVERLAY }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.35 }}
      />

      {/* Topo */}
      <motion.div
        className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-5 py-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <span className="text-sm font-bold text-white/80">O que eu amo em você</span>
        <button
          type="button"
          onClick={onFechar}
          aria-label="Voltar às cartas"
          className="p-1 text-white/60 transition-colors hover:text-white"
        >
          <FaTimes size={18} />
        </button>
      </motion.div>

      {/* Centro: contador + carta */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center pb-24">
        <motion.div
          className="mb-3 flex items-start leading-none"
          style={{ width: LARGURA_CARTA }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={idx}
              initial={{ y: 36, opacity: 0 }}
              animate={{
                y: 0,
                opacity: 1,
                color: aberta ? "rgba(255,77,136,1)" : "rgba(255,77,136,0)",
              }}
              exit={{ y: -36, opacity: 0 }}
              transition={{ duration: 0.25 }}
              style={{
                fontSize: 84,
                fontWeight: 900,
                lineHeight: 1,
                WebkitTextStroke: `2px ${ROSA}`,
              }}
            >
              {idx + 1}
            </motion.span>
          </AnimatePresence>
          <span className="ml-1 mt-2 text-2xl font-extrabold text-pink-200/60">
            /{total}
          </span>
        </motion.div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={item.id}
            initial={{ opacity: 0, x: 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={viaGrade ? { opacity: 1 } : { opacity: 0, x: -60 }}
            transition={{ duration: 0.3 }}
          >
            <Carta
              item={item}
              aberta={aberta}
              viaGrade={viaGrade}
              onAbrir={() => onAbrir(item.id)}
            />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Rodapé */}
      <motion.div
        className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-3 px-6 pb-8"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {!aberta ? (
            <motion.p
              key="dica"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0.35, 0.8, 0.35] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 2, repeat: Infinity }}
              className="text-xs font-bold uppercase tracking-[0.14em] text-white"
            >
              Toque no lacre para abrir
            </motion.p>
          ) : (
            <motion.div
              key="acoes"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ delay: 1.2, duration: 0.35 }}
              className="flex flex-col items-center gap-2"
            >
              <button
                type="button"
                onClick={ultima ? onFechar : onProxima}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-pink-500/30 transition-opacity hover:opacity-90"
              >
                {ultima ? (
                  <>
                    Ver todas as cartas <FaHeart size={12} />
                  </>
                ) : (
                  <>
                    Próxima carta <FaChevronRight size={12} />
                  </>
                )}
              </button>
              {!ultima && (
                <button
                  type="button"
                  onClick={onFechar}
                  className="text-xs font-semibold text-white/50 underline hover:text-white"
                >
                  Voltar às cartas
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

export function EnigmaView({ items }: { items: RetrospectiveData["enigma"] }) {
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [viaGrade, setViaGrade] = useState(true);

  if (!items.length) return null;

  const idxSelecionado = items.findIndex((i) => i.id === selecionadoId);

  function abrirDaGrade(id: string) {
    setViaGrade(true);
    setSelecionadoId(id);
  }

  function marcarAberta(id: string) {
    setAbertas((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  function proxima() {
    const prox = items[idxSelecionado + 1];
    if (!prox) return;
    setViaGrade(false);
    setSelecionadoId(prox.id);
  }

  function fechar() {
    setSelecionadoId(null);
  }

  return (
    <>
      <p className="pt-1 text-center text-xs text-white/40">
        {abertas.size} de {items.length} cartas abertas
      </p>

      <div className="grid grid-cols-2 gap-4 pt-4">
        {items.map((item, idx) => (
          <CartaMini
            key={item.id}
            item={item}
            idx={idx}
            total={items.length}
            aberta={abertas.has(item.id)}
            escondida={selecionadoId === item.id}
            onClick={() => abrirDaGrade(item.id)}
          />
        ))}
      </div>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {idxSelecionado >= 0 && (
              <CartasOverlay
                key="overlay-cartas"
                items={items}
                idx={idxSelecionado}
                viaGrade={viaGrade}
                abertas={abertas}
                onAbrir={marcarAberta}
                onProxima={proxima}
                onFechar={fechar}
              />
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}