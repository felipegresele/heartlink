# Enigma: Carrossel de Cartas em Cenário Único — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reescrever a seção enigma como um carrossel de cartas físicas em cena única — carta grande centralizada, vizinhas espiando, número em destaque, setas/swipe e coreografia de abertura in-place.

**Architecture:** Trilho contínuo com MotionValue (`useMotionValue` + `animate` spring) sobre um palco local com o gradiente roxo atual; profundidade (escala/opacidade/rotação) por carta derivada de `useTransform` do offset do trilho. Estado local (`Set<string>` de abertas + índice) inalterado em semântica. Portal, overlay e grade de miniaturas removidos.

**Tech Stack:** React 19 + framer-motion 12 (já no projeto) + Tailwind v4 + react-icons. Sem dependências novas.

**Spec:** `docs/superpowers/specs/2026-12-10-enigma-carrossel-design.md`

## Global Constraints

- Tocar apenas em `src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx` (o import em `page-ready-template-padrao.tsx` não muda: `EnigmaView({ items })` export idêntico)
- Sem dependências novas; sem alterações em `src/schema/retrospectiva.ts`; `EnigmaItem = { id: string; texto: string; revelado: boolean }`, ≤ 6 cartas
- Manter constantes de identidade: `TITULO_CARTA`, `ASSINATURA`, `PAPEL #f4ece1`, `TINTA #2a1630`, `ROSA #ff4d88`, `LACRE_BG`, `FUNDO_OVERLAY`, `ABA_FRENTE`, `ABA_VERSO`, fonte `'Caveat', cursive`
- Respeitar `prefers-reduced-motion` (via `useReducedMotion` do framer-motion): sem loops (lacre pulsante, corações flutuantes, brilho) e springs → tween ≤ 0.25s
- Acessibilidade: setas com `aria-label` ("Carta anterior" / "Próxima carta"), botão do lacre mantém `aria-label="Abrir carta"`
- O template roda a seção dentro de container com `overflow-y-auto`: o trilho precisa de `touch-action: pan-y` para não roubar o scroll vertical

## Review Focus

1. **Drag em celular vs. scroll vertical do template** — arrastro horizontal não pode impedir o scroll vertical da página: com `touch-action: pan-y` no trilho o gesto horizontal é capturado e o vertical passa. (Verificação manual, Task 2, passo "walkthrough".)
2. **Navegação durante a coreografia** — nos ~1,6s da abertura, setas/drag/pontos ignoram cliques/swipes (travado) e reabrem depois; nada quebra se o usuário insistir. (Task 3.)
3. **Extremos do carrossel** — primeira/última carta: seta correspondente desabilitada (opacity baixa, sem clique), drag clampado em `[-(n-1)*step, 0]`; com 1 carta ambas desabilitadas. (Task 2.)
4. **Carta já aberta ao folhear** — voltar a uma carta aberta mostra o papel direto (sem re-coreografia); o Set persiste enquanto a seção estiver montada. (Task 3.)
5. **Reduced motion** — loops param e transições encurtam sem quebrar o layout (cartas continuam navegáveis). (Task 4.)

Ciclo de verificação por tarefa (não há testes unitários no projeto e adicionar suíte violaria as restrições): `npx tsc --noEmit` + `npx eslint <arquivo>` passo 0, e walkthrough visual via `npm run dev` nos passos finais marcados.

---

### Task 1: Fundação — EnigmaView com palco, número, trilho estático e rodapé

**Files:**
- Modify: `src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx` (reescreve o arquivo)

