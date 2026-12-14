import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion";

/*
 * Uso no componente pai (RetrospectiveModal) — `totalDias` já existe lá:
 *
 *   import { VoltasAoSolView } from "../animacoes-secao-template/voltas-ao-sol/voltas-ao-sol";
 *
 *   {secao === "voltas" && <VoltasAoSolView totalDias={totalDias} />}
 *
 * Também é preciso: "voltas" em SectionType, SECTION_META e SECTION_BACKGROUNDS ("#03050B").
 */

/* ───────── Cálculo (datas de calendário: sem erro de fuso/horário de verão) ───────── */
const ANO_TROPICO = 365.2422; // dias de uma volta da Terra ao redor do Sol

export interface TempoJuntos {
  anos: number;
  meses: number;
  dias: number;
  totalDias: number;
  /** Voltas ao Sol com fração: totalDias / 365,2422. */
  voltas: number;
}

/** Anos/meses/dias a partir do total de dias (data de início = hoje − totalDias, em calendário local). */
export function calcularTempoJuntos(totalDias: number, hoje = new Date()): TempoJuntos {
  const zero = { anos: 0, meses: 0, dias: 0, totalDias: 0, voltas: 0 };
  const total = Math.floor(totalDias);
  if (!Number.isFinite(total) || total <= 0) return zero;

  const t = { y: hoje.getFullYear(), m: hoje.getMonth(), d: hoje.getDate() };
  const inicio = new Date(t.y, t.m, t.d - total); // o construtor lida com meses, bissextos e horário de verão

  let anos = t.y - inicio.getFullYear();
  let meses = t.m - inicio.getMonth();
  let dias = t.d - inicio.getDate();
  if (dias < 0) {
    meses -= 1;
    dias += new Date(t.y, t.m, 0).getDate(); // dias do mês anterior
  }
  if (meses < 0) {
    anos -= 1;
    meses += 12;
  }
  return { anos, meses, dias, totalDias: total, voltas: total / ANO_TROPICO };
}

/* ───────── Constantes de cena (viewBox 400 x 260) ───────── */
const BG = "#03050B";
const TAU = Math.PI * 2;
const CX = 200;
const CY = 130;
const RX = 150;
const RY = 46;
const EARTH_R = 20;
const SUN_R = 44;
const TEX_W = 96; // largura de um "gomo" do mapa da Terra (repete sem emenda)
const TEX_H = 64;

const ORBIT_PATH = `M${CX + RX} ${CY}A${RX} ${RY} 0 1 1 ${CX - RX} ${CY}A${RX} ${RY} 0 1 1 ${CX + RX} ${CY}`;

/* Linha do tempo (segundos) */
const T = { sun: 0.3, orbit: 1.3, earth: 1.8, run: 2.3 };
const EASE_RUN: [number, number, number, number] = [0.5, 0, 0.15, 1];

const init = <V,>(reduce: boolean, v: V) => (reduce ? false : v);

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

/** Anima um MotionValue de 0 até `target` (ou já no final com reduced motion). */
function useProgress(target: number, delay: number, duration: number, reduce: boolean) {
  const mv = useMotionValue(reduce ? target : 0);
  useEffect(() => {
    if (reduce) {
      mv.set(target);
      return;
    }
    mv.set(0);
    const controls = animate(mv, target, { delay, duration, ease: EASE_RUN });
    return () => controls.stop();
  }, [mv, target, delay, duration, reduce]);
  return mv;
}

/* ───────── Fundo: estrelas ───────── */
const Estrelas = memo(function Estrelas({ seed, reduce }: { seed: number; reduce: boolean }) {
  const dots = useMemo(() => {
    const rnd = mulberry32(seed);
    return Array.from({ length: 70 }, (_, i) => ({
      id: i,
      x: rnd() * 400,
      y: rnd() * 800,
      r: 0.3 + rnd() * 0.7,
      o: 0.25 + rnd() * 0.55,
      g: i % 3,
      blue: rnd() > 0.7,
    }));
  }, [seed]);

  return (
    <motion.svg
      aria-hidden="true"
      viewBox="0 0 400 800"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
      initial={init(reduce, { opacity: 0 })}
      animate={{ opacity: 1 }}
      transition={{ duration: reduce ? 0 : 1.2 }}
    >
      {[0, 1, 2].map((g) => (
        <motion.g
          key={g}
          animate={reduce ? undefined : { opacity: [0.45, 1, 0.45] }}
          transition={{ duration: 2.8 + g * 0.9, repeat: Infinity, ease: "easeInOut", delay: g * 0.7 }}
        >
          {dots
            .filter((d) => d.g === g)
            .map((d) => (
              <circle key={d.id} cx={d.x} cy={d.y} r={d.r} fill={d.blue ? "#B9CCFF" : "#fff"} fillOpacity={d.o} />
            ))}
        </motion.g>
      ))}
    </motion.svg>
  );
});

