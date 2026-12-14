import { memo, useId, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";


/* ───────── Tipos ───────── */
/** Coordenadas em unidades do mapa: viewBox 400 x 400, centro em (200, 200), raio útil ~190. */
export interface Star {
  id: string;
  x: number;
  y: number;
  /** Tamanho do brilho (raio do "sparkle") quando `main`. Padrão: 5. */
  size?: number;
  /** Nome exibido ao lado da estrela (ex.: "VEGA"). */
  name?: string;
  /** Estrela principal: recebe glow, pulso e rótulo na revelação. */
  main?: boolean;
  /** Lado do rótulo. Padrão: "right". */
  labelSide?: "left" | "right";
}

export interface Constellation {
  id: string;
  name: string;
  /** Pares de ids de `Star` que serão ligados por linhas finas. */
  edges: [string, string][];
}

/** Uma órbita = um anel que gira em bloco (um único <motion.g> por órbita). */
export interface Orbit {
  index: number;
  radius: number;
  direction: 1 | -1;
  /** Voltas completas antes de assentar. Mais voltas = mais rápido. */
  turns: number;
  stars: OrbitStar[];
  trailNear: string;
  trailFar: string;
}

export interface OrbitStar {
  id: string;
  x: number;
  y: number;
  r: number;
  opacity: number;
  color: string;
  pulse: boolean;
  delay: number;
  dur: number;
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  r: number;
  delay: number;
  dur: number;
}

export interface Timeline {
  /** Fator de escala (1 = 7,5s). */
  k: number;
  settle: number;
  grid: number;
  lines: number;
  glow: number;
  text: number;
  /** Duração total em segundos. */
  total: number;
}

export interface AstralMapRevealProps {
  /** Nome do casal, ex.: "Edu e Ana". */
  nomeCasal: string;
  /** Dia em que se conheceram (já calculado no pai). */
  dataDia: number;
  /** Mês por extenso em PT-BR, ex.: "Fevereiro". */
  nomeMes: string;
  /** Dias desde a data; usado para deduzir o ano e o texto do rodapé. */
  totalDias?: number;
}

/* ───────── Dados fictícios ───────── */
const DEMO_STARS: Star[] = [
  // Estrelas nomeadas
  { id: "vega", x: 121, y: 100, size: 6, name: "VEGA", main: true, labelSide: "right" },
  { id: "altair", x: 150, y: 168, size: 5.5, name: "ALTAIR", main: true, labelSide: "left" },
  { id: "achernar", x: 254, y: 304, size: 5.5, name: "ACHERNAR", main: true, labelSide: "left" },
  { id: "canopus", x: 113, y: 364, size: 9, main: true },
  { id: "deneb", x: 276, y: 150, size: 4, name: "DENEB", main: true, labelSide: "right" },

  // Cruzeiro (canto inferior esquerdo)
  { id: "cz1", x: 48, y: 263 },
  { id: "cz2", x: 69, y: 261 },
  { id: "cz3", x: 108, y: 268, main: true, size: 4 },
  { id: "cz4", x: 113, y: 283 },
  { id: "cz5", x: 105, y: 277 },

  // Lira (canto superior direito)
  { id: "li1", x: 260, y: 60, main: true, size: 3.5 },
  { id: "li2", x: 272, y: 50 },
  { id: "li3", x: 285, y: 46 },

  // Cisne (centro-direita)
  { id: "ci1", x: 214, y: 226 },
  { id: "ci2", x: 232, y: 251 },
  { id: "ci3", x: 258, y: 238 },
  { id: "ci4", x: 240, y: 214 },
];

const DEMO_CONSTELLATIONS: Constellation[] = [
  {
    id: "cruzeiro",
    name: "Cruzeiro do Sul",
    edges: [["cz1", "cz2"], ["cz2", "cz3"], ["cz3", "cz4"], ["cz3", "cz5"]],
  },
  { id: "lira", name: "Lira", edges: [["li1", "li2"], ["li2", "li3"]] },
  { id: "cisne", name: "Cisne", edges: [["ci1", "ci2"], ["ci2", "ci3"], ["ci3", "ci4"]] },
];

/* ───────── Componentes ───────── */
/* ───────── Paleta ───────── */
const BG = "#03050B";
const STAR_BLUE = "#B9CCFF";

/* ───────── Geometria (viewBox 400 x 400) ───────── */
const C = 200;
const R_OUT = 190;
const ORBIT_RADII = [34, 64, 96, 128, 158, 186] as const;
const ORBIT_TURNS = [7, 6, 5, 4, 3.2, 2.5] as const; // órbitas internas giram mais rápido
const FIELD_COUNT = 96;

/* Arranque com peso, pico de velocidade no meio, freada longa até a coordenada final. */
const SPIN_EASE: [number, number, number, number] = [0.35, 0.1, 0.1, 1];

const FONT_IMPORT = "@import url('https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@700&display=swap');";

const SCRIPT_FONT = "'Cinzel Decorative','Cinzel','Trajan Pro',Georgia,serif";

const BASE_TOTAL_MS = 7500;

/** Linha do tempo base (segundos para 7,5s), escalada por `loadingDuration`. */
function makeTimeline(totalMs: number): Timeline {
  const k = Math.max(0.3, totalMs / BASE_TOTAL_MS);
  return {
    k,
    settle: 4.5 * k,
    grid: 4.5 * k,
    lines: 5.5 * k,
    glow: 5.9 * k,
    text: 6.5 * k,
    total: totalMs / 1000,
  };
}

/* ───────── Geração estável (seed) ───────── */
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nearestOrbit(r: number): number {
  let best = 0;
  let dist = Infinity;
  ORBIT_RADII.forEach((o, i) => {
    const d = Math.abs(o - r);
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

/** Dois trechos de arco "atrás" da estrela (o mais distante é mais fraco). */
function trailArcs(x: number, y: number, dir: 1 | -1, length: number): [string, string] {
  const rr = Math.hypot(x - C, y - C);
  const th = Math.atan2(y - C, x - C);
  const span = Math.min(0.7, length / Math.max(rr, 1));
  const pt = (a: number) => `${(C + rr * Math.cos(a)).toFixed(1)} ${(C + rr * Math.sin(a)).toFixed(1)}`;
  const sweep = dir > 0 ? 1 : 0;
  const seg = (a0: number, a1: number) =>
    `M${pt(a0)} A${rr.toFixed(1)} ${rr.toFixed(1)} 0 0 ${sweep} ${pt(a1)}`;
  const mid = th + (dir * span) / 2;
  const end = th + dir * span;
  return [seg(th, mid), seg(mid, end)];
}

function buildSky(stars: Star[], seed: number): { orbits: Orbit[]; particles: Particle[] } {
  const rnd = mulberry32(seed);
  const orbits: Orbit[] = ORBIT_RADII.map((radius, index) => ({
    index,
    radius,
    direction: index % 2 === 0 ? 1 : -1,
    turns: ORBIT_TURNS[index],
    stars: [],
    trailNear: "",
    trailFar: "",
  }));

  const addTrail = (o: Orbit, x: number, y: number, len: number) => {
    const [near, far] = trailArcs(x, y, o.direction, len);
    o.trailNear += near;
    o.trailFar += far;
  };

  // Estrelas de campo (mais densas nas órbitas externas)
  for (let i = 0; i < FIELD_COUNT; i++) {
    const ring = Math.min(ORBIT_RADII.length - 1, Math.floor(Math.sqrt(rnd()) * ORBIT_RADII.length));
    const o = orbits[ring];
    const r = o.radius + (rnd() - 0.5) * 12;
    const a = rnd() * Math.PI * 2;
    const big = rnd() > 0.82;
    const x = C + r * Math.cos(a);
    const y = C + r * Math.sin(a);
    o.stars.push({
      id: `f${i}`,
      x,
      y,
      r: big ? 0.9 + rnd() * 0.5 : 0.4 + rnd() * 0.5,
      opacity: 0.4 + rnd() * 0.55,
      color: rnd() > 0.7 ? STAR_BLUE : "#FFFFFF",
      pulse: big && rnd() > 0.45,
      delay: rnd() * 2,
      dur: 1.4 + rnd() * 1.4,
    });
    if (big && rnd() > 0.35) addTrail(o, x, y, 24 + rnd() * 16);
  }

  // Estrelas definitivas: também orbitam e pousam exatamente na coordenada final
  stars.forEach((s) => {
    const o = orbits[nearestOrbit(Math.hypot(s.x - C, s.y - C))];
    o.stars.push({
      id: s.id,
      x: s.x,
      y: s.y,
      r: s.main ? 1.5 : 1.15,
      opacity: 0.95,
      color: "#FFFFFF",
      pulse: false,
      delay: 0,
      dur: 2,
    });
    if (s.main) addTrail(o, s.x, s.y, 34);
  });

  const particles: Particle[] = Array.from({ length: 18 }, (_, id) => {
    const r = Math.sqrt(rnd()) * (R_OUT + 6);
    const a = rnd() * Math.PI * 2;
    return {
      id,
      x: C + r * Math.cos(a),
      y: C + r * Math.sin(a),
      r: 0.8 + rnd() * 1.2,
      delay: rnd() * 2.6,
      dur: 1.2 + rnd() * 0.9,
    };
  });

  return { orbits, particles };
}

function buildDust(seed: number) {
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  return Array.from({ length: 60 }, (_, i) => ({
    id: i,
    x: rnd() * 400,
    y: rnd() * 800,
    r: 0.3 + rnd() * 0.6,
    o: 0.25 + rnd() * 0.5,
    g: i % 3,
  }));
}

/* Ticks da borda externa (a cada 5°, mais longos a cada 30°) — um único <path>. */
const TICKS_PATH = Array.from({ length: 72 }, (_, i) => {
  const a = (i * 5 * Math.PI) / 180;
  const inner = i % 6 === 0 ? R_OUT - 8 : R_OUT - 4;
  return `M${(C + inner * Math.cos(a)).toFixed(2)} ${(C + inner * Math.sin(a)).toFixed(2)}L${(
    C +
    R_OUT * Math.cos(a)
  ).toFixed(2)} ${(C + R_OUT * Math.sin(a)).toFixed(2)}`;
}).join("");

const GRID_CIRCLES = [
  { r: R_OUT, o: 0.22 },
  { r: 150, o: 0.13 },
  { r: 110, o: 0.1 },
  { r: 44, o: 0.14 },
];

const RADIALS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30 * Math.PI) / 180;
  return `M${(C + 44 * Math.cos(a)).toFixed(2)} ${(C + 44 * Math.sin(a)).toFixed(2)}L${(
    C +
    R_OUT * Math.cos(a)
  ).toFixed(2)} ${(C + R_OUT * Math.sin(a)).toFixed(2)}`;
});

/* Helpers: com reduced motion tudo nasce no estado final. */
const init = <T,>(reduce: boolean | null, v: T) => (reduce ? false : v);
const tr = (reduce: boolean | null, delay: number, duration: number) =>
  reduce ? { duration: 0 } : { delay, duration, ease: "easeOut" as const };

interface LayerProps {
  T: Timeline;
  reduce: boolean;
}

/* ───────── StarField: poeira de estrelas no fundo da tela ───────── */
const StarField = memo(function StarField({ T, reduce, seed }: LayerProps & { seed: number }) {
  const dust = useMemo(() => buildDust(seed), [seed]);
  return (
    <motion.svg
      aria-hidden="true"
      viewBox="0 0 400 800"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
      initial={init(reduce, { opacity: 0 })}
      animate={reduce ? { opacity: 0.55 } : { opacity: [0, 1, 1, 0.5] }}
      transition={
        reduce ? { duration: 0 } : { duration: T.total, times: [0, 0.13, 0.6, 1], ease: "linear" }
      }
    >
      {[0, 1, 2].map((g) => (
        <motion.g
          key={g}
          animate={reduce ? undefined : { opacity: [0.45, 1, 0.45] }}
          transition={{ duration: 2.6 + g * 0.9, repeat: Infinity, ease: "easeInOut", delay: g * 0.6 }}
        >
          {dust
            .filter((d) => d.g === g)
            .map((d) => (
              <circle key={d.id} cx={d.x} cy={d.y} r={d.r} fill="#fff" fillOpacity={d.o} />
            ))}
        </motion.g>
      ))}
    </motion.svg>
  );
});

/* ───────── OrbitingStars: anéis que giram e desaceleram até as coordenadas finais ───────── */
const OrbitingStars = memo(function OrbitingStars({
  T,
  reduce,
  orbits,
  particles,
}: LayerProps & { orbits: Orbit[]; particles: Particle[] }) {
  return (
    <g>
      {/* Guias das órbitas: surgem, e se dissolvem quando o mapa nasce */}
      {!reduce && (
        <motion.g
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 1, 0] }}
          transition={{
            duration: T.grid + T.k,
            times: [0, 1 / 5.5, 4.5 / 5.5, 1],
            ease: "linear",
          }}
        >
          {ORBIT_RADII.map((r) => (
            <circle key={r} cx={C} cy={C} r={r} fill="none" stroke="#fff" strokeOpacity={0.1} strokeWidth={0.5} />
          ))}
        </motion.g>
      )}

      {orbits.map((o) => (
        <motion.g
          key={o.index}
          initial={init(reduce, { rotate: o.direction * o.turns * 360, opacity: 0 })}
          animate={{ rotate: 0, opacity: 1 }}
          transition={
            reduce
              ? { duration: 0 }
              : {
                  rotate: { duration: T.settle, ease: SPIN_EASE },
                  opacity: { duration: T.k, delay: o.index * 0.1 * T.k },
                }
          }
        >
          {/* Caixa invisível centrada: faz o pivô de rotação ser o centro do mapa */}
          <circle cx={C} cy={C} r={R_OUT} fill="none" stroke="none" />

          {o.stars.map((s) => (
            <circle key={s.id} cx={s.x} cy={s.y} r={s.r} fill={s.color} fillOpacity={s.opacity} />
          ))}

          {!reduce && (
            <>
              {/* Rastros: aparecem na fase rápida e somem na desaceleração */}
              <motion.g
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 0.9, 0.7, 0] }}
                transition={{ duration: T.settle, times: [0, 0.2, 0.7, 1], ease: "linear" }}
              >
                <path d={o.trailNear} fill="none" stroke="#DCE6FF" strokeOpacity={0.5} strokeWidth={0.8} strokeLinecap="round" />
                <path d={o.trailFar} fill="none" stroke="#DCE6FF" strokeOpacity={0.2} strokeWidth={0.7} strokeLinecap="round" />
              </motion.g>

              {/* Brilho pulsante */}
              {o.stars
                .filter((s) => s.pulse)
                .map((s) => (
                  <motion.circle
                    key={`p-${s.id}`}
                    cx={s.x}
                    cy={s.y}
                    fill={s.color}
                    initial={{ opacity: 0.1, r: s.r * 2 }}
                    animate={{ opacity: [0.1, 0.55, 0.1], r: [s.r * 2, s.r * 4, s.r * 2] }}
                    transition={{ duration: s.dur, delay: s.delay, repeat: Infinity, ease: "easeInOut" }}
                  />
                ))}
            </>
          )}
        </motion.g>
      ))}

      {/* Partículas que surgem e desaparecem */}
      {!reduce &&
        particles.map((p) => (
          <motion.circle
            key={p.id}
            cx={p.x}
            cy={p.y}
            r={p.r}
            fill={STAR_BLUE}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.85, 0] }}
            transition={{ duration: p.dur, delay: p.delay, repeat: 1, repeatDelay: 0.4, ease: "easeInOut" }}
          />
        ))}
    </g>
  );
});

