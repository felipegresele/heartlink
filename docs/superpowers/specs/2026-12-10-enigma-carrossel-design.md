# Desenho — Seção Enigma como cenário único de cartas

Data: 2026-12-10 · Arquivo: `enigma-secao.tsx` (único arquivo tocado)

## Intenção e porquê

Transformar a experiência da seção "enigma" na tela de presentes (template stories) em
um carrossel de cartas físicas: folhear cartas grandes, abrir na hora, ler — em uma
cena única, sem as duas camadas atuais (grade de miniaturas → overlay em tela cheia).
Motivação: o usuário aprovou o estado atual, mas pediu cartas grandes na tela geral,
carrossel horizontal com vizinhas espiando, número em destaque, setas laterais e
animações mais refinadas.

## Abordagens consideradas

1. **Cena única (escolhida)** — a própria seção vira o carrossel; abertura acontece ali
   mesmo sobre um palco local. Menos camadas, navegação do stories fica acessível,
   sensação contínua de "folhear".
2. **Grade + carrossel no overlay (rejeitada)** — preserva as duas camadas de hoje, mas
   as cartas da tela geral continuam pequenas, contrariando o pedido principal.

## Escopo

- Reescrever `src/components/criar-declaracao/components/tela-presente/animacoes-secao-template/enigma/enigma-secao.tsx`.
- Sem dependências novas (framer-motion + react-icons já usados).
- Lógica de dados intacta: schema, ids, Set de cartas abertas.
- Remove: portal (`createPortal`), overlay em tela cheia, grade de miniaturas,
  animação layoutId de voo, flags `viaGrade`/`jaEstavaAberta` (código morto do novo fluxo).
- Preserva: identidade visual (papel, abas, lacre com pulso, tipografia Caveat, cores),
  coreografia de abertura, aria-labels e semântica de acessibilidade.

## Design

Layout da seção (de cima para baixo):

1. **Número em destaque** — `N /total` grande, contorno rosa (estilo atual), rolagem
   vertical entre números + pop sutil de escala ao navegar.
2. **Palco** — painel arredondado com gradiente roxo radial (o `FUNDO_OVERLAY` atual)
   + brilho rosa ambiente suave; contém o carrossel.
3. **Carrossel** — carta central no tamanho da carta aberta de hoje
   (`min(70vw, 300px, altura disponível)`); vizinhas espiando nas laterais com menos
   escala (≈0.8), menos brilho (≈0.3) e leve rotação; profundidade contínua —
   escala/opacidade/rotação derivam do offset em tempo real durante o arrasto.
4. **Setas** — círculos translúcidos dos lados, hover com glow, feedback ao clicar,
   desabilitadas nos extremos; teclado ←/→; swipe no toque (drag horizontal com snap).
5. **Rodapé** — fechada: dica pulsando "Toque no lacre para abrir"; aberta:
   "Próxima carta" (na última: animação de voltar à primeira); pontos de progresso
   clicáveis + contador "x de y abertas".

Comportamentos:

- Coreografia de abertura mantida (lacre estoura → corações → aba gira 180° →
  envelope desce → papel sobe → palavras em sequência), com espalhamento mais orgânico
  dos corações; carta aberta permanece aberta no deck ao folhear.
- Enquanto a coreografia roda (~1,5s), navegação (setas/swipe) travada brevemente.
- Respeitar `prefers-reduced-motion` (reduz/reduz repetições e usa transições curtas).
- Entrada da seção: palco sobe com fade; cartas entram em stagger.

## O que fica sob minha chamada (não decidido pelo usuário)

- Técnica do carrossel: trilho contínuo com transform por delta (não troca de slide) —
  permite vizinhas + arrasto contínuo com springs de física.
- Botão da última carta aberta: "Rever cartas" (volta animada à carta 1).
- Duração exata dos timers de coreografia.

## Resultado esperado

Usuário vê uma carta grande centralizada com vizinhas espiando, o número atual em
destaque acima, setas para navegar — a sensação de folhear um conjunto de cartas
físicas, com movimento suave e sofisticado, no desktop e no celular.