/* ───────── Terra ───────── */
function CorpoTerra({
  ids,
  lightRot,
  reduce,
}: {
  ids: Record<string, string>;
  lightRot: MotionValue<number>;
  reduce: boolean;
}) {
  // Um gomo de continentes + calotas polares. Dois gomos lado a lado = rotação sem emenda.
  const gomo = (x: number) => (
    <g key={x}>
      <rect x={x} y={-TEX_H / 2} width={TEX_W} height={TEX_H} filter={`url(#${ids.land})`} />
      <ellipse cx={x + TEX_W / 2} cy={-24} rx={TEX_W / 2 + 3} ry={6} fill="#F4F8FF" fillOpacity={0.92} />
      <ellipse cx={x + TEX_W / 2} cy={24} rx={TEX_W / 2 + 3} ry={6} fill="#F4F8FF" fillOpacity={0.92} />
    </g>
  );
  const nuvens = (x: number) => (
    <rect key={x} x={x} y={-TEX_H / 2} width={TEX_W} height={TEX_H} filter={`url(#${ids.cloud})`} />
  );

  return (
    <g>
      {/* Caixa invisível centrada: mantém o pivô de escala no centro da Terra */}
      <circle r={200} fill="none" stroke="none" />
      <circle r={EARTH_R * 1.35} fill={`url(#${ids.atmos})`} />
      <circle r={EARTH_R} fill={`url(#${ids.ocean})`} />
      <g clipPath={`url(#${ids.clip})`}>
        {/* Eixo inclinado (23°) */}
        <g transform="rotate(-23)">
          <motion.g
            animate={reduce ? undefined : { x: [0, -TEX_W] }}
            transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
          >
            {gomo(-TEX_W / 2)}
            {gomo(TEX_W / 2)}
          </motion.g>
          <motion.g
            opacity={0.6}
            animate={reduce ? undefined : { x: [0, -TEX_W] }}
            transition={{ duration: 11, repeat: Infinity, ease: "linear" }}
          >
            {nuvens(-TEX_W / 2)}
            {nuvens(TEX_W / 2)}
          </motion.g>
        </g>
      </g>
      <circle r={EARTH_R} fill={`url(#${ids.rim})`} />
      {/* Brilho especular do oceano e lado noturno: sempre orientados para o Sol */}
      <motion.circle r={EARTH_R} fill={`url(#${ids.spec})`} style={{ rotate: lightRot }} />
      <motion.circle r={EARTH_R} fill={`url(#${ids.shade})`} style={{ rotate: lightRot }} />
    </g>
  );
}