/* ───────── AstralGrid: círculos, divisões radiais e ticks ───────── */
const AstralGrid = memo(function AstralGrid({ T, reduce }: LayerProps) {
  return (
    <g>
      {GRID_CIRCLES.map((c, i) => (
        <motion.circle
          key={c.r}
          cx={C}
          cy={C}
          r={c.r}
          fill="none"
          stroke="#fff"
          strokeOpacity={c.o}
          strokeWidth={0.6}
          vectorEffect="non-scaling-stroke"
          initial={init(reduce, { scale: 0.82, opacity: 0 })}
          animate={{ scale: 1, opacity: 1 }}
          transition={tr(reduce, T.grid + i * 0.14 * T.k, 0.9 * T.k)}
        />
      ))}

      {RADIALS.map((d, i) => (
        <motion.path
          key={i}
          d={d}
          fill="none"
          stroke="#fff"
          strokeOpacity={0.12}
          strokeWidth={0.5}
          initial={init(reduce, { pathLength: 0, opacity: 0 })}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={tr(reduce, T.grid + 0.35 * T.k + i * 0.05 * T.k, 0.7 * T.k)}
        />
      ))}

      <motion.path
        d={TICKS_PATH}
        fill="none"
        stroke="#fff"
        strokeOpacity={0.28}
        strokeWidth={0.5}
        initial={init(reduce, { opacity: 0 })}
        animate={{ opacity: 1 }}
        transition={tr(reduce, T.grid + 0.5 * T.k, 0.9 * T.k)}
      />

      <motion.circle
        cx={C}
        cy={C}
        r={1.6}
        fill="#fff"
        initial={init(reduce, { opacity: 0 })}
        animate={{ opacity: 0.6 }}
        transition={tr(reduce, T.grid + 0.6 * T.k, 0.6 * T.k)}
      />
    </g>
  );
});