**Interfaces:**
- Produz (usado nas Tarefas 2–4, nomes exatos):
  - `export function EnigmaView({ items }: { items: RetrospectiveData["enigma"] })` — inalterado externamente
  - `type EnigmaItem = RetrospectiveData["enigma"][number]`
  - `function Carta({ item, aberta, podeAbrir, aoAbrir, largura }: { item: EnigmaItem; aberta: boolean; podeAbrir: boolean; aoAbrir: () => void; largura: number })` — a carta se dimensiona com `style={{ width: largura, aspectRatio: "3 / 4" }}` (substitui a constante `LARGURA_CARTA`)
  - `function NumeroAtual({ idx, total, direcao, tamanhoFonte }: { idx: number; total: number; direcao: 1 | -1; tamanhoFonte: number })`
  - `function Pontos({ total, idx, desabilitado, onSelect }: { total: number; idx: number; desabilitado: boolean; onSelect: (i: number) => void })`
- Constantes novas no topo: `TRAVAMENTO_MS = 1600`, `GAP_CARTA = 20`
- (`SetaNav`, `CartaNoTrilho` e a animação direcional do número nascem na Task 2)

**Detalhes fixados (valores exatos):**
- Estado: `abertas: Set<string>` (igual hoje), `idx: number` (default 0), `travado: boolean` (default false), `direcao: 1 | -1` em `useRef` atualizado a cada navegação, `medida: { largura: number; altura: number }` via `ResizeObserver` no palco (ref)
- Medidas derivadas de `medida` (tamanho do palco): `cardW = Math.max(200, Math.min(largura * 0.72, 300, (altura - 80) * 0.75))`, `cardH = Math.round(cardW * 4 / 3)`, `step = cardW + GAP_CARTA`, `tamanhoFonte = Math.round(Math.min(84, cardW * 0.3))`
- Layout (coluna, `flex flex-col items-center h-full`): `NumeroAtual` → palco (`flex-1`, painel `rounded-[28px]` com `FUNDO_OVERLAY`, borda `1px solid rgba(255,77,136,.18)`, `overflow-hidden`) → rodapé (`Pontos` + contador "x de y cartas abertas" `text-xs text-white/40`)
- Palco por dentro: linha de título pequena no topo (`"O que eu amo em você"`, caps, `text-[11px] tracking-[0.2em] text-white/60`, centralizada), faixa central com as cartas, e rodapé interno (dica/ação entra na Task 3; nesta tarefa a faixa central já renderiza as cartas)
- Na Task 1 as cartas NÃO têm navegação: um `div` wrapper simples por carta com `style={{ x: i * step }}` estático (framer aceita número); a tradução contínua via trilho chega na Task 2
- `Carta` nesta tarefa: apenas estado fechado (envelope completo com lacre e pulso, como hoje, sem `layoutId`); `aberta` renderiza o papel direto, sem coreografia
- Remover do arquivo: `CartaMini`, `CartasOverlay`, `createPortal`, `AnimatePresence` do overlay, `viaGrade`, `jaEstavaAberta`, imports que ficarem sem uso (`FaTimes`; `FaChevronLeft`/`FaChevronRight` reentram na Task 2)

- [ ] **Step 1: Reescrever o arquivo com a estrutura acima (Carta em estado fechado, layout completo, sem navegação)**
  - Envelope fechado: reutilizar marcação atual (aba `clipPath` + gradiente, lacre `<Lacre size={58}>` pulsante — loop `scale [1, 1.07, 1]` 1.8s, título Caveat na aba, linhas tracejadas no rodapé do envelope)
- [ ] **Step 2: Verificar tipos e lint**
  - Run: `npx tsc --noEmit && npx eslint src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx`
  - Expected: exit 0
- [ ] **Step 3: Commit**

```bash
git add src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx docs/superpowers/specs/2026-12-10-enigma-carrossel-design.md
git commit -m "feat(enigma): palco local com numero em destaque e cartas no trilho"
```

### Task 2: Navegação — trilho contínuo, arrasto, setas, teclado e pontos

**Files:**
- Modify: `src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx`

