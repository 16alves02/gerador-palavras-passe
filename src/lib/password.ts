/**
 * Lógica pura de geração de palavras-passe.
 *
 * Sem dependências de DOM/React: pode ser testada isoladamente e reutilizada.
 * A palavra-passe gerada nunca é guardada, enviada ou registada (log) aqui.
 */

export const MIN_LENGTH = 8;
export const MAX_LENGTH = 64;

export const CHARACTER_SETS = {
  lowercase: "abcdefghijklmnopqrstuvwxyz",
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.<>?",
} as const;

export type CharacterSetName = keyof typeof CHARACTER_SETS;

/**
 * Caracteres facilmente confundidos entre si em muitas fontes:
 * i maiúsculo / L minúsculo / um, O maiúsculo / zero, e a barra vertical.
 */
export const AMBIGUOUS_CHARACTERS = "Il1O0|";

export interface PasswordOptions {
  /** Comprimento total, entre 8 e 64 (inclusive). */
  length: number;
  lowercase: boolean;
  uppercase: boolean;
  digits: boolean;
  symbols: boolean;
  /** Remove os caracteres ambíguos dos conjuntos ativos. */
  excludeAmbiguous: boolean;
}

export const DEFAULT_OPTIONS: PasswordOptions = {
  length: 16,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: true,
  excludeAmbiguous: false,
};

/**
 * Fonte de aleatoriedade injetável: devolve um inteiro sem sinal de 32 bits
 * (0 a 2^32 - 1). Em produção é `crypto.getRandomValues`; nos testes pode
 * ser uma fonte determinística.
 */
export type RandomUint32Source = () => number;

const UINT32_RANGE = 2 ** 32;

/** Fonte predefinida, criptograficamente segura, do browser. */
export const cryptoRandomUint32: RandomUint32Source = () => {
  const buffer = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buffer);
  // noUncheckedIndexedAccess: o buffer tem sempre 1 elemento.
  return buffer[0] as number;
};

/**
 * Inteiro uniforme em [0, maxExclusive) por rejection sampling.
 *
 * Um simples `valor % max` introduziria viés de módulo quando 2^32 não é
 * múltiplo de `max` (os primeiros resíduos sairiam mais vezes). Aqui os
 * valores na "cauda" incompleta são rejeitados e sorteados de novo, por
 * isso cada resultado tem exatamente a mesma probabilidade.
 */
export function randomInt(
  maxExclusive: number,
  source: RandomUint32Source = cryptoRandomUint32,
): number {
  if (
    !Number.isInteger(maxExclusive) ||
    maxExclusive < 1 ||
    maxExclusive > UINT32_RANGE
  ) {
    throw new RangeError(
      "maxExclusive tem de ser um inteiro entre 1 e 2^32.",
    );
  }
  if (maxExclusive === 1) return 0;

  const limit = Math.floor(UINT32_RANGE / maxExclusive) * maxExclusive;
  let value = source();
  while (value >= limit) {
    value = source();
  }
  return value % maxExclusive;
}

function withoutAmbiguous(characters: string): string {
  return [...characters]
    .filter((character) => !AMBIGUOUS_CHARACTERS.includes(character))
    .join("");
}

/**
 * Conjuntos ativos já com a exclusão de ambíguos aplicada.
 * Devolve uma lista (um conjunto por entrada) para podermos garantir
 * pelo menos um carácter de cada conjunto ativo.
 */
export function activePools(options: PasswordOptions): string[] {
  const names = Object.keys(CHARACTER_SETS) as CharacterSetName[];
  return names
    .filter((name) => options[name])
    .map((name) =>
      options.excludeAmbiguous
        ? withoutAmbiguous(CHARACTER_SETS[name])
        : CHARACTER_SETS[name],
    )
    .filter((pool) => pool.length > 0);
}

/** Tamanho do alfabeto total disponível com estas opções. */
export function poolSize(options: PasswordOptions): number {
  return activePools(options).reduce((total, pool) => total + pool.length, 0);
}

export function validateOptions(options: PasswordOptions): void {
  if (
    !Number.isInteger(options.length) ||
    options.length < MIN_LENGTH ||
    options.length > MAX_LENGTH
  ) {
    throw new RangeError(
      `O comprimento tem de ser um inteiro entre ${MIN_LENGTH} e ${MAX_LENGTH}.`,
    );
  }
  const pools = activePools(options);
  if (pools.length === 0) {
    throw new RangeError(
      "Ativa pelo menos um conjunto de caracteres (minúsculas, maiúsculas, dígitos ou símbolos).",
    );
  }
  if (options.length < pools.length) {
    throw new RangeError(
      "O comprimento é demasiado curto para incluir um carácter de cada conjunto ativo.",
    );
  }
}

function pick(pool: string, source: RandomUint32Source): string {
  return pool[randomInt(pool.length, source)] as string;
}

/**
 * Gera uma palavra-passe:
 * 1. sorteia um carácter de cada conjunto ativo (garantia de classes);
 * 2. preenche o resto a partir do alfabeto combinado;
 * 3. baralha com Fisher-Yates para os caracteres garantidos não ficarem
 *    em posições previsíveis.
 */
export function generatePassword(
  options: PasswordOptions,
  source: RandomUint32Source = cryptoRandomUint32,
): string {
  validateOptions(options);
  const pools = activePools(options);
  const combined = pools.join("");

  const characters: string[] = pools.map((pool) => pick(pool, source));
  while (characters.length < options.length) {
    characters.push(pick(combined, source));
  }

  for (let i = characters.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1, source);
    const current = characters[i] as string;
    characters[i] = characters[j] as string;
    characters[j] = current;
  }

  return characters.join("");
}

/**
 * Entropia estimada em bits: comprimento x log2(tamanho do alfabeto).
 *
 * É uma estimativa honesta, não uma promessa: assume sorteio uniforme e
 * independente de cada posição. A garantia de "pelo menos um de cada
 * conjunto" reduz ligeiramente o espaço real face a esta fórmula, por
 * isso o valor deve ser lido como uma aproximação por cima - útil para
 * comparar configurações, não como garantia absoluta.
 */
export function estimateEntropyBits(options: PasswordOptions): number {
  validateOptions(options);
  return options.length * Math.log2(poolSize(options));
}

export type EntropyClassification =
  | "Fraca"
  | "Razoável"
  | "Forte"
  | "Muito forte";

export function classifyEntropy(bits: number): EntropyClassification {
  if (bits < 45) return "Fraca";
  if (bits < 65) return "Razoável";
  if (bits < 90) return "Forte";
  return "Muito forte";
}