/* ───────── ConstellationLines: traçado progressivo (pathLength) ───────── */
const ConstellationLines = memo(function ConstellationLines({
  T,
  reduce,
  stars,
  constellations,
}: LayerProps & { stars: Star[]; constellations: Constellation[] }) {
  const groups = useMemo(() => {
    const byId = new Map(stars.map((s) => [s.id, s] as const));
    return constellations.map((c) => ({
      id: c.id,
      name: c.name,
      lines: c.edges.flatMap(([a, b]) => {
        const p = byId.get(a);
        const q = byId.get(b);
        if (!p || !q) return [];
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        const g = Math.min(4, len / 3); // folga para a linha não encostar na estrela
        const f = (n: number) => n.toFixed(2);
        return [`M${f(p.x + (dx / len) * g)} ${f(p.y + (dy / len) * g)}L${f(q.x - (dx / len) * g)} ${f(q.y - (dy / len) * g)}`];
      }),
    }));
  }, [stars, constellations]);

  return (
    <g>
      {groups.map((g, ci) => (
        <g key={g.id}>
          <title>{g.name}</title>
          {g.lines.map((d, ei) => (
            <motion.path
              key={ei}
              d={d}
              fill="none"
              stroke="#fff"
              strokeOpacity={0.55}
              strokeWidth={0.7}
              strokeLinecap="round"
              initial={init(reduce, { pathLength: 0, opacity: 0 })}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={
                reduce
                  ? { duration: 0 }
                  : {
                      pathLength: { delay: T.lines + ci * 0.25 * T.k + ei * 0.18 * T.k, duration: 0.7 * T.k, ease: "easeInOut" },
                      opacity: { delay: T.lines + ci * 0.25 * T.k + ei * 0.18 * T.k, duration: 0.15 },
                    }
              }
            />
          ))}
        </g>
      ))}
    </g>
  );
});