/* ───────── Sol: shader WebGL (plasma turbulento em esfera) ───────── */
const SOL_VERT = `attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const SOL_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;

const vec2 SCENE = vec2(400.0, 260.0);
const vec2 CENTER = vec2(200.0, 130.0);
const float RADIUS = ${SUN_R}.0;
const float GLOW = 0.30;

float hash(vec3 p) {
  p = 50.0 * fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
vec3 hash33(vec3 p) {
  return vec3(hash(p), hash(p + vec3(31.7, 17.3, 5.1)), hash(p + vec3(11.9, 47.3, 23.7)));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec3(1.0, 0.0, 0.0));
  float c = hash(i + vec3(0.0, 1.0, 0.0));
  float d = hash(i + vec3(1.0, 1.0, 0.0));
  float e = hash(i + vec3(0.0, 0.0, 1.0));
  float g = hash(i + vec3(1.0, 0.0, 1.0));
  float h = hash(i + vec3(0.0, 1.0, 1.0));
  float k = hash(i + vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y),
             mix(mix(e, g, f.x), mix(h, k, f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s / 0.96875;
}
// Granulação: células de plasma que "fervem"
float worley(vec3 p, float t) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  float d = 1.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 g = vec3(float(x), float(y), float(z));
        vec3 o = hash33(i + g);
        o = 0.5 + 0.5 * sin(t + 6.2831853 * o);
        vec3 r = g + o - f;
        d = min(d, dot(r, r));
      }
    }
  }
  return sqrt(d);
}
vec3 rotY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}
vec3 fire(float h) {
  vec3 c = mix(vec3(0.04, 0.0, 0.0), vec3(0.30, 0.025, 0.0), smoothstep(0.0, 0.22, h));
  c = mix(c, vec3(0.78, 0.17, 0.0), smoothstep(0.18, 0.48, h));
  c = mix(c, vec3(1.0, 0.52, 0.04), smoothstep(0.42, 0.72, h));
  c = mix(c, vec3(1.0, 0.85, 0.34), smoothstep(0.68, 0.92, h));
  c = mix(c, vec3(1.0, 0.97, 0.82), smoothstep(0.9, 1.1, h));
  return c;
}
vec3 sunSurface(vec2 v, float r) {
  float z = sqrt(max(1.0 - r * r, 0.0));
  vec3 sp = rotY(vec3(v, z), uTime * 0.03);   // rotação lenta da esfera
  float t = uTime;
  float w1 = fbm(sp * 2.0 + vec3(0.0, 0.0, t * 0.03));
  float w2 = fbm(sp * 2.6 - vec3(t * 0.025, 0.0, 0.0) + 7.3);
  float swirl = fbm(sp * 2.8 + 2.6 * vec3(w1, w2, w1 * w2));   // redemoinhos (deformação de domínio)
  float gr = worley(sp * 8.5, t * 0.5);
  float cells = 1.0 - smoothstep(0.05, 0.75, gr);              // núcleos brilhantes das células
  float ridge = 1.0 - abs(2.0 * fbm(sp * 5.0 + 3.0 * vec3(w2, w1, w2)) - 1.0);
  ridge = ridge * ridge * ridge * ridge;                       // filamentos finos
  float raw = swirl * 0.55 + cells * 0.32 + ridge * 0.22;
  float heat = (raw - 0.22) * 1.9;
  float limb = smoothstep(0.55, 1.0, r);                       // borda incandescente
  heat += limb * 0.32 + ridge * limb * 0.35 - (1.0 - r) * 0.14; // centro mais escuro
  return fire(heat);
}
// Faíscas que se soltam do limbo e somem
vec4 sparks(vec2 v, float pxR) {
  vec3 acc = vec3(0.0);
  float al = 0.0;
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float h1 = fract(fi * 0.618034 + 0.13);
    float h2 = fract(fi * 0.754877 + 0.31);
    float h3 = fract(fi * 0.569840 + 0.67);
    float life = fract(uTime * (0.10 + 0.14 * h2) + h3);
    float ang = h1 * 6.2831853 + sin(life * 4.0 + fi) * 0.08;
    float rad = 1.02 + life * (0.30 + 0.55 * h2);
    vec2 sp = rad * vec2(cos(ang), sin(ang));
    float size = max(0.022 + 0.02 * h3, 1.3 / pxR);
    float d = length(v - sp);
    float inten = (1.0 - life) * smoothstep(0.0, 0.1, life);
    float g = exp(-(d * d) / (size * size)) * inten;
    acc += vec3(1.0, 0.72 + 0.2 * h1, 0.28) * g;
    al = max(al, g);
  }
  return vec4(acc, al);
}
void main() {
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 p = frag / uRes * SCENE;
  vec2 v = (p - CENTER) / RADIUS;
  float r = length(v);
  float pxR = uRes.x / SCENE.x * RADIUS;
  float aa = 1.5 / pxR;

  float halo = 0.0;
  if (r > 0.98) halo = GLOW * exp(-(max(r, 1.0) - 1.0) * 3.4);
  vec4 o = vec4(vec3(1.0, 0.5, 0.1) * halo, halo);

  if (r < 1.0 + aa) {
    vec2 vv = r > 1.0 ? v / r : v;
    vec3 c = sunSurface(vv, min(r, 1.0));
    float a = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
    o = vec4(c * a + o.rgb * (1.0 - a), a + o.a * (1.0 - a));
  }
  if (r > 0.95 && r < 2.4) {
    vec4 s = sparks(v, pxR);
    o.rgb += s.rgb;
    o.a = max(o.a, s.a);
  }
  o.a = min(o.a, 1.0);
  gl_FragColor = vec4(min(o.rgb, vec3(o.a)), o.a);
}
`;

