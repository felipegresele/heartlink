/**
 * QuizCoracao — quiz com coração 3D que se enche de vermelho conforme os acertos.
 *
 * Arquivo único. Uso no componente pai:
 *   import { QuizCoracao } from "./quiz-coracao";
 *   {secao === "quiz" && <QuizCoracao items={data.quiz} />}
 *
 * Dependências: three, @react-three/fiber, framer-motion (+ @types/three).
 */
import {
  Component,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Canvas,
  useFrame,
  useThree,
  type ThreeElements,
} from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  AnimatePresence,
  animate,
  motion,
  useReducedMotion,
} from "framer-motion";
import type { RetrospectiveData } from "../../../../../../schema/retrospectiva";

// Registra os elementos do R3F (<mesh>, <group>...) no JSX do React 19.
// Necessário com @react-three/fiber v8; com a v9 é redundante e inofensivo.
declare module "react" {
  namespace JSX {
    interface IntrinsicElements extends ThreeElements {}
  }
}
/**
 * Matemática do preenchimento (sem dependência de three.js).
 *
 * Problema: um coração é mais largo em cima do que embaixo. Se o vermelho
 * subisse "linearmente pela altura", 50% de altura NÃO seria metade do coração.
 *
 * Solução: medimos quanto "material" existe em cada altura (a área de cada
 * fatia horizontal), montamos a curva cumulativa "fração abaixo da altura y" e
 * a invertemos. `limiarPara(0.3)` devolve a altura y em que exatamente 30% do
 * coração fica abaixo — é esse y que o shader usa. No coração 3D a medida é o
 * VOLUME (correto para um objeto que gira 360°); no fallback 2D é a área.
 */

type Ponto = readonly [number, number];

interface PerfilCoracao {
  /** Contorno em sentido anti-horário, com y para cima, altura total = 2.4. */
  contorno: Ponto[];
  /** Ponto interno de onde o contorno é "visível" (usado para facetar). */
  centro: Ponto;
  yMin: number;
  yMax: number;
  /** preenchimento (0..1) → altura y onde essa fração fica abaixo. */
  limiarPara: (preenchimento: number) => number;
  /** altura y → fração (0..1) que fica abaixo dela. */
  fracaoAbaixo: (y: number) => number;
}

const ALTURA_TOTAL = 2.4;

/** secoes[i] = quantidade de material na fatia i (de baixo para cima). */
function criarCurva(yMin: number, yMax: number, secoes: ArrayLike<number>) {
  const amostras = secoes.length;
  const passo = (yMax - yMin) / amostras;
  const cum = new Float64Array(amostras + 1);
  for (let i = 0; i < amostras; i++) cum[i + 1] = cum[i] + secoes[i];
  const total = cum[amostras];
  for (let i = 0; i <= amostras; i++) cum[i] /= total;

  function limiarPara(preenchimento: number): number {
    if (preenchimento <= 0) return yMin;
    if (preenchimento >= 1) return yMax;
    let lo = 0;
    let hi = amostras;
    while (lo < hi) {
      const meio = (lo + hi) >> 1;
      if (cum[meio] >= preenchimento) hi = meio;
      else lo = meio + 1;
    }
    const i = Math.max(1, lo);
    const faixa = cum[i] - cum[i - 1];
    const t = faixa > 0 ? (preenchimento - cum[i - 1]) / faixa : 0;
    return yMin + (i - 1 + t) * passo;
  }

  function fracaoAbaixo(y: number): number {
    if (y <= yMin) return 0;
    if (y >= yMax) return 1;
    const pos = (y - yMin) / passo;
    const i = Math.floor(pos);
    return cum[i] + (cum[i + 1] - cum[i]) * (pos - i);
  }

  return { limiarPara, fracaoAbaixo };
}

function areaAssinada(p: Ponto[]): number {
  let soma = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    soma += a[0] * b[1] - b[0] * a[1];
  }
  return soma / 2;
}

/** Soma dos trechos internos do polígono na linha horizontal y (regra par-ímpar). */
function larguraEm(p: Ponto[], y: number): number {
  const xs: number[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
      xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
  }
  xs.sort((m, n) => m - n);
  let largura = 0;
  for (let i = 0; i + 1 < xs.length; i += 2) largura += xs[i + 1] - xs[i];
  return largura;
}

/** Perfil 2D (usado só pelo fallback SVG). */
function criarPerfilCoracao(
  pontosContorno = 56,
  amostras = 512,
): PerfilCoracao {
  const bruto: Ponto[] = [];
  for (let i = 0; i < pontosContorno; i++) {
    const t = (i / pontosContorno) * Math.PI * 2;
    bruto.push([
      16 * Math.sin(t) ** 3,
      13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t),
    ]);
  }

  const ys = bruto.map((p) => p[1]);
  const minBruto = Math.min(...ys);
  const maxBruto = Math.max(...ys);
  const escala = ALTURA_TOTAL / (maxBruto - minBruto);
  const cy = (maxBruto + minBruto) / 2;

  const contorno: Ponto[] = bruto.map(([x, y]) => [
    x * escala,
    (y - cy) * escala,
  ]);
  if (areaAssinada(contorno) < 0) contorno.reverse();

  const yMin = Math.min(...contorno.map((p) => p[1]));
  const yMax = Math.max(...contorno.map((p) => p[1]));
  const centro: Ponto = [0, (0 - cy) * escala];

  const passo = (yMax - yMin) / amostras;
  const secoes = new Float64Array(amostras);
  for (let i = 0; i < amostras; i++) {
    secoes[i] = larguraEm(contorno, yMin + (i + 0.5) * passo) * passo;
  }
  const { limiarPara, fracaoAbaixo } = criarCurva(yMin, yMax, secoes);

  return { contorno, centro, yMin, yMax, limiarPara, fracaoAbaixo };
}