**Interfaces:**
- Consumes: Tudo da Task 1
- Produz: navegação completa; constantes novas `TRILHO_SPRING = { type: "spring", stiffness: 280, damping: 34 }` e `function SetaNav({ direcao, desabilitada, onClick }: { direcao: "prev" | "next"; desabilitada: boolean; onClick: () => void })`; assinatura interna:
  - `function CartaNoTrilho({ item, desloc, trilhoX, step, largura, podeAbrir, aberta, aoAbrir, atrasoEntrada }: { item: EnigmaItem; desloc: number; trilhoX: MotionValue<number>; step: number; largura: number; podeAbrir: boolean; aberta: boolean; aoAbrir: () => void; atrasoEntrada: number })` (substitui o wrapper estático da Task 1; recebe `largura={cardW}` e repassa a `Carta`)
  - import `animate, useMotionValue, useTransform, type MotionValue` de `framer-motion`

**Detalhes fixados (fórmulas exatas, clamp em [0, items.length - 1]):**
- `const trilhoX = useMotionValue(0)`; ao mudar `idx` ou `step`: `const c = animate(trilhoX, -idx * step, reduzido ? { duration: 0.25 } : TRILHO_SPRING); return () => c.stop()` (efeito com cleanup)
- **Regra de ouro da translação: o container carrega `trilhoX`, as cartas carregam `desloc` estático** — o `x` de trilho fica SOMENTE no container do trilho (`motion.div drag="x"` com `style={{ x: trilhoX }}`); ligar o trilho nos dois lugares dobra o deslocamento
- `CartaNoTrilho` (um componente por carta, hooks são legais dentro dele): `const d = useTransform(trilhoX, (v) => (v + desloc) / step)`; `escala = useTransform(d, (d) => Math.max(0.64, 1 - 0.18 * Math.abs(d)))`; `opacidade = useTransform(d, (d) => Math.max(0, 1 - 0.65 * Math.abs(d)))`; `rotacao = useTransform(d, (d) => Math.max(-4, Math.min(4, 4 * d)))`; `yDescida = useTransform(d, (d) => 10 * Math.abs(d))`; `zIndex = useTransform(d, (d) => 50 - Math.round(Math.abs(d) * 10))` — o `motion.div` externo recebe `style={{ x: desloc, scale: escala, opacity: opacidade, rotate: rotacao, y: yDescida, zIndex }}` (x estático + MotionValues misturados são suportados); `pointerEvents: podeAbrir ? "auto" : "none"` (derivado de `idx` no pai)
- Camadas: externo = posição/profundidade (MotionValues); interno = `motion.div` de entrada (`initial={{ opacity: 0, scale: 0.92 }}`, `animate`, `atrasoEntrada = 0.06 * i`) para o stagger não conflitar com as MotionValues
- Arrasto: `dragConstraints={{ left: -(items.length - 1) * step, right: 0 }}`, `dragElastic: 0.14`, `touchAction: "pan-y"`; `onDragEnd`: `const posAtual = -trilhoX.get() / step; const forca = Math.abs(info.offset.x) > step * 0.25 || Math.abs(info.velocity.x) > 450; navegar(forca ? (info.offset.x < 0 || info.velocity.x < -450 ? Math.ceil(posAtual) : Math.floor(posAtual)) : Math.round(posAtual))` — ceil ao avançar, floor ao voltar, round quando não passa de 0.25 step nem flick de 450; `navegar` clampa nos limites
- `navegar(alvo: number)`: clamp, `direcaoRef.current = alvo >= idx ? 1 : -1`, `setIdx(clamp(alvo, 0, items.length - 1))`
- `SetaNav`: botão absoluto `inset-y-0` dentro do palco, `w-11 h-11 rounded-full bg-white/10 backdrop-blur-sm border border-white/10 text-white/80`, `whileHover={{ scale: 1.08 }}`, `whileTap={{ scale: 0.9 }}`, disabled → `opacity-25 pointer-events-none`; ícones `FaChevronLeft`/`FaChevronRight` (aria-labels "Carta anterior"/"Próxima carta")
- Teclado: `useEffect` com `keydown` no `window` → `ArrowLeft`/`ArrowRight` chamam `navegar(idx ∓ 1)` (deps `[idx, travado, items.length]`, guard `if (travado) return` — sempre livre até a Task 3 ligar o travamento)
- `animate` do `NumeroAtual`: `AnimatePresence mode="popLayout"` custom={direcao} — avançar entra de `y: 24` sai para `y: -24`; voltar é espelhado; duração `0.22`; pop de escala `animate={{ scale: [1, 1.08, 1] }}` 0.3s no numeral
- `Pontos`: clicável quando `!travado`; ativo com pill `w-6 h-1.5 bg-pink-400 rounded-full`, inativo `w-1.5 bg-white/25`, transição de largura/cor 0.25s