const SolCanvas = memo(function SolCanvas({ reduce }: { reduce: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: "low-power",
    });
    if (!gl) {
      setFalhou(true);
      return;
    }

    const build = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn("Shader do Sol:", gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    };
    const vs = build(gl.VERTEX_SHADER, SOL_VERT);
    const fs = build(gl.FRAGMENT_SHADER, SOL_FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) {
      setFalhou(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setFalhou(true);
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");

    const draw = (t: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    let raf = 0;
    let visible = true;
    const t0 = performance.now();
    const loop = () => {
      if (visible) draw((performance.now() - t0) / 1000 + 8);
      raf = requestAnimationFrame(loop);
    };

    let io: IntersectionObserver | undefined;
    let ro: ResizeObserver | undefined;
    if (reduce) {
      draw(12); // quadro único, sem animação
      if (typeof ResizeObserver !== "undefined") {
        ro = new ResizeObserver(() => draw(12));
        ro.observe(canvas);
      }
    } else {
      loop();
      if (typeof IntersectionObserver !== "undefined") {
        io = new IntersectionObserver(([e]) => {
          visible = e.isIntersecting;
        });
        io.observe(canvas);
      }
    }

    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      ro?.disconnect();
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
    };
  }, [reduce]);

  if (falhou) {
    // Sem WebGL: disco simples, para a cena nunca ficar sem Sol.
    return (
      <div
        className="absolute rounded-full"
        style={{
          left: "50%",
          top: "50%",
          width: `${((SUN_R * 2) / 400) * 100}%`,
          aspectRatio: "1",
          transform: "translate(-50%, -50%)",
          background: "radial-gradient(circle, #3A0800 0%, #B83A06 45%, #FF9A1F 85%, #FFD25A 100%)",
          boxShadow: "0 0 40px 8px rgba(255,140,30,0.35)",
        }}
      />
    );
  }
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
});

