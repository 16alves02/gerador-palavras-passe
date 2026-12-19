# Gerador de palavras-passe

Gerador de palavras-passe fortes que corre **100% no browser**: sem conta, sem servidor e sem enviar a palavra-passe para lado nenhum.

**Demo:** https://gerador-palavras-passe-16alves02.vercel.app

![Vista desktop](https://gerador-palavras-passe-16alves02.vercel.app/screenshot-desktop.png)

![Vista mobile](https://gerador-palavras-passe-16alves02.vercel.app/screenshot-mobile.png)

![React](https://img.shields.io/badge/React-19-191919) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-191919) ![Vite](https://img.shields.io/badge/Vite-8-FF6B00) ![Testes](https://img.shields.io/badge/Vitest-23%20testes-FF6B00)

## O problema

Criar palavras-passe fortes e únicas à mão é difícil: as pessoas reutilizam variantes previsíveis, e muitos geradores online pedem confiança cega - não se sabe se a palavra-passe é registada, enviada para um servidor ou gerada com aleatoriedade fraca (`Math.random`).

Este projeto resolve isso com uma ferramenta pequena e auditável:

- a geração acontece **localmente**, no browser;
- a aleatoriedade é **criptográfica** (`crypto.getRandomValues`);
- o sorteio é **uniforme**, sem viés de módulo;
- a força é comunicada com uma **estimativa de entropia honesta**, com as suas limitações explicadas;
- a palavra-passe **nunca é guardada, enviada nem registada em logs**.

## Funcionalidades

- Comprimento configurável entre **8 e 64 caracteres** (slider + campo numérico sincronizados).
- Conjuntos ativáveis: **minúsculas, maiúsculas, dígitos e símbolos**.
- Garantia de **pelo menos um carácter de cada conjunto ativo**.
- Opção para **excluir caracteres ambíguos** (`I`, `l`, `1`, `O`, `0`, `|`), mais fácil de ler e ditar.
- **Entropia estimada em bits** com classificação (Fraca / Razoável / Forte / Muito forte) e medidor visual acessível (`role="meter"`).
- **Copiar para a área de transferência** com feedback visível e anunciado a leitores de ecrã (`aria-live`).
- **Regenerar** a qualquer momento; mudar as opções gera automaticamente uma nova palavra-passe coerente com a configuração.
- **Mostrar/ocultar** a palavra-passe.
- Aviso de privacidade na interface, incluindo o risco da área de transferência partilhada.
- Responsivo, navegável por teclado, com foco visível, `fieldset`/`legend`, labels associados e respeito por `prefers-reduced-motion`.
- Identidade visual editorial clara alinhada com o portefólio [16alves02](https://16alves02.pages.dev/): creme `#FDFDF1` / `#FAFAF8`, tinta quase preta `#191919`, laranja `#FF6B00` / `#FF6A2A` e cinzentos quentes `#AAA9A1`.

## Decisões de segurança

### 1. `crypto.getRandomValues`, nunca `Math.random`

`Math.random` não é criptograficamente seguro: o seu estado pode ser inferido a partir de saídas observadas. Toda a aleatoriedade vem de `crypto.getRandomValues`, a fonte segura do browser (Web Crypto API).

### 2. Rejection sampling (sem viés de módulo)

Converter um inteiro aleatório de 32 bits num índice com `valor % tamanho` enviesa o sorteio quando 2³² não é múltiplo do tamanho do alfabeto: os primeiros resíduos saem mais vezes. Em vez disso, os valores na "cauda" incompleta (`>= floor(2³² / n) * n`) são **rejeitados e sorteados de novo**, para cada carácter ter exatamente a mesma probabilidade. A implementação está em `randomInt`, em [`src/lib/password.ts`](src/lib/password.ts), e é testada com valores de fronteira.

### 3. Garantia de classes sem posições previsíveis

Sorteia-se primeiro um carácter de cada conjunto ativo, preenche-se o resto a partir do alfabeto combinado e, no fim, baralha-se tudo com Fisher-Yates (também com rejection sampling). Assim, os caracteres garantidos não ficam em posições previsíveis.

### 4. Entropia honesta

A estimativa é `comprimento × log2(tamanho do alfabeto)`. Assume sorteio uniforme e independente por posição. A garantia de "pelo menos um de cada conjunto" reduz ligeiramente o espaço real face à fórmula, por isso o valor é uma **aproximação por cima** - útil para comparar configurações, não uma garantia absoluta. A interface diz isto explicitamente.

Limiares de classificação: `< 45` bits Fraca, `45-64` Razoável, `65-89` Forte, `>= 90` Muito forte.

### 5. Privacidade por desenho

- A palavra-passe vive apenas na **memória da página** (estado React).
- Não há `localStorage`, `sessionStorage`, cookies, pedidos de rede nem analytics.
- Não há `console.log` da palavra-passe em lado nenhum.
- Fechar o separador apaga-a.
- Copiar coloca-a na área de transferência do sistema - a interface avisa que outras aplicações a podem ler e sugere substituí-la depois de colar num gestor de palavras-passe.

### 6. Lógica pura e testável

Toda a lógica está em `src/lib/password.ts`, sem dependências de DOM ou React. A fonte de aleatoriedade é **injetável** (`RandomUint32Source`): em produção é `crypto.getRandomValues`; nos testes é uma fonte determinística semeada, o que torna os testes reprodutíveis sem enfraquecer a produção.

## Como correr

Requisitos: Node.js 20+ e npm.

```bash
npm install
npm run dev
```

Abre o URL indicado pelo Vite (por omissão `http://localhost:5173`).

### Build de produção

```bash
npm run build
npm run preview
```

O build usa `base: './'` no Vite, por isso os assets são referenciados com caminhos relativos e a página funciona a partir de qualquer subcaminho (por exemplo, um subdiretório de alojamento estático) sem reescrever URLs.

## Testes

```bash
npm test          # Vitest, uma passagem
npm run test:watch
npm run typecheck # tsc strict, sem emitir
npm run lint      # oxlint
```

Os testes em [`src/lib/password.test.ts`](src/lib/password.test.ts) cobrem:

- comprimento exato (8, 12, 16, 32, 64) e rejeição de valores inválidos;
- respeito pelos conjuntos ativos (só minúsculas, só dígitos, só símbolos);
- garantia de pelo menos um carácter de cada classe, em centenas de amostras, incluindo comprimento mínimo com ambíguos excluídos;
- exclusão de caracteres ambíguos e redução exata do alfabeto;
- rejection sampling: rejeição de valores na cauda, aceitação do maior valor válido, intervalo sempre respeitado;
- fonte aleatória injetável: determinismo com a mesma semente, resultados diferentes com sementes diferentes;
- entropia: fórmula, crescimento com comprimento/conjuntos e limiares de classificação.

## Estrutura

```text
src/
  lib/
    password.ts        # lógica pura: conjuntos, rejection sampling,
                       # geração, entropia (sem DOM/React)
    password.test.ts   # testes Vitest
  App.tsx              # interface e estado
  index.css            # identidade editorial clara
  main.tsx
index.html
vite.config.ts         # base './' + configuração Vitest
```

## Limitações

- **Não é um gestor de palavras-passe.** Gera e copia; guardar em segurança é trabalho de um gestor dedicado.
- **A entropia é uma estimativa**, não uma medição: depende das premissas descritas acima e não tem em conta, por exemplo, reutilização noutros serviços.
- **Alguns serviços rejeitam certos símbolos** ou impõem comprimento máximo menor que 64. Nesses casos, desativa os símbolos ou ajusta o comprimento - e prefere comprimento a complexidade quando tiveres de escolher.
- **Copiar exige contexto seguro** (HTTPS ou `localhost`) na maioria dos browsers; sem permissão de clipboard, a interface mostra um erro e a palavra-passe pode ser selecionada e copiada manualmente.
- **A área de transferência é partilhada** com outras aplicações do sistema. Cola a palavra-passe no destino e copia outra coisa a seguir.
- Não gera frases-passe (passphrases) nem palavras-passe pronunciáveis - o foco é aleatoriedade uniforme sobre o alfabeto escolhido.