- [ ] **Step 1: Implementar trilho contínuo + CartaNoTrilho com profundidade por MotionValue**
- [ ] **Step 2: Implementar setas, teclado, arrasto com snap e pontos clicáveis**
- [ ] **Step 3: Verificar tipos e lint**
  - Run: `npx tsc --noEmit && npx eslint src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx`
  - Expected: exit 0
- [ ] **Step 4: Verificar extremos e direção do número manualmente** (`npm run dev`) — setas desabilitadas nos extremos, arrasto clampado, número rola na direção da navegação
- [ ] **Step 5: Commit**

```bash
git add src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx
git commit -m "feat(enigma): navegacao por setas, teclado, arrasto e trilho continuo"
```

### Task 3: Abertura in-place — coreografia no palco e ações do rodapé

**Files:**
- Modify: `src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx`

**Interfaces:**
- Consumes: Tudo da Task 2 (`navegar`, `travado`, prop `podeAbrir` já existente)
- Produz: fluxo completo de abrir/ler/folhear; `function marcarAberta(id: string)` (adiciona ao Set, `setTravado(true)` + `setTimeout(() => setTravado(false), TRAVAMENTO_MS)` com cleanup do timer)

**Detalhes fixados (valores exatos):**
- Coreografia (time-line atual preservada dentro de `Carta`, acionada pela mudança de `aberta`): 0.00s lacre `scale [1, 1.35, 0] rotate [0, 8, -20]` 0.45s; 0.30s aba `rotateX 0→180` 0.55s `ease: [0.4, 0, 0.2, 1]`; 0.75s envelope `y: 70, opacity: 0` 0.55s / papel `opacity 1, scale 1` spring 170/18; 1.20s palavras `delay + i * 0.05` 0.35s; assinatura por último
- Corações: `Array.from({ length: 10 })`, ângulo base `(i / 10) * PI * 2` + jitter `sin(i * 7.3) * 0.25` rad, distância `85 + (i % 3) * 22 + sin(i * 3.1) * 12` px, `scale [0, 1, 0.5]`, `opacity [1, 1, 0]`, delay 0.3s, dur 0.9s
- Render de papel direto quando `abertas.has(item.id)` era true antes do primeiro toque visível (sem `useRef` de "jaEstavaAberta": a coreografia acontece só quando `aberta` muda para true após montagem; entrada inicial do papel usa `initial` quando já aberta por restauração — neste app não há restauração, manter simples)
- Rodapé do palco (dentro, faixa inferior absoluta): fechada → dica pulsante "Toque no lacre para abrir" (`animate={{ opacity: [0.35, 0.8, 0.35] }}` 2s `repeat: Infinity`, texto caps `text-[11px] tracking-[0.14em] text-white`); aberta → botão "Próxima carta →" (`bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-3 rounded-xl font-bold text-sm shadow-lg shadow-pink-500/30 hover:opacity-90`, `whileTap={{ scale: 0.96 }}`) chamando `navegar(idx + 1)`; na última carta aberta → "Rever cartas" que `navegar(0)` (animada pelo spring do trilho)
- Travamento: enquanto `travado`, setas `desabilitada`, pontos `desabilitado` e o trilho recebe `dragListener={!travado}` (arrasto desligado sem cancelar nada; religa sozinho ao fim do timer)
- `podeAbrir` = `i === idx && !travado` — durante a coreografia, só a carta aberta está clicável (o lacre já sumiu; nada a clicar)
- Toque no envelope inteiro (não só o lacre) também abre: `onClick={aoAbrir}` na camada clicável do envelope, com `podeAbrir` como guarda