/* ───────── Cena: Sol, órbita, rastro e Terra ───────── */
const CenaSolar = memo(function CenaSolar({
  voltas,
  progress,
  reduce,
}: {
  voltas: number;
  progress: MotionValue<number>;
  reduce: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const names = ["ocean", "atmos", "rim", "spec", "shade", "clip", "land", "cloud"] as const;
  const ids = Object.fromEntries(names.map((n) => [n, `${uid}-${n}`])) as Record<(typeof names)[number], string>;

  const x = useTransform(progress, (v) => CX + RX * Math.cos(v * TAU));
  const y = useTransform(progress, (v) => CY + RY * Math.sin(v * TAU));
  const scale = useTransform(progress, (v) => 1 + 0.22 * Math.sin(v * TAU));
  const front = useTransform(progress, (v) => (Math.sin(v * TAU) >= 0 ? 1 : 0));
  const back = useTransform(progress, (v) => (Math.sin(v * TAU) >= 0 ? 0 : 1));
  const lightRot = useTransform(progress, (v) => {
    const ex = CX + RX * Math.cos(v * TAU);
    const ey = CY + RY * Math.sin(v * TAU);
    return (Math.atan2(CY - ey, CX - ex) * 180) / Math.PI - 180;
  });
  const arc = useTransform(progress, (v) => v - Math.floor(v));
  const ringGlow = useTransform(progress, (v) => Math.min(1, v) * 0.4);

  const earth = (visible: MotionValue<number>) => (
    <motion.g style={{ x, y, scale, opacity: visible }}>
      <CorpoTerra ids={ids} lightRot={lightRot} reduce={reduce} />
    </motion.g>
  );
  const fadeEarth = {
    initial: init(reduce, { opacity: 0 }),
    animate: { opacity: 1 },
    transition: { delay: reduce ? 0 : T.earth, duration: reduce ? 0 : 0.8 },
  };

  // Três camadas empilhadas com o mesmo viewBox: Terra (atrás) → Sol (canvas) → Terra (na frente).
  return (
    <div
      role="img"
      aria-label={`A Terra deu ${voltas.toFixed(2)} voltas ao redor do Sol`}
      className="relative w-full max-w-[540px]"
      style={{ aspectRatio: "400 / 260" }}
    >
      <svg aria-hidden="true" viewBox="0 0 400 260" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
        {/* ── Terra: oceano, atmosfera, continentes e nuvens procedurais ── */}
        <radialGradient id={ids.ocean} cx="40%" cy="38%" r="80%">
          <stop offset="0%" stopColor="#3C8CE8" />
          <stop offset="55%" stopColor="#1550B0" />
          <stop offset="100%" stopColor="#08265E" />
        </radialGradient>
        <radialGradient id={ids.atmos}>
          <stop offset="70%" stopColor="#6CB8FF" stopOpacity={0} />
          <stop offset="74%" stopColor="#6CB8FF" stopOpacity={0.5} />
          <stop offset="100%" stopColor="#6CB8FF" stopOpacity={0} />
        </radialGradient>
        <radialGradient id={ids.rim}>
          <stop offset="78%" stopColor="#8CC8FF" stopOpacity={0} />
          <stop offset="100%" stopColor="#8CC8FF" stopOpacity={0.5} />
        </radialGradient>
        <radialGradient id={ids.spec} cx="30%" cy="50%" r="22%">
          <stop offset="0%" stopColor="#fff" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#fff" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={ids.shade} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fff" stopOpacity={0.12} />
          <stop offset="38%" stopColor="#000" stopOpacity={0} />
          <stop offset="62%" stopColor="#020618" stopOpacity={0.35} />
          <stop offset="85%" stopColor="#020618" stopOpacity={0.8} />
          <stop offset="100%" stopColor="#020618" stopOpacity={0.9} />
        </linearGradient>
        <clipPath id={ids.clip}>
          <circle r={EARTH_R} />
        </clipPath>
        <filter id={ids.land} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.028 0.045" numOctaves="4" seed="11" stitchTiles="stitch" />
          <feColorMatrix type="matrix" values="0.55 0 0 0 0.12  0 0.45 0 0 0.3  0 0 0.2 0 0.08  0 0 0 16 -8.3" />
        </filter>
        <filter id={ids.cloud} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 0.07" numOctaves="4" seed="4" stitchTiles="stitch" />
          <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 7 -3.1" />
        </filter>
        </defs>

        {/* Órbita delicada, desenhada ao surgir */}
        <motion.path
          d={ORBIT_PATH}
          fill="none"
          stroke="#fff"
          strokeOpacity={0.14}
          strokeWidth={0.8}
          initial={init(reduce, { pathLength: 0 })}
          animate={{ pathLength: 1 }}
          transition={{ delay: reduce ? 0 : T.orbit, duration: reduce ? 0 : 1.3, ease: "easeInOut" }}
        />

        {/* Voltas completas acendem a órbita; o arco brilhante é a volta atual */}
        <motion.path d={ORBIT_PATH} fill="none" stroke="#FFC857" strokeWidth={1.2} style={{ opacity: ringGlow }} />
        <motion.path d={ORBIT_PATH} fill="none" stroke="#FFC857" strokeOpacity={0.22} strokeWidth={5} strokeLinecap="round" style={{ pathLength: arc }} />
        <motion.path d={ORBIT_PATH} fill="none" stroke="#FFE3A3" strokeWidth={1.6} strokeLinecap="round" style={{ pathLength: arc }} />

        {/* Terra atrás do Sol */}
        <motion.g {...fadeEarth}>{earth(back)}</motion.g>
      </svg>

      {/* Sol realista (WebGL) */}
      <motion.div
        className="absolute inset-0"
        initial={init(reduce, { opacity: 0, scale: 0.3 })}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: reduce ? 0 : T.sun, duration: reduce ? 0 : 1.5, ease: "easeOut" }}
      >
        <SolCanvas reduce={reduce} />
      </motion.div>

      <svg aria-hidden="true" viewBox="0 0 400 260" className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible">
        {/* Terra na frente do Sol */}
        <motion.g {...fadeEarth}>{earth(front)}</motion.g>
      </svg>
    </div>
  );
});