/* ───────── MainStars: glow, sparkle de 4 pontas e rótulos ───────── */
const MainStars = memo(function MainStars({
  T,
  reduce,
  stars,
}: LayerProps & { stars: Star[] }) {
  const gid = `glow-${useId().replace(/:/g, "")}`;
  const mains = useMemo(() => stars.filter((s) => s.main), [stars]);

  return (
    <g>
      <defs>
        <radialGradient id={gid}>
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.5} />
          <stop offset="40%" stopColor={STAR_BLUE} stopOpacity={0.14} />
          <stop offset="100%" stopColor={STAR_BLUE} stopOpacity={0} />
        </radialGradient>
      </defs>

      {mains.map((s, i) => {
        const size = s.size ?? 5;
        const delay = T.glow + i * 0.12 * T.k;
        const side = s.labelSide ?? "right";
        const sparkle = `M0 ${-size}Q0 0 ${size} 0Q0 0 0 ${size}Q0 0 ${-size} 0Q0 0 0 ${-size}Z`;
        return (
          <g key={s.id}>
            <g transform={`translate(${s.x} ${s.y})`}>
              <motion.g
                initial={init(reduce, { opacity: 0, scale: 0.2 })}
                animate={reduce ? { opacity: 1, scale: 1 } : { opacity: 1, scale: [0.2, 1.35, 1] }}
                transition={reduce ? { duration: 0 } : { delay, duration: 0.9 * T.k, ease: "easeOut" }}
              >
                <motion.circle
                  r={size * 3.4}
                  fill={`url(#${gid})`}
                  animate={reduce ? undefined : { opacity: [0.65, 1, 0.65] }}
                  transition={{ duration: 2.4 + (i % 3) * 0.6, repeat: Infinity, ease: "easeInOut", delay: delay + T.k }}
                />
                <path d={sparkle} fill="#fff" />
              </motion.g>
            </g>

            {s.name && (
              <motion.text
                x={side === "right" ? s.x + size + 6 : s.x - size - 6}
                y={s.y + 3}
                textAnchor={side === "right" ? "start" : "end"}
                fill="#fff"
                fillOpacity={0.75}
                fontSize={8.5}
                letterSpacing={1.6}
                fontWeight={500}
                initial={init(reduce, { opacity: 0, x: side === "right" ? -4 : 4 })}
                animate={{ opacity: 1, x: 0 }}
                transition={tr(reduce, delay + 0.45 * T.k, 0.7 * T.k)}
              >
                {s.name}
              </motion.text>
            )}
          </g>
        );
      })}
    </g>
  );
});