- [ ] **Step 1: Adaptar Carta para coreografia in-place (remover casca layoutId; manter lacre/aba/envelope/papel/corações com os valores acima)**
- [ ] **Step 2: Implementar rodapé de ações, dica, travamento e guarda podeAbrir**
- [ ] **Step 3: Verificar tipos e lint**
  - Run: `npx tsc --noEmit && npx eslint src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx`
  - Expected: exit 0
- [ ] **Step 4: Walkthrough manual** (`npm run dev`): abrir carta → coreografia sem quebra de layout; folhear antes dos 1,6s é ignorado; voltar a carta aberta mostra papel direto; "Rever cartas" volta animado à primeira
- [ ] **Step 5: Commit**

```bash
git add src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx
git commit -m "feat(enigma): abertura da carta no palco com travamento de coreografia"
```

### Task 4: Polimento — entrada, ambiente, hover e reduced-motion

**Files:**
- Modify: `src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx`

**Interfaces:**
- Consumes: Tudo anterior (nada novo é consumido além do existente)
- Produz: `function PalcoAmbiente({ reduzido }: { reduzido: boolean })` — brilho e corações flutuantes do palco

**Detalhes fixados (valores exatos):**
- `const reduzido = useReducedMotion()` no `EnigmaView` e passado ao que precisa
- Entrada da seção: palco `initial={{ opacity: 0, y: 24 }} → 1/0` 0.5s; o stagger das cartas é o da Task 2 (`atrasoEntrada = 0.06 * i`)
- `PalcoAmbiente`: (1) brilho — `radial-gradient(60% 45% at 50% 62%, rgba(255,77,136,.28), transparent 70%)` pulsando `opacity [0.35, 0.7, 0.35]` 4s loop, `pointer-events-none`; (2) 6 corações flutuantes (`FaHeart` rosa, 10–16px) subindo `y: 60` com `opacity [0, 0.35, 0]`, duração `9 + i * 1.7` s, loop, espalhados em `left: 12% + i * 13%`, `bottom: 5%`; ambos `if (reduzido) return null` (o componente inteiro não renderiza em reduced motion)
- Lacre fechado: `whileHover={{ scale: 1.08 }}` (mantém o pulso); envelope inteiro sem hover
- `useReducedMotion` também troca: pulso do lacre pelo estado estático (`animate={{ scale: 1 }}`), springs do trilho por tween 0.25s (já na Task 2), pop/rolagem do número por fade 0.15s, coreografia de abertura mantida por ser sem loop mas com `duration` fixa
- Confete final opcional descartado (não estava no desenho aprovado — não implementar)

- [ ] **Step 1: Implementar PalcoAmbiente e ligar entrada/stagger**
- [ ] **Step 2: Aplicar hovers + reduced motion em todos os loops**
- [ ] **Step 3: Verificar tipos, lint e build final**
  - Run: `npx tsc --noEmit && npx eslint src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx && npm run build`
  - Expected: exit 0, build concluído
- [ ] **Step 4: Walkthrough final completo** (desktop estreito ~380px e largo ~900px, devtools mobile): swipe tocando no palco SEM roubar o scroll vertical, cartas nunca estouram o palco, loops cessam com reduced motion simulado, Review Focus itens 1–5 todos confirmados
- [ ] **Step 5: Commit**

```bash
git add src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx
git commit -m "feat(enigma): ambiente do palco, hovers e respeito a reduced motion"
```

---

## Pós-execução

- Review do branch completo (`superpowers:requesting-code-review`) e `superpowers:finishing-a-development-branch` conforme o fluxo do projeto
- Os commits acima são propostos no plano; executar apenas se acordado no handoff (a árvore de trabalho tem mudanças do próprio usuário em `page-ready-template-padrao.tsx` e `src/components/planos/route.tsx` — nunca `git add` além dos arquivos deste plano)