// ─────────────────────────────────────────────────────────────────────────────
// Coração 3D volumétrico
//
// Superfície implícita clássica do coração "gordinho":
//   (x² + 9/4·y² + z² − 1)³ − x²·z³ − 9/80·y²·z³ = 0     (z = eixo vertical)
// A malha é obtida lançando raios do centro em uma grade esférica e achando
// onde cada raio cruza a superfície. Normais suaves dão o brilho de gema
// polida. Mude FACETADO para true para um visual de cristal lapidado.
// ─────────────────────────────────────────────────────────────────────────────
const FACETADO = false;
const SEGMENTOS_AZIMUTE = FACETADO ? 36 : 96;
const SEGMENTOS_POLAR = FACETADO ? 24 : 64;

/** <= 0 dentro do coração. Argumentos: x, profundidade, vertical. */
function implicito(x: number, prof: number, vert: number): number {
  const a = x * x + 2.25 * prof * prof + vert * vert - 1;
  const v3 = vert * vert * vert;
  return a * a * a - x * x * v3 - 0.1125 * prof * prof * v3;
}

/** Primeiro cruzamento da superfície ao longo de uma direção (passo + bisseção). */
function raioNaSuperficie(dx: number, dp: number, dv: number): number {
  const passo = 0.02;
  let r = 0;
  while (
    r < 2.2 &&
    implicito(dx * (r + passo), dp * (r + passo), dv * (r + passo)) <= 0
  ) {
    r += passo;
  }
  let lo = r;
  let hi = r + passo;
  for (let k = 0; k < 24; k++) {
    const m = (lo + hi) / 2;
    if (implicito(dx * m, dp * m, dv * m) <= 0) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

interface Coracao3D {
  geometry: THREE.BufferGeometry;
  centro: Ponto;
  yMin: number;
  yMax: number;
  limiarPara: (preenchimento: number) => number;
}

function criarCoracao3D(): Coracao3D {
  const NP = SEGMENTOS_AZIMUTE;
  const NT = SEGMENTOS_POLAR;
  const total = 2 + (NT - 1) * NP;
  const pos = new Float32Array(total * 3);

  // coordenadas da fórmula (x, prof, vert) → cena (x, y = vert, z = prof)
  const colocar = (i: number, dx: number, dp: number, dv: number) => {
    const r = raioNaSuperficie(dx, dp, dv);
    pos[i * 3] = dx * r;
    pos[i * 3 + 1] = dv * r;
    pos[i * 3 + 2] = dp * r;
  };

  colocar(0, 0, 0, 1); // polo de cima (o "vale" entre os lóbulos)
  for (let i = 1; i < NT; i++) {
    const th = (i * Math.PI) / NT;
    for (let j = 0; j < NP; j++) {
      const ph = (j * 2 * Math.PI) / NP;
      colocar(
        1 + (i - 1) * NP + j,
        Math.sin(th) * Math.cos(ph),
        Math.sin(th) * Math.sin(ph),
        Math.cos(th),
      );
    }
  }
  colocar(total - 1, 0, 0, -1); // ponta de baixo

  const anel = (i: number, j: number) => 1 + (i - 1) * NP + (j % NP);
  const idx: number[] = [];
  for (let j = 0; j < NP; j++) idx.push(0, anel(1, j), anel(1, j + 1));
  for (let i = 1; i < NT - 1; i++) {
    for (let j = 0; j < NP; j++) {
      const a = anel(i, j);
      const b = anel(i, j + 1);
      const c = anel(i + 1, j);
      const d = anel(i + 1, j + 1);
      idx.push(a, c, b, b, c, d);
    }
  }
  for (let j = 0; j < NP; j++) {
    idx.push(total - 1, anel(NT - 1, j + 1), anel(NT - 1, j));
  }

  // garante faces voltadas para fora (volume com sinal positivo)
  let volume = 0;
  for (let k = 0; k < idx.length; k += 3) {
    const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3];
    volume +=
      pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) -
      pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) +
      pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  if (volume < 0) {
    for (let k = 0; k < idx.length; k += 3) {
      const tmp = idx[k + 1];
      idx[k + 1] = idx[k + 2];
      idx[k + 2] = tmp;
    }
  }

  // curva do preenchimento por VOLUME: área de cada fatia horizontal
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < total; i++) {
    minY = Math.min(minY, pos[i * 3 + 1]);
    maxY = Math.max(maxY, pos[i * 3 + 1]);
  }
  const FATIAS = 256;
  const GX = 64;
  const GP = 48;
  const secoes = new Float64Array(FATIAS);
  for (let k = 0; k < FATIAS; k++) {
    const vert = minY + ((k + 0.5) * (maxY - minY)) / FATIAS;
    let dentro = 0;
    for (let a = 0; a < GX; a++) {
      const x = -1.3 + ((a + 0.5) * 2.6) / GX;
      for (let b = 0; b < GP; b++) {
        const prof = -0.8 + ((b + 0.5) * 1.6) / GP;
        if (implicito(x, prof, vert) <= 0) dentro++;
      }
    }
    secoes[k] = dentro;
  }

  // normaliza: altura 2.4 e centrado na origem
  const esc = ALTURA_TOTAL / (maxY - minY);
  const cy = (maxY + minY) / 2;
  for (let i = 0; i < total; i++) {
    pos[i * 3] *= esc;
    pos[i * 3 + 1] = (pos[i * 3 + 1] - cy) * esc;
    pos[i * 3 + 2] *= esc;
  }
  const yMin = (minY - cy) * esc;
  const yMax = (maxY - cy) * esc;
  const { limiarPara } = criarCurva(yMin, yMax, secoes);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return { geometry, centro: [0, 0], yMin, yMax, limiarPara };
}

const PERFIL_FALLBACK = criarPerfilCoracao();
const { contorno, centro, yMin, yMax } = PERFIL_FALLBACK;

const xs = contorno.map((p) => p[0]);
const X_MIN = Math.min(...xs);
const X_MAX = Math.max(...xs);
const PAD = 0.2;

const VIEWBOX = `${X_MIN - PAD} ${-yMax - PAD} ${X_MAX - X_MIN + PAD * 2} ${yMax - yMin + PAD * 2}`;
const CAMINHO =
  "M" +
  contorno.map(([x, y]) => `${x.toFixed(3)} ${(-y).toFixed(3)}`).join("L") +
  "Z";

// facetas: triângulos do centro até pares de pontos do contorno, alternando claro/escuro
const FACETAS = contorno
  .filter((_, i) => i % 2 === 0)
  .map((p, i, arr) => {
    const q = arr[(i + 1) % arr.length];
    return {
      pontos: `${centro[0]},${-centro[1]} ${p[0]},${-p[1]} ${q[0]},${-q[1]}`,
      claro: i % 2 === 0,
    };
  });

function CoracaoFallback({
  preenchimento,
  sinalAcerto = 0,
  reducedMotion = false,
}: {
  preenchimento: number;
  sinalAcerto?: number;
  reducedMotion?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const p = Math.min(1, Math.max(0, preenchimento));
  const limiar = PERFIL_FALLBACK.limiarPara(p); // mesma curva do shader → mesmo percentual

  return (
    <svg viewBox={VIEWBOX} className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b9bcc6" />
          <stop offset="0.55" stopColor="#6c6f7a" />
          <stop offset="1" stopColor="#3e414b" />
        </linearGradient>
        <linearGradient id={`${uid}-r`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4466" />
          <stop offset="0.55" stopColor="#c4122f" />
          <stop offset="1" stopColor="#6e0519" />
        </linearGradient>
        <clipPath id={`${uid}-c`}>
          <motion.rect
            x={X_MIN - PAD}
            width={X_MAX - X_MIN + PAD * 2}
            initial={false}
            animate={{ y: -limiar, height: limiar - yMin + PAD }}
            transition={{
              duration: reducedMotion ? 0.2 : 1.1,
              ease: [0.22, 1, 0.36, 1],
            }}
          />
        </clipPath>
      </defs>

      <motion.g
        key={sinalAcerto}
        initial={sinalAcerto && !reducedMotion ? { scale: 1.06 } : false}
        animate={{ scale: 1 }}
        transition={{ duration: 0.6 }}
        style={{ transformBox: "fill-box", transformOrigin: "center" }}
      >
        <path d={CAMINHO} fill={`url(#${uid}-g)`} />
        <path d={CAMINHO} fill={`url(#${uid}-r)`} clipPath={`url(#${uid}-c)`} />
        {FACETAS.map((f, i) => (
          <polygon
            key={i}
            points={f.pontos}
            fill={f.claro ? "#fff" : "#000"}
            opacity={f.claro ? 0.07 : 0.1}
          />
        ))}
        <path
          d={CAMINHO}
          fill="none"
          stroke="#fff"
          strokeOpacity="0.22"
          strokeWidth="0.02"
        />
      </motion.g>
    </svg>
  );
}

interface CoracaoCenaProps {
  /** 0..1 — SEMPRE derivado de acertos / total no componente pai. */
  preenchimento: number;
  /** Contadores: cada incremento dispara o evento correspondente. */
  sinalAcerto: number;
  sinalErro: number;
  sinalCelebracao: number;
  reducedMotion: boolean;
  /** Velocidade do giro 360° em torno do eixo Y (rad/s). */
  giro: number;
  onContextLost?: () => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Shader: injeta o preenchimento no MeshPhysicalMaterial (mantém iluminação,
// reflexos e facetas do PBR; o vermelho é cor base + emissivo, não uma camada).
// A comparação usa a posição LOCAL do vértice, então o vermelho gira junto.
// ─────────────────────────────────────────────────────────────────────────────
const FRAG_DECL = /* glsl */ `
uniform float uFill;
uniform float uThreshold;
uniform float uBand;
uniform float uWaveY;
uniform float uWaveAmp;
uniform float uFlash;
uniform float uTime;
uniform vec3 uRubyDeep;
uniform vec3 uRubyLight;
varying vec3 vLocalPos;
`;

const FRAG_COLOR = /* glsl */ `
float edgeY = vLocalPos.y + (sin(vLocalPos.x * 4.0 + uTime * 0.9) + sin(vLocalPos.z * 5.0 - uTime * 0.7)) * 0.016;
float heartMask = 1.0 - smoothstep(uThreshold - uBand, uThreshold + uBand, edgeY);
heartMask *= smoothstep(0.0, 0.004, uFill);
heartMask = max(heartMask, smoothstep(0.996, 1.0, uFill));
float rubyTone = 0.5 + 0.5 * sin(vLocalPos.x * 2.3 + vLocalPos.y * 1.9 + vLocalPos.z * 2.7 + uTime * 0.35);
vec3 rubyColor = mix(uRubyDeep, uRubyLight, rubyTone);
diffuseColor.rgb = mix(diffuseColor.rgb, rubyColor, heartMask);
`;

const FRAG_EMISSIVE = /* glsl */ `
float bandD = (edgeY - uThreshold) / (uBand * 1.6);
float edgeGlow = exp(-bandD * bandD) * smoothstep(0.0, 0.01, uFill) * (1.0 - smoothstep(0.985, 0.998, uFill));
float waveD = (vLocalPos.y - uWaveY) / 0.2;
float wave = exp(-waveD * waveD) * uWaveAmp;
totalEmissiveRadiance += uRubyLight * heartMask * (0.14 + 0.1 * rubyTone);
totalEmissiveRadiance += vec3(1.0, 0.42, 0.5) * edgeGlow * 0.55;
totalEmissiveRadiance += vec3(1.0, 0.45, 0.55) * wave * (0.22 + 0.5 * heartMask);
totalEmissiveRadiance += uRubyLight * heartMask * uFlash * 1.1;
`;

type Uniformes = Record<string, { value: unknown }>;

function aplicarShader(material: THREE.MeshPhysicalMaterial, u: Uniformes) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vLocalPos;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvLocalPos = position;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAG_DECL}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>\n${FRAG_COLOR}`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.14, heartMask);",
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.3, heartMask);",
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>\n${FRAG_EMISSIVE}`,
      );
  };
  material.customProgramCacheKey = () => "coracao-preenchimento-v1";
}