/* ───────── RevealInformation: data, nome e frase ───────── */
const RevealInformation = memo(function RevealInformation({
  T,
  reduce,
  personName,
  birthDate,
  footer,
  phrase,
}: LayerProps & {
  personName: string;
  birthDate: string;
  footer: string;
  phrase: string;
}) {
  const step = (n: number) => tr(reduce, T.text + n * 0.22 * T.k, 0.9 * T.k);
  const rise = { opacity: 0, y: 10 };

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-between px-6 pb-9 pt-9 text-center">
      <div>
        <motion.p
          className="text-[11px] font-semibold uppercase tracking-[0.28em] text-white/80"
          initial={init(reduce, rise)}
          animate={{ opacity: 1, y: 0 }}
          transition={step(0)}
        >
          {birthDate}
        </motion.p>
        <motion.h1
          className="mt-3 text-[clamp(38px,11vw,58px)] font-normal leading-none text-white"
          style={{ fontFamily: SCRIPT_FONT }}
          initial={init(reduce, { opacity: 0, y: 10, filter: "blur(8px)" })}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={step(1)}
        >
          {personName}
        </motion.h1>
      </div>

      <div className="flex w-full max-w-sm flex-col items-center">
        <motion.h2
          className="text-balance text-[clamp(24px,7vw,34px)] font-black uppercase leading-[0.95] tracking-tight text-white"
          initial={init(reduce, rise)}
          animate={{ opacity: 1, y: 0 }}
          transition={step(2)}
        >
          {phrase}
        </motion.h2>
        {footer && (
          <>
            <motion.span
              aria-hidden="true"
              className="mt-4 block h-px w-10 origin-center bg-white/35"
              initial={init(reduce, { scaleX: 0, opacity: 0 })}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={step(3)}
            />
            <motion.p
              className="mt-3 text-[10px] font-medium uppercase tracking-[0.2em] text-white/60"
              initial={init(reduce, rise)}
              animate={{ opacity: 1, y: 0 }}
              transition={step(3)}
            >
              {footer}
            </motion.p>
          </>
        )}
      </div>
    </div>
  );
});