/* ───────── Indicadores ───────── */
const rotulo = "text-[10px] font-semibold uppercase tracking-[0.28em] text-white/55";

function Numero({ value }: { value: MotionValue<number | string> }) {
  return <motion.span className="tabular-nums">{value}</motion.span>;
}

function plural(n: number, um: string, varios: string) {
  return n === 1 ? um : varios;
}

/* ───────── Seção ───────── */
export function VoltasAoSolView({ totalDias = 0 }: { totalDias?: number }) {
  const reduce = !!useReducedMotion();
  const tempo = useMemo(() => calcularTempoJuntos(totalDias), [totalDias]);
  const seed = useMemo(() => hashString(String(totalDias)), [totalDias]);

  // Duração da corrida orbital: mais voltas, um pouco mais de tempo (limitado).
  const dur = Math.min(7, 3 + tempo.voltas * 0.35);

  const progress = useProgress(tempo.voltas, T.run, dur, reduce);
  const inteiras = useTransform(progress, (v) => Math.floor(v + 1e-6));
  const pct = useTransform(progress, (v) => Math.min(99, Math.floor((v - Math.floor(v + 1e-6)) * 100)));

  const anosMv = useProgress(tempo.anos, T.run, dur, reduce);
  const mesesMv = useProgress(tempo.meses, T.run, dur, reduce);
  const diasMv = useProgress(tempo.dias, T.run, dur, reduce);
  const totalMv = useProgress(tempo.totalDias, T.run, dur, reduce);
  const anos = useTransform(anosMv, (v) => Math.round(v));
  const meses = useTransform(mesesMv, (v) => Math.round(v));
  const dias = useTransform(diasMv, (v) => Math.round(v));
  const total = useTransform(totalMv, (v) => Math.round(v).toLocaleString("pt-BR"));

  const aparece = (delay: number) => ({
    initial: init(reduce, { opacity: 0, y: 12 }),
    animate: { opacity: 1, y: 0 },
    transition: { delay: reduce ? 0 : delay, duration: reduce ? 0 : 0.9, ease: "easeOut" as const },
  });

  return (
    <section
      aria-label="Voltas ao Sol"
      className="relative isolate -mx-4 -mb-4 flex h-[calc(100%+1rem)] min-h-[560px] select-none flex-col overflow-hidden text-white"
      style={{ background: BG }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse 80% 40% at 50% 28%, rgba(40,30,90,0.35), transparent 70%)" }}
      />
      <Estrelas seed={seed} reduce={reduce} />

      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-2 pt-4">
        <CenaSolar voltas={tempo.voltas} progress={progress} reduce={reduce} />
      </div>

      <div className="relative z-10 px-5 pb-8">
        {/* VOLTAS AO SOL */}
        <motion.div className="text-center" {...aparece(T.run)}>
          <p className={rotulo}>Voltas ao Sol</p>
          <p className="mt-1 text-[clamp(64px,22vw,96px)] font-black leading-none">
            <Numero value={inteiras} />
          </p>
          <p className="mt-2 text-xs font-medium tracking-wide text-white/65">
            + <Numero value={pct} />% da volta atual
          </p>
        </motion.div>

        <div className="mx-auto mt-6 grid w-full max-w-md grid-cols-[1.6fr_1fr] gap-3">
          {/* TEMPO JUNTOS */}
          <motion.div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-4 text-center" {...aparece(T.run + 0.25)}>
            <p className={rotulo}>Tempo juntos</p>
            <div className="mt-3 flex items-start justify-center gap-4">
              {[
                { v: anos, n: tempo.anos, u: "ano", p: "anos" },
                { v: meses, n: tempo.meses, u: "mês", p: "meses" },
                { v: dias, n: tempo.dias, u: "dia", p: "dias" },
              ].map((i) => (
                <div key={i.p} className="flex flex-col items-center">
                  <span className="text-2xl font-bold leading-none">
                    <Numero value={i.v} />
                  </span>
                  <span className="mt-1 text-[10px] uppercase tracking-wider text-white/50">
                    {plural(i.n, i.u, i.p)}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* DIAS JUNTOS */}
          <motion.div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-4 text-center" {...aparece(T.run + 0.45)}>
            <p className={rotulo}>Dias juntos</p>
            <p className="mt-3 text-2xl font-bold leading-none">
              <Numero value={total} />
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}