// ─────────────────────────────────────────────────────────────────────────────
// Partículas sutis (um único Points, buffers reaproveitados, sem alocação por frame)
// ─────────────────────────────────────────────────────────────────────────────
const MAX_PARTICULAS = 180;

function criarTexturaPonto() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.35, "rgba(255,255,255,0.5)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function criarParticulas(perfil: { centro: Ponto }) {
  const pos = new Float32Array(MAX_PARTICULAS * 3);
  const cor = new Float32Array(MAX_PARTICULAS * 3);
  const vel = new Float32Array(MAX_PARTICULAS * 3);
  const tom = new Float32Array(MAX_PARTICULAS * 3);
  const vida = new Float32Array(MAX_PARTICULAS);

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  const corAttr = new THREE.BufferAttribute(cor, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  corAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", posAttr);
  geometry.setAttribute("color", corAttr);

  const mapa = criarTexturaPonto();
  const material = new THREE.PointsMaterial({
    size: 0.11,
    map: mapa,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  let tinhaVivas = false;

  function explodir(quantidade: number, forca: number) {
    let criadas = 0;
    for (let i = 0; i < MAX_PARTICULAS && criadas < quantidade; i++) {
      if (vida[i] > 0) continue;
      criadas++;
      const ang = Math.random() * Math.PI * 2;
      const raio = 0.5 + Math.random() * 0.7;
      const x = Math.cos(ang) * raio * 1.15;
      const dy = Math.sin(ang) * raio;
      const z = (Math.random() - 0.3) * 0.9;
      pos[i * 3] = x;
      pos[i * 3 + 1] = perfil.centro[1] + dy;
      pos[i * 3 + 2] = z;
      const len = Math.hypot(x, dy, z) || 1;
      const v = (0.5 + Math.random() * 1.1) * forca;
      vel[i * 3] = (x / len) * v;
      vel[i * 3 + 1] = (dy / len) * v + 0.25;
      vel[i * 3 + 2] = (z / len) * v;
      vida[i] = 0.7 + Math.random() * 0.3;
      const rosa = Math.random() < 0.65;
      tom[i * 3] = 1;
      tom[i * 3 + 1] = rosa ? 0.35 : 0.85;
      tom[i * 3 + 2] = rosa ? 0.5 : 0.9;
    }
    if (criadas > 0) tinhaVivas = true;
  }

  function atualizar(dt: number) {
    let vivas = 0;
    const arrasto = Math.exp(-1.6 * dt);
    for (let i = 0; i < MAX_PARTICULAS; i++) {
      if (vida[i] <= 0) continue;
      vida[i] -= dt * 0.9;
      if (vida[i] <= 0) {
        vida[i] = 0;
        cor[i * 3] = cor[i * 3 + 1] = cor[i * 3 + 2] = 0;
        continue;
      }
      vivas++;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      vel[i * 3] *= arrasto;
      vel[i * 3 + 1] *= arrasto;
      vel[i * 3 + 2] *= arrasto;
      const k = vida[i] * vida[i];
      cor[i * 3] = tom[i * 3] * k;
      cor[i * 3 + 1] = tom[i * 3 + 1] * k;
      cor[i * 3 + 2] = tom[i * 3 + 2] * k;
    }
    if (vivas > 0 || tinhaVivas) {
      posAttr.needsUpdate = true;
      corAttr.needsUpdate = true;
    }
    tinhaVivas = vivas > 0;
  }

  function descartar() {
    geometry.dispose();
    material.dispose();
    mapa.dispose();
  }

  return { geometry, material, explodir, atualizar, descartar };
}

// ─────────────────────────────────────────────────────────────────────────────
// Ambiente de reflexos procedural (sem baixar HDR externo)
// ─────────────────────────────────────────────────────────────────────────────
function AmbienteEstudio() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const sala = new RoomEnvironment();
    const alvo = pmrem.fromScene(sala, 0.04);
    scene.environment = alvo.texture;
    return () => {
      scene.environment = null;
      alvo.dispose();
      pmrem.dispose();
      sala.dispose?.();
    };
  }, [gl, scene]);
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// O coração
// ─────────────────────────────────────────────────────────────────────────────
function ModeloCoracao({
  preenchimento,
  sinalAcerto,
  sinalErro,
  sinalCelebracao,
  reducedMotion,
  giro,
}: CoracaoCenaProps) {
  const coracao = useMemo(() => criarCoracao3D(), []);
  const geometry = coracao.geometry;
  const u = useMemo(
    () => ({
      uFill: { value: 0 },
      uThreshold: { value: coracao.yMin },
      uBand: { value: 0.07 },
      uWaveY: { value: 99 },
      uWaveAmp: { value: 0 },
      uFlash: { value: 0 },
      uTime: { value: 0 },
      uRubyDeep: { value: new THREE.Color("#7d0620") },
      uRubyLight: { value: new THREE.Color("#e01438") },
    }),
    [coracao],
  );
  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({
      color: "#9a9da8",
      metalness: 0.82,
      roughness: 0.24,
      clearcoat: 1,
      clearcoatRoughness: 0.14,
      flatShading: FACETADO,
      envMapIntensity: 1.15,
    });
    aplicarShader(m, u);
    return m;
  }, [u]);
  const particulas = useMemo(() => criarParticulas(coracao), [coracao]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => particulas.descartar(), [particulas]);

  const grupo = useRef<THREE.Group>(null);
  const anel = useRef<THREE.Mesh>(null);
  const alvoRef = useRef(preenchimento);
  const reducedRef = useRef(reducedMotion);
  const giroRef = useRef(giro);
  const anim = useRef({
    exibido: 0,
    espera: 0,
    pulso: 0,
    flash: 0,
    respiro: 0,
    onda: -1,
    anelT: -1,
    velGiro: giro,
    angulo: 0,
    impulso: 0,
    celebrarPendente: false,
  });

  useEffect(() => {
    alvoRef.current = preenchimento;
  }, [preenchimento]);
  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);
  useEffect(() => {
    giroRef.current = giro;
  }, [giro]);

  // acerto: onda de energia + pulso + partículas; o vermelho sobe logo depois
  useEffect(() => {
    if (!sinalAcerto) return;
    const a = anim.current;
    a.espera = reducedRef.current ? 0 : 0.3;
    a.pulso = 1;
    a.impulso = reducedRef.current ? 0 : 2.2; // pequeno giro extra a cada acerto
    a.onda = reducedRef.current ? -1 : 0;
    particulas.explodir(reducedRef.current ? 0 : 28, 1);
  }, [sinalAcerto, particulas]);

  // erro: "respiro" neutro, sem tocar no preenchimento
  useEffect(() => {
    if (!sinalErro) return;
    anim.current.respiro = 1;
  }, [sinalErro]);

  // celebração (100%): espera o vermelho terminar de subir para disparar
  useEffect(() => {
    if (!sinalCelebracao) return;
    anim.current.celebrarPendente = true;
  }, [sinalCelebracao]);

  useFrame((state, dtBruto) => {
    const dt = Math.min(dtBruto, 0.05);
    const a = anim.current;
    const reduced = reducedRef.current;
    const t = state.clock.elapsedTime;
    u.uTime.value = t;

    // 1) preenchimento exibido segue o alvo (que é o percentual real)
    if (a.espera > 0) {
      a.espera -= dt;
    } else {
      const diff = alvoRef.current - a.exibido;
      if (Math.abs(diff) < 0.0004) a.exibido = alvoRef.current;
      else {
        const vel = (diff > 0 ? 2.4 : 7) * (reduced ? 2 : 1);
        a.exibido += diff * (1 - Math.exp(-vel * dt));
      }
    }
    u.uFill.value = a.exibido;
    u.uThreshold.value = coracao.limiarPara(a.exibido);

    // 2) celebração
    if (alvoRef.current < 0.99) a.celebrarPendente = false;
    if (a.celebrarPendente && a.espera <= 0 && a.exibido > 0.995) {
      a.celebrarPendente = false;
      a.flash = 1;
      a.pulso = 1.6;
      a.onda = reduced ? -1 : 0;
      a.anelT = reduced ? -1 : 0;
      particulas.explodir(reduced ? 0 : 120, 1.4);
    }

    // 3) onda de energia
    if (a.onda >= 0) {
      a.onda += dt / 0.95;
      if (a.onda >= 1) {
        a.onda = -1;
        u.uWaveAmp.value = 0;
      } else {
        const e = a.onda * a.onda * (3 - 2 * a.onda);
        u.uWaveY.value = THREE.MathUtils.lerp(
          coracao.yMin - 0.3,
          coracao.yMax + 0.3,
          e,
        );
        u.uWaveAmp.value = Math.sin(Math.PI * a.onda);
      }
    }

    // 4) pulso / flash / respiro
    a.pulso *= Math.exp(-dt * 3.4);
    a.flash *= Math.exp(-dt * 1.8);
    a.respiro *= Math.exp(-dt * 4);
    u.uFlash.value = a.flash;
    material.envMapIntensity = 1.15 + a.flash * 0.9;

    const batida = reduced ? 0 : 0.012 * Math.sin(t * 2.2);
    const g = grupo.current;
    if (g) {
      g.scale.setScalar(
        1 + a.pulso * (reduced ? 0.03 : 0.075) + batida - a.respiro * 0.03,
      );
      a.velGiro += (giroRef.current - a.velGiro) * (1 - Math.exp(-dt * 2));
      a.impulso *= Math.exp(-dt * 1.6);
      if (reduced) {
        g.rotation.set(0, 0, 0);
        g.position.y = 0;
      } else {
        // giro contínuo de 360° em torno do eixo vertical
        a.angulo = (a.angulo + (a.velGiro + a.impulso) * dt) % (Math.PI * 2);
        g.rotation.y = a.angulo;
        g.rotation.x = Math.sin(t * 0.31) * 0.06;
        g.position.y = Math.sin(t * 0.8) * 0.07;
      }
    }

    // 5) anel de choque (só na celebração)
    const r = anel.current;
    if (r) {
      const mat = r.material as THREE.MeshBasicMaterial;
      if (a.anelT >= 0) {
        a.anelT += dt / 1.1;
        if (a.anelT >= 1) {
          a.anelT = -1;
          mat.opacity = 0;
        } else {
          const e = 1 - Math.pow(1 - a.anelT, 3);
          r.scale.setScalar(0.8 + e * 3.2);
          mat.opacity = Math.pow(1 - a.anelT, 2) * 0.8;
        }
      }
    }

    particulas.atualizar(dt);
  });

  return (
    <>
      <group ref={grupo}>
        <mesh geometry={geometry} material={material} />
      </group>
      <mesh ref={anel} position={[0, 0, 0.3]}>
        <ringGeometry args={[0.96, 1, 96]} />
        <meshBasicMaterial
          color="#ff4d6d"
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <points
        geometry={particulas.geometry}
        material={particulas.material}
        frustumCulled={false}
      />
    </>
  );
}

function CoracaoCena(props: CoracaoCenaProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [visivel, setVisivel] = useState(true);

  // pausa o render quando o coração sai da tela
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisivel(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <motion.div
      ref={wrapRef}
      className="h-full w-full"
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        duration: props.reducedMotion ? 0.2 : 1.4,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      <Canvas
        dpr={[1, 1.75]}
        frameloop={visivel ? "always" : "never"}
        camera={{ position: [0, 0, 7], fov: 35 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            props.onContextLost?.();
          });
        }}
      >
        <AmbienteEstudio />
        <ambientLight intensity={0.25} color="#b9a7ff" />
        <directionalLight
          position={[3.5, 4, 5]}
          intensity={2.2}
          color="#fff4ee"
        />
        <directionalLight
          position={[-5, 1.5, -3]}
          intensity={3}
          color="#8b5cf6"
        />
        <directionalLight
          position={[3, -3, 2]}
          intensity={0.9}
          color="#ff3a5e"
        />
        <ModeloCoracao {...props} />
      </Canvas>
    </motion.div>
  );
}

function temWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ||
      canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext(); // devolve o contexto de teste
    return true;
  } catch {
    return false;
  }
}

class LimiteDeErro extends Component<
  { children: ReactNode; onError: () => void },
  { falhou: boolean }