/* ───────── Componente principal ───────── */
const FRASE = "O céu quando nossos mundos se encontraram";

function AstralMapRevealBase({ nomeCasal, dataDia, nomeMes, totalDias = 0 }: AstralMapRevealProps) {
  const prefersReduced = useReducedMotion();
  const reduce = !!prefersReduced;

  // Congela a timeline na montagem: re-renders do pai nunca reiniciam a animação.
  const [T] = useState(() => makeTimeline(BASE_TOTAL_MS));

  // "12 FEV 2021": dia e mês vêm do pai; o ano é deduzido de totalDias.
  const dataTexto = useMemo(() => {
    const ano = totalDias > 0 ? new Date(Date.now() - totalDias * 86400000).getFullYear() : "";
    return [dataDia ? String(dataDia).padStart(2, "0") : "", nomeMes.slice(0, 3).toUpperCase(), ano]
      .filter(Boolean)
      .join(" ");
  }, [dataDia, nomeMes, totalDias]);

  const rodape = totalDias > 0 ? `${totalDias.toLocaleString("pt-BR")} ${totalDias === 1 ? "dia" : "dias"} de história` : "";

  const seed = useMemo(() => hashString(`${nomeCasal}|${dataDia}|${nomeMes}`), [nomeCasal, dataDia, nomeMes]);
  const sky = useMemo(() => buildSky(DEMO_STARS, seed), [seed]);

  return (
    <section
      aria-label={`Mapa astral de ${nomeCasal}`}
      className="relative isolate -mx-4 -mb-4 h-[calc(100%+1rem)] min-h-[520px] select-none overflow-hidden text-white"
      style={{ background: BG }}
    >
      <style>{FONT_IMPORT}</style>

      {/* Halo azulado muito sutil atrás do mapa */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse 70% 45% at 50% 48%, rgba(24,38,84,0.28), transparent 70%)" }}
      />

      <StarField T={T} reduce={reduce} seed={seed} />

      <div className="absolute inset-0 flex items-center justify-center px-2 pb-[9.5rem] pt-28 [container-type:size]">
        <svg
          viewBox="0 0 400 400"
          role="img"
          aria-label="Mapa astral"
          className="shrink-0 overflow-visible"
          style={{ width: "min(100cqw, 100cqh)", height: "min(100cqw, 100cqh)" }}
        >
          <OrbitingStars T={T} reduce={reduce} orbits={sky.orbits} particles={sky.particles} />
          <AstralGrid T={T} reduce={reduce} />
          <ConstellationLines T={T} reduce={reduce} stars={DEMO_STARS} constellations={DEMO_CONSTELLATIONS} />
          <MainStars T={T} reduce={reduce} stars={DEMO_STARS} />
        </svg>
      </div>

      <RevealInformation
        T={T}
        reduce={reduce}
        personName={nomeCasal}
        birthDate={dataTexto}
        footer={rodape}
        phrase={FRASE}
      />
    </section>
  );
}

export const AstralMapReveal = memo(AstralMapRevealBase);