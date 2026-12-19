import { describe, expect, it } from "vitest";
import {
  AMBIGUOUS_CHARACTERS,
  CHARACTER_SETS,
  DEFAULT_OPTIONS,
  activePools,
  classifyEntropy,
  estimateEntropyBits,
  generatePassword,
  poolSize,
  randomInt,
  type PasswordOptions,
  type RandomUint32Source,
} from "./password";

/** Fonte determinística (LCG) para testes reprodutíveis. Nunca usar em produção. */
function seededSource(seed = 123456789): RandomUint32Source {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
}

const allOn: PasswordOptions = { ...DEFAULT_OPTIONS };

describe("generatePassword - comprimento", () => {
  it.each([8, 12, 16, 32, 64])("gera exatamente %i caracteres", (length) => {
    const password = generatePassword({ ...allOn, length }, seededSource());
    expect(password).toHaveLength(length);
  });

  it("rejeita comprimentos fora de 8-64 e não inteiros", () => {
    for (const length of [0, 7, 65, 100, 12.5, Number.NaN]) {
      expect(() => generatePassword({ ...allOn, length }, seededSource())).toThrow(
        RangeError,
      );
    }
  });
});

describe("generatePassword - conjuntos", () => {
  it("só usa minúsculas quando é o único conjunto ativo", () => {
    const password = generatePassword(
      {
        length: 32,
        lowercase: true,
        uppercase: false,
        digits: false,
        symbols: false,
        excludeAmbiguous: false,
      },
      seededSource(),
    );
    expect(password).toMatch(/^[a-z]+$/);
  });

  it("só usa dígitos quando é o único conjunto ativo", () => {
    const password = generatePassword(
      {
        length: 32,
        lowercase: false,
        uppercase: false,
        digits: true,
        symbols: false,
        excludeAmbiguous: false,
      },
      seededSource(),
    );
    expect(password).toMatch(/^[0-9]+$/);
  });

  it("só usa símbolos quando é o único conjunto ativo", () => {
    const password = generatePassword(
      {
        length: 32,
        lowercase: false,
        uppercase: false,
        digits: false,
        symbols: true,
        excludeAmbiguous: false,
      },
      seededSource(),
    );
    for (const character of password) {
      expect(CHARACTER_SETS.symbols).toContain(character);
    }
  });

  it("rejeita quando nenhum conjunto está ativo", () => {
    expect(() =>
      generatePassword(
        {
          length: 16,
          lowercase: false,
          uppercase: false,
          digits: false,
          symbols: false,
          excludeAmbiguous: false,
        },
        seededSource(),
      ),
    ).toThrow(RangeError);
  });
});

describe("generatePassword - garantia de classes", () => {
  it("inclui pelo menos um carácter de cada conjunto ativo (muitas amostras)", () => {
    const source = seededSource(42);
    for (let sample = 0; sample < 200; sample += 1) {
      const password = generatePassword({ ...allOn, length: 8 }, source);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[0-9]/);
      expect(
        [...password].some((character) =>
          CHARACTER_SETS.symbols.includes(character),
        ),
      ).toBe(true);
    }
  });

  it("garante as classes mesmo com ambíguos excluídos e comprimento mínimo", () => {
    const source = seededSource(7);
    for (let sample = 0; sample < 200; sample += 1) {
      const password = generatePassword(
        { ...allOn, length: 8, excludeAmbiguous: true },
        source,
      );
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[0-9]/);
    }
  });
});

describe("exclusão de caracteres ambíguos", () => {
  it("nunca gera caracteres ambíguos quando a opção está ativa", () => {
    const source = seededSource(99);
    for (let sample = 0; sample < 200; sample += 1) {
      const password = generatePassword(
        { ...allOn, length: 64, excludeAmbiguous: true },
        source,
      );
      for (const ambiguous of AMBIGUOUS_CHARACTERS) {
        expect(password).not.toContain(ambiguous);
      }
    }
  });

  it("reduz o alfabeto exatamente pelos ambíguos presentes nos conjuntos", () => {
    const withAmbiguous = poolSize(allOn);
    const without = poolSize({ ...allOn, excludeAmbiguous: true });
    // Il1O0 estão nos conjuntos de letras/dígitos; "|" não está em nenhum.
    expect(withAmbiguous - without).toBe(5);
    for (const pool of activePools({ ...allOn, excludeAmbiguous: true })) {
      for (const ambiguous of AMBIGUOUS_CHARACTERS) {
        expect(pool).not.toContain(ambiguous);
      }
    }
  });
});

describe("randomInt - rejection sampling sem viés de módulo", () => {
  it("rejeita valores na cauda incompleta e sorteia de novo", () => {
    // Para max=10, limit = floor(2^32/10)*10 = 4294967290.
    // Valores >= limit têm de ser rejeitados.
    const drawn = [4294967295, 4294967290, 123];
    let calls = 0;
    const source: RandomUint32Source = () => drawn[calls++] as number;
    expect(randomInt(10, source)).toBe(3);
    expect(calls).toBe(3);
  });

  it("aceita o maior valor abaixo do limite", () => {
    const source: RandomUint32Source = () => 4294967289;
    expect(randomInt(10, source)).toBe(9);
  });

  it("devolve sempre valores dentro do intervalo", () => {
    const source = seededSource(2024);
    for (let i = 0; i < 1000; i += 1) {
      const value = randomInt(90, source);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(90);
    }
  });

  it("rejeita maxExclusive inválido", () => {
    for (const max of [0, -1, 2.5, 2 ** 32 + 1]) {
      expect(() => randomInt(max, seededSource())).toThrow(RangeError);
    }
  });
});

describe("fonte aleatória injetável", () => {
  it("é determinística com a mesma fonte semeada", () => {
    const first = generatePassword(allOn, seededSource(555));
    const second = generatePassword(allOn, seededSource(555));
    expect(first).toBe(second);
  });

  it("fontes diferentes produzem palavras-passe diferentes", () => {
    const first = generatePassword(allOn, seededSource(1));
    const second = generatePassword(allOn, seededSource(2));
    expect(first).not.toBe(second);
  });
});

describe("entropia", () => {
  it("calcula comprimento x log2(tamanho do alfabeto)", () => {
    // Só dígitos: alfabeto de 10, 10 caracteres -> 10 * log2(10) ≈ 33,22 bits.
    const bits = estimateEntropyBits({
      length: 10,
      lowercase: false,
      uppercase: false,
      digits: true,
      symbols: false,
      excludeAmbiguous: false,
    });
    expect(bits).toBeCloseTo(10 * Math.log2(10), 10);
  });

  it("aumenta com o comprimento e com mais conjuntos", () => {
    const short = estimateEntropyBits({ ...allOn, length: 12 });
    const long = estimateEntropyBits({ ...allOn, length: 24 });
    expect(long).toBeCloseTo(short * 2, 10);

    const lettersOnly = estimateEntropyBits({
      ...allOn,
      length: 16,
      digits: false,
      symbols: false,
    });
    expect(estimateEntropyBits(allOn)).toBeGreaterThan(lettersOnly);
  });

  it("classifica nos limiares definidos", () => {
    expect(classifyEntropy(0)).toBe("Fraca");
    expect(classifyEntropy(44.9)).toBe("Fraca");
    expect(classifyEntropy(45)).toBe("Razoável");
    expect(classifyEntropy(64.9)).toBe("Razoável");
    expect(classifyEntropy(65)).toBe("Forte");
    expect(classifyEntropy(89.9)).toBe("Forte");
    expect(classifyEntropy(90)).toBe("Muito forte");
    expect(classifyEntropy(200)).toBe("Muito forte");
  });
});