> {
  state = { falhou: false };
  static getDerivedStateFromError() {
    return { falhou: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.falhou ? null : this.props.children;
  }
}

interface CoracaoHeroProps {
  /** 0..1 — derivado de acertos / total. */
  preenchimento: number;
  sinalAcerto: number;
  sinalErro: number;
  sinalCelebracao: number;
  giro: number;
}

function CoracaoHero({
  preenchimento,
  sinalAcerto,
  sinalErro,
  sinalCelebracao,
  giro,
}: CoracaoHeroProps) {
  const reduced = useReducedMotion() ?? false;
  const webgl = useMemo(temWebGL, []);
  const [falhou, setFalhou] = useState(false);
  const pct = Math.round(preenchimento * 100);

  return (
    <div
      role="img"
      aria-label={`Coração ${pct}% preenchido`}
      className="h-full w-full"
    >
      {webgl && !falhou ? (
        <LimiteDeErro onError={() => setFalhou(true)}>
          <CoracaoCena
            preenchimento={preenchimento}
            sinalAcerto={sinalAcerto}
            sinalErro={sinalErro}
            sinalCelebracao={sinalCelebracao}
            giro={giro}
            reducedMotion={reduced}
            onContextLost={() => setFalhou(true)}
          />
        </LimiteDeErro>
      ) : (
        <CoracaoFallback
          preenchimento={preenchimento}
          sinalAcerto={sinalAcerto}
          reducedMotion={reduced}
        />
      )}
    </div>
  );
}

type Fase = "intro" | "transition" | "quiz";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const LETRAS = ["A", "B", "C", "D", "E", "F"];
const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

function mensagemFinal(p: number) {
  if (p === 1) return "Conexão perfeita. Nenhum detalhe passou despercebido.";
  if (p >= 0.7) return "Você me conhece muito bem.";
  if (p >= 0.4) return "Ainda há muito para descobrir juntos.";
  return "O melhor é que ainda temos muito a descobrir.";
}

function Contador({
  valor,
  atraso,
  instantaneo,
}: {
  valor: number;
  atraso: number;
  instantaneo: boolean;
}) {
  const [v, setV] = useState(instantaneo ? valor : 0);
  useEffect(() => {
    if (instantaneo) {
      setV(valor);
      return;
    }
    const c = animate(0, valor, {
      duration: 1.4,
      delay: atraso,
      ease: "easeOut",
      onUpdate: (x) => setV(Math.round(x)),
    });
    return () => c.stop();
  }, [valor, atraso, instantaneo]);
  return <>{v}</>;
}

export function QuizCoracao({ items }: { items: RetrospectiveData["quiz"] }) {
  const reduced = useReducedMotion() ?? false;

  // ── estado original do quiz (lógica preservada) ──
  const [indice, setIndice] = useState(0);
  const [selecionada, setSelecionada] = useState<number | null>(null);
  const [acertos, setAcertos] = useState(0);
  const [finalizado, setFinalizado] = useState(false);

  // ── estado só da apresentação ──
  const [fase, setFase] = useState<Fase>("intro");
  const [sinalAcerto, setSinalAcerto] = useState(0);
  const [sinalErro, setSinalErro] = useState(0);
  const [sinalCelebracao, setSinalCelebracao] = useState(0);

  // medidas para dimensionar o coração (canvas com tamanho fixo; só o transform anima)
  const rootRef = useRef<HTMLDivElement>(null);
  const faseRef = useRef<Fase>("intro");
  const [largura, setLargura] = useState(0);
  const [alturaIntro, setAlturaIntro] = useState(0);
  const [altViewport, setAltViewport] = useState(() =>
    typeof window === "undefined" ? 800 : window.innerHeight,
  );

  useEffect(() => {
    faseRef.current = fase;
  }, [fase]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      setLargura(e.contentRect.width);
      if (faseRef.current === "intro") setAlturaIntro(e.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const f = () => setAltViewport(window.innerHeight);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  // transition → quiz
  useEffect(() => {
    if (fase !== "transition") return;
    const id = setTimeout(() => setFase("quiz"), reduced ? 250 : 1100);
    return () => clearTimeout(id);
  }, [fase, reduced]);

  const total = items.length;

  // O percentual do coração é SEMPRE derivado: nunca é um estado próprio.
  const percentual = useMemo(
    () => (total ? acertos / total : 0),
    [acertos, total],
  );

  if (!total) return null;

  const pergunta = items[indice];
  const ultima = indice === total - 1;
  const respondida = selecionada !== null;
  const acertou = respondida && selecionada === pergunta.respostaCorreta;

  function responder(opcaoIdx: number) {
    if (selecionada !== null || fase !== "quiz") return; // trava depois de responder
    setSelecionada(opcaoIdx);
    if (opcaoIdx === pergunta.respostaCorreta) {
      setAcertos((prev) => prev + 1);
      setSinalAcerto((s) => s + 1);
    } else {
      setSinalErro((s) => s + 1);
    }
  }

  function proxima() {
    if (ultima) {
      setFinalizado(true);
      if (acertos === total) setSinalCelebracao((s) => s + 1);
      return;
    }
    setIndice((prev) => prev + 1);
    setSelecionada(null);
  }

  function reiniciar() {
    setIndice(0);
    setSelecionada(null);
    setAcertos(0);
    setFinalizado(false);
    setFase("quiz");
  }

  // ── layout do coração ──
  const S = clamp(
    Math.min((largura || 300) * 0.92, altViewport * 0.4, 340),
    200,
    340,
  );
  const emIntro = fase === "intro" && !finalizado;
  const escalaMini = Math.min(1, 190 / S);
  const alturaCaixa = finalizado ? S * 0.86 : emIntro ? S : 128;
  const escala = finalizado ? 0.86 : emIntro ? 1 : escalaMini;
  const giro = emIntro ? 0.55 : finalizado ? 0.6 : 0.8;
  const padIntro = clamp((alturaIntro - (S + 250)) / 2, 8, 90);
  const dur = reduced ? 0.2 : 1.1;

  const pct = Math.round(percentual * 100);
  const progresso = (indice + (respondida ? 1 : 0)) / total;

  return (
    <div
      ref={rootRef}
      data-fase={finalizado ? "result" : fase}
      className="relative flex min-h-full w-full flex-col items-center overflow-hidden rounded-3xl px-5 pb-6"
      style={{
        background:
          "radial-gradient(120% 70% at 50% 8%, #2b1357 0%, #150a2e 48%, #07030f 100%)",
      }}
    >
      {/* luz ambiente: cresce de leve com o percentual real */}
      <motion.div
        aria-hidden="true"
        initial={false}
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{
          background:
            "radial-gradient(60% 60% at 50% 34%, rgba(224,20,56,0.55) 0%, rgba(224,20,56,0) 70%)",
        }}
        animate={{ opacity: 0.08 + percentual * 0.3 }}
        transition={{ duration: 1.2 }}
      />

      <motion.div
        initial={false}
        animate={{ height: emIntro ? padIntro : 8 }}
        transition={{ duration: dur, ease: EASE }}
      />

      {/* ── coração persistente: o Canvas nunca remonta ── */}
      <motion.div
        className="pointer-events-none relative z-0 flex w-full shrink-0 items-center justify-center"
        initial={false}
        animate={{ height: alturaCaixa }}
        transition={{ duration: dur, ease: EASE }}
      >
        <motion.div
          className="shrink-0"
          style={{ width: S, height: S }}
          initial={false}
          animate={{ scale: escala }}
          transition={{ duration: dur, ease: EASE }}
        >
          <CoracaoHero
            preenchimento={percentual}
            sinalAcerto={sinalAcerto}
            sinalErro={sinalErro}
            sinalCelebracao={sinalCelebracao}
            giro={giro}
          />
        </motion.div>
      </motion.div>

      {/* ── conteúdo: intro, quiz e resultado dividem a mesma célula ── */}
      <div className="relative z-10 grid w-full">
        <AnimatePresence>
          {emIntro && (
            <motion.div
              key="intro"
              className="col-start-1 row-start-1 flex flex-col items-center text-center"
              initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
              animate={{
                opacity: 1,
                y: 0,
                filter: "blur(0px)",
                transition: {
                  duration: 0.9,
                  delay: reduced ? 0 : 1.2,
                  ease: EASE,
                },
              }}
              exit={{
                opacity: 0,
                y: -14,
                filter: "blur(8px)",
                transition: { duration: 0.5 },
              }}
            >
              <span className="pl-[0.5em] text-xs font-light tracking-[0.5em] text-white/50">
                QUIZ
              </span>
              <h2 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-white">
                Quanto você me conhece?
              </h2>
              <p className="mt-3 max-w-[18rem] text-sm leading-relaxed text-white/55">
                Descubra o quanto vocês conhecem um ao outro.
              </p>
              <button
                onClick={() => setFase("transition")}
                className="mt-7 rounded-full border border-white/20 bg-white/[0.07] px-7 py-3 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:border-rose-300/50 hover:bg-white/[0.12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300"
              >
                Começar experiência
              </button>
            </motion.div>
          )}

          {!emIntro && !finalizado && (
            <motion.div
              key="quiz"
              className="col-start-1 row-start-1 w-full space-y-4"
              style={{ pointerEvents: fase === "quiz" ? "auto" : "none" }}
              initial={{ opacity: 0, y: 24 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: {
                  duration: 0.8,
                  delay: reduced ? 0 : 0.45,
                  ease: EASE,
                },
              }}
              exit={{ opacity: 0, y: -12, transition: { duration: 0.35 } }}
            >
              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-xs text-white/45">
                  <span>
                    Pergunta {indice + 1}
                    <span className="text-white/25"> de {total}</span>
                  </span>
                  <span>
                    <span className="font-semibold text-white/80">{pct}%</span>{" "}
                    de acertos
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Progresso do quiz"
                  aria-valuemin={0}
                  aria-valuemax={total}
                  aria-valuenow={indice + (respondida ? 1 : 0)}
                  className="h-[2px] w-full overflow-hidden rounded-full bg-white/10"
                >
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-violet-400 to-rose-400"
                    initial={false}
                    animate={{ width: `${progresso * 100}%` }}
                    transition={{ duration: 0.6, ease: EASE }}
                  />
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={pergunta.id}
                  data-estado={
                    !respondida
                      ? "aguardando"
                      : acertou
                        ? "correct"
                        : "incorrect"
                  }
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="space-y-3"
                >
                  <p className="text-lg font-semibold leading-snug text-white">
                    {pergunta.pergunta}
                  </p>

                  <div className="space-y-2">
                    {pergunta.opcoes.map((opcao, idx) => {
                      const ehCorreta = idx === pergunta.respostaCorreta;
                      const ehSelecionada = idx === selecionada;

                      let estilo =
                        "border-white/[0.12] bg-white/[0.05] text-white/90 hover:border-white/30 hover:bg-white/[0.09]";
                      let letra = "border-white/20 text-white/60";
                      if (respondida && ehCorreta) {
                        estilo =
                          "border-emerald-300/60 bg-emerald-300/10 text-emerald-100";
                        letra = "border-emerald-300/60 text-emerald-200";
                      } else if (respondida && ehSelecionada && !ehCorreta) {
                        estilo =
                          "border-rose-300/50 bg-rose-300/10 text-rose-100";
                        letra = "border-rose-300/50 text-rose-200";
                      } else if (respondida) {
                        estilo =
                          "border-white/[0.08] bg-white/[0.03] text-white/40";
                        letra = "border-white/10 text-white/30";
                      }

                      return (
                        <button
                          key={idx}
                          onClick={() => responder(idx)}
                          disabled={respondida}
                          className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-medium backdrop-blur-md transition-colors duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 ${estilo}`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${letra}`}
                          >
                            {LETRAS[idx] ?? idx + 1}
                          </span>
                          <span>{opcao}</span>
                        </button>
                      );
                    })}
                  </div>

                  {respondida && (
                    <motion.p
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      aria-live="polite"
                      className="text-center text-xs text-white/55"
                    >
                      {acertou
                        ? "Isso! O coração ganhou mais vida."
                        : "Quase! O que já foi conquistado continua com você."}
                    </motion.p>
                  )}

                  {respondida && (
                    <button
                      onClick={proxima}
                      className="w-full rounded-2xl bg-gradient-to-r from-rose-600 to-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-rose-950/40 transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300"
                    >
                      {ultima ? "Ver resultado" : "Próxima pergunta"}
                    </button>
                  )}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          )}

          {finalizado && (
            <motion.div
              key="result"
              className="col-start-1 row-start-1 flex flex-col items-center text-center"
              initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
              animate={{
                opacity: 1,
                y: 0,
                filter: "blur(0px)",
                transition: {
                  duration: 0.9,
                  delay: reduced ? 0 : 0.5,
                  ease: EASE,
                },
              }}
            >
              <p className="text-xs text-white/50">Resultado do quiz</p>
              <p className="mt-1 text-6xl font-semibold tracking-tight text-white">
                <Contador valor={pct} atraso={0.6} instantaneo={reduced} />
                <span className="text-3xl text-white/50">%</span>
              </p>
              <p className="mt-2 text-base font-medium text-rose-200">
                {acertos} de {total} acertos
              </p>
              <p className="mt-3 max-w-[18rem] text-sm leading-relaxed text-white/60">
                {mensagemFinal(percentual)}
              </p>
              <button
                onClick={reiniciar}
                className="mt-6 text-xs font-semibold text-white/50 underline underline-offset-4 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300"
              >
                Refazer o quiz
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default QuizCoracao;