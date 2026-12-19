import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AMBIGUOUS_CHARACTERS,
  CHARACTER_SETS,
  DEFAULT_OPTIONS,
  MAX_LENGTH,
  MIN_LENGTH,
  classifyEntropy,
  estimateEntropyBits,
  generatePassword,
  poolSize,
  type CharacterSetName,
  type PasswordOptions,
} from "./lib/password";

const SET_LABELS: Record<CharacterSetName, { label: string; example: string }> = {
  lowercase: { label: "Minúsculas", example: "a-z" },
  uppercase: { label: "Maiúsculas", example: "A-Z" },
  digits: { label: "Dígitos", example: "0-9" },
  symbols: { label: "Símbolos", example: "!@#$%^&*()-_=+[]{}…" },
};

const SET_NAMES = Object.keys(SET_LABELS) as CharacterSetName[];

/* Limiares da escala de entropia, em bits. As marcas da régua ficam nas
   posições reais destes valores sobre a escala de 0 a 128. */
const THRESHOLDS = [45, 65, 90] as const;
const METER_MAX = 128;
const LENGTH_MARKS = [8, 16, 24, 32, 40, 48, 56, 64] as const;

type CopyState = "idle" | "copied" | "error";

/** Número em formato pt-PT: vírgula decimal, casas fixas. */
function fmt(value: number, digits = 1): string {
  return value.toFixed(digits).replace(".", ",");
}

function setSize(name: CharacterSetName, excludeAmbiguous: boolean): number {
  const characters = CHARACTER_SETS[name];
  if (!excludeAmbiguous) return characters.length;
  return [...characters].filter(
    (character) => !AMBIGUOUS_CHARACTERS.includes(character),
  ).length;
}

export default function App() {
  const [options, setOptions] = useState<PasswordOptions>(DEFAULT_OPTIONS);
  const [lengthText, setLengthText] = useState(String(DEFAULT_OPTIONS.length));
  const [password, setPassword] = useState<string>(() =>
    generatePassword(DEFAULT_OPTIONS),
  );
  const [visible, setVisible] = useState(true);
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const copyTimer = useRef<number | undefined>(undefined);

  const activeCount = SET_NAMES.filter((name) => options[name]).length;
  const entropyBits = useMemo(() => estimateEntropyBits(options), [options]);
  const classification = classifyEntropy(entropyBits);
  const alphabetSize = useMemo(() => poolSize(options), [options]);
  const meterPercent = Math.min(100, (entropyBits / METER_MAX) * 100);

  /* Contas derivadas, mostradas na interface para a entropia não ser
     um número solto: bits por carácter, combinações e distância à
     classe seguinte. */
  const bitsPerCharacter = Math.log2(alphabetSize);
  const combinationsExponent = Math.floor(entropyBits * Math.log10(2));
  const combinationsMantissa = 10 ** (entropyBits * Math.log10(2) - combinationsExponent);
  const nextThreshold = THRESHOLDS.find((threshold) => entropyBits < threshold);
  const charactersToNextClass =
    nextThreshold === undefined
      ? undefined
      : Math.ceil((nextThreshold - entropyBits) / bitsPerCharacter);
  const alphabetWithoutExclusion = useMemo(
    () => poolSize({ ...options, excludeAmbiguous: false }),
    [options],
  );
  const ambiguousInActiveSets = alphabetWithoutExclusion - poolSize({
    ...options,
    excludeAmbiguous: true,
  });

  const regenerate = useCallback((next: PasswordOptions) => {
    setPassword(generatePassword(next));
    setCopyState("idle");
  }, []);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  function updateOptions(patch: Partial<PasswordOptions>) {
    const next = { ...options, ...patch };
    setOptions(next);
    // Nova palavra-passe a cada mudança de opções, para o que está no ecrã
    // corresponder sempre à configuração escolhida.
    regenerate(next);
  }

  function handleLengthSlider(value: number) {
    setLengthText(String(value));
    updateOptions({ length: value });
  }

  function handleLengthText(value: string) {
    setLengthText(value);
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed >= MIN_LENGTH && parsed <= MAX_LENGTH) {
      updateOptions({ length: parsed });
    }
  }

  function commitLengthText() {
    const parsed = Number(lengthText);
    const clamped = Number.isFinite(parsed)
      ? Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(parsed)))
      : options.length;
    setLengthText(String(clamped));
    if (clamped !== options.length) updateOptions({ length: clamped });
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopyState("copied");
    } catch {
      // Sem permissão de clipboard (ex.: contexto não seguro): o utilizador
      // pode selecionar o texto manualmente. Nunca registamos a palavra-passe.
      setCopyState("error");
    }
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyState("idle"), 3000);
  }

  const composition = SET_NAMES.map((name) => ({
    name,
    count: [...password].filter((character) =>
      CHARACTER_SETS[name].includes(character),
    ).length,
  }));

  const classKey = {
    Fraca: "fraca",
    Razoável: "razoavel",
    Forte: "forte",
    "Muito forte": "muito-forte",
  }[classification];

  return (
    <div className="page">
      <a className="skip-link" href="#gerador">
        Saltar para o gerador
      </a>

      <header className="masthead">
        <div className="masthead-text">
          <h1>Gerador de palavras-passe</h1>
          <p className="lede">
            Ferramenta local para gerar palavras-passe e comparar
            configurações pela entropia estimada. Ajusta o comprimento e os
            conjuntos - o resultado e as contas atualizam de imediato.
          </p>
        </div>
        <dl className="spec-sheet" aria-label="Especificação">
          <div>
            <dt>Fonte de aleatoriedade</dt>
            <dd><code>crypto.getRandomValues</code></dd>
          </div>
          <div>
            <dt>Armazenamento</dt>
            <dd>Nenhum - só a memória da página</dd>
          </div>
          <div>
            <dt>Pedidos de rede ao gerar</dt>
            <dd>0</dd>
          </div>
          <div>
            <dt>Comprimento</dt>
            <dd>{MIN_LENGTH} a {MAX_LENGTH} caracteres</dd>
          </div>
        </dl>
      </header>

      <main id="gerador" className="instrument">
        <section className="result" aria-labelledby="resultado-titulo">
          <h2 id="resultado-titulo">Palavra-passe gerada</h2>

          <div className="readout">
            <output
              className="password-value"
              aria-label={
                visible
                  ? "Palavra-passe gerada"
                  : "Palavra-passe gerada, oculta"
              }
            >
              {visible ? password : "•".repeat(password.length)}
            </output>
            <button
              type="button"
              className="visibility-button"
              onClick={() => setVisible((current) => !current)}
              aria-pressed={!visible}
            >
              {visible ? "Ocultar" : "Mostrar"}
            </button>
          </div>
          <p className="readout-meta">
            {options.length} caracteres · alfabeto de {alphabetSize} ·{" "}
            {activeCount} {activeCount === 1 ? "conjunto ativo" : "conjuntos ativos"}
          </p>

          <div className="actions">
            <button type="button" className="primary-button" onClick={handleCopy}>
              {copyState === "copied" ? "Copiada" : "Copiar palavra-passe"}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => regenerate(options)}
            >
              Gerar outra
            </button>
          </div>

          <p className="copy-feedback" role="status" aria-live="polite">
            {copyState === "copied" &&
              "Copiada para a área de transferência. Cola-a no gestor de palavras-passe e copia outra coisa a seguir."}
            {copyState === "error" &&
              "Não foi possível copiar automaticamente. Seleciona o texto acima e copia manualmente."}
          </p>

          <div className="entropy">
            <div className="entropy-head">
              <p className="entropy-value">
                <strong>{fmt(entropyBits)}</strong>{" "}bits
                <span className="entropy-caption">de entropia estimada</span>
              </p>
              <p className={`entropy-class entropy-class-${classKey}`}>
                <span className="class-swatch" aria-hidden="true" />
                {classification}
              </p>
            </div>

            <p className="entropy-formula">
              {options.length} × log<sub>2</sub>({alphabetSize}) ={" "}
              {fmt(entropyBits)} bits · ≈ {fmt(combinationsMantissa)} × 10
              <sup>{combinationsExponent}</sup> combinações
            </p>

            <div className="ruler">
              <div
                className="meter"
                role="meter"
                aria-label="Entropia estimada"
                aria-valuemin={0}
                aria-valuemax={METER_MAX}
                aria-valuenow={Math.round(entropyBits)}
                aria-valuetext={`${fmt(entropyBits)} bits, ${classification}`}
              >
                <div
                  className={`meter-fill meter-fill-${classKey}`}
                  style={{ width: `${meterPercent}%` }}
                />
              </div>
              <div className="ruler-marks" aria-hidden="true">
                <span className="ruler-mark ruler-mark-start" style={{ left: "0%" }}>
                  <i />0
                </span>
                {THRESHOLDS.map((threshold) => (
                  <span
                    key={threshold}
                    className="ruler-mark"
                    style={{ left: `${(threshold / METER_MAX) * 100}%` }}
                  >
                    <i />
                    {threshold}
                  </span>
                ))}
                <span className="ruler-mark ruler-mark-end" style={{ left: "100%" }}>
                  <i />
                  {METER_MAX} bits
                </span>
              </div>
            </div>

            <table className="threshold-table">
              <caption className="visually-hidden">
                Classes de entropia e respetivos intervalos em bits
              </caption>
              <tbody>
                <tr>
                  <th scope="row">Fraca</th>
                  <td>&lt; 45</td>
                  <th scope="row">Razoável</th>
                  <td>45-64</td>
                  <th scope="row">Forte</th>
                  <td>65-89</td>
                  <th scope="row">Muito forte</th>
                  <td>≥ 90</td>
                </tr>
              </tbody>
            </table>

            <p className="hint">
              Com este alfabeto, cada carácter a mais soma{" "}
              {fmt(bitsPerCharacter, 2)} bits.{" "}
              {nextThreshold !== undefined &&
              charactersToNextClass !== undefined &&
              options.length + charactersToNextClass <= MAX_LENGTH
                ? `Para a classe seguinte (${nextThreshold} bits) faltam ${charactersToNextClass} ${charactersToNextClass === 1 ? "carácter" : "caracteres"}, mantendo o alfabeto.`
                : nextThreshold !== undefined
                  ? `A classe seguinte começa nos ${nextThreshold} bits - com este alfabeto, só alargando os conjuntos lá chegas.`
                  : "Já está na classe mais alta desta escala; comprimento extra continua a somar bits."}
            </p>
            <div className="composition">
              <p className="composition-title">Composição desta palavra-passe</p>
              <table className="threshold-table">
                <caption className="visually-hidden">
                  Número de caracteres de cada conjunto na palavra-passe atual
                </caption>
                <tbody>
                  <tr>
                    {composition.map(({ name, count }) => (
                      <Fragment key={name}>
                        <th scope="row">{SET_LABELS[name].label}</th>
                        <td>{count}</td>
                      </Fragment>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="hint">
              A fórmula assume sorteio uniforme e independente por posição. A
              garantia de um carácter de cada conjunto reduz ligeiramente o
              espaço real, por isso lê o valor como aproximação por cima -
              serve para comparar configurações, não como garantia.
            </p>
          </div>
        </section>

        <form
          className="controls"
          onSubmit={(event) => event.preventDefault()}
          aria-label="Opções de geração"
        >
          <h2>Configuração</h2>

          <div className="control-block">
            <div className="length-head">
              <label htmlFor="comprimento">Comprimento</label>
              <span className="length-input-wrap">
                <input
                  id="comprimento-numero"
                  type="number"
                  inputMode="numeric"
                  min={MIN_LENGTH}
                  max={MAX_LENGTH}
                  value={lengthText}
                  onChange={(event) => handleLengthText(event.target.value)}
                  onBlur={commitLengthText}
                  aria-label="Comprimento em caracteres"
                />
                <span aria-hidden="true">caracteres</span>
              </span>
            </div>
            <input
              id="comprimento"
              type="range"
              min={MIN_LENGTH}
              max={MAX_LENGTH}
              step={1}
              value={options.length}
              onChange={(event) =>
                handleLengthSlider(Number(event.target.value))
              }
              aria-describedby="comprimento-ajuda"
            />
            <div className="length-scale" aria-hidden="true">
              {LENGTH_MARKS.map((mark) => (
                <span
                  key={mark}
                  style={{
                    left: `${((mark - MIN_LENGTH) / (MAX_LENGTH - MIN_LENGTH)) * 100}%`,
                  }}
                >
                  <i />
                  {mark}
                </span>
              ))}
            </div>
            <p id="comprimento-ajuda" className="hint">
              De {MIN_LENGTH} a {MAX_LENGTH}. Se tiveres de escolher entre
              comprimento e símbolos, escolhe comprimento: é a forma mais
              simples de ganhar bits.
            </p>
          </div>

          <fieldset className="control-block">
            <legend>Conjuntos de caracteres</legend>
            <div className="set-list">
              {SET_NAMES.map((name) => {
                const isOnlyActive = options[name] && activeCount === 1;
                return (
                  <label
                    key={name}
                    className={`set-row${options[name] ? " set-row-on" : ""}${isOnlyActive ? " set-row-disabled" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={options[name]}
                      disabled={isOnlyActive}
                      onChange={(event) =>
                        updateOptions({ [name]: event.target.checked })
                      }
                    />
                    <span className="set-text">
                      <span className="set-name">{SET_LABELS[name].label}</span>
                      <span className="set-example">
                        {SET_LABELS[name].example}
                      </span>
                    </span>
                    <span className="set-count">
                      {setSize(name, options.excludeAmbiguous)}
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="alphabet-total">
              <span>Alfabeto resultante</span>
              <strong>{alphabetSize} caracteres</strong>
            </p>
            <p className="hint">
              Pelo menos um conjunto tem de estar ativo. Cada conjunto ativo
              entra pelo menos uma vez na palavra-passe, em posição sorteada.
            </p>
          </fieldset>

          <div className="control-block">
            <label
              className={`set-row set-row-single${options.excludeAmbiguous ? " set-row-on" : ""}`}
            >
              <input
                type="checkbox"
                checked={options.excludeAmbiguous}
                onChange={(event) =>
                  updateOptions({ excludeAmbiguous: event.target.checked })
                }
              />
              <span className="set-text">
                <span className="set-name">Excluir caracteres ambíguos</span>
                <span className="set-example">I l 1 O 0</span>
              </span>
            </label>
            <p className="hint">
              {options.excludeAmbiguous
                ? `Retira ${ambiguousInActiveSets} ${ambiguousInActiveSets === 1 ? "carácter" : "caracteres"} dos conjuntos ativos: o alfabeto passa de ${alphabetWithoutExclusion} para ${alphabetSize}. Mais fácil de ler e ditar, um pouco menos de entropia por carácter.`
                : `Retiraria ${ambiguousInActiveSets} ${ambiguousInActiveSets === 1 ? "carácter" : "caracteres"} dos conjuntos ativos. Útil quando a palavra-passe vai ser lida ou ditada à mão.`}
            </p>
          </div>
        </form>
      </main>

      <section className="method" aria-labelledby="metodo-titulo">
        <h2 id="metodo-titulo">Método</h2>
        <ol className="method-list">
          <li>
            <span className="method-number" aria-hidden="true">01</span>
            <h3>Fonte de aleatoriedade</h3>
            <p>
              Cada carácter é sorteado com{" "}
              <code>crypto.getRandomValues</code>, a fonte criptográfica do
              browser. <code>Math.random</code> nunca é usado: o seu estado
              pode ser inferido a partir de saídas observadas.
            </p>
          </li>
          <li>
            <span className="method-number" aria-hidden="true">02</span>
            <h3>Sorteio sem viés</h3>
            <p>
              Rejection sampling: os valores que enviesariam o sorteio por
              módulo são rejeitados e sorteados de novo, para cada carácter
              ter exatamente a mesma probabilidade. No fim, Fisher-Yates
              baralha as posições dos caracteres garantidos.
            </p>
          </li>
          <li>
            <span className="method-number" aria-hidden="true">03</span>
            <h3>Onde fica a palavra-passe</h3>
            <p>
              Só na memória desta página. Não há conta, servidor, cookies,
              armazenamento local nem registos. Ao fechares o separador, a
              palavra-passe desaparece - guarda-a antes num gestor dedicado.
            </p>
          </li>
        </ol>
        <p className="privacy-note">
          <strong>Área de transferência:</strong> depois de copiares, a
          palavra-passe fica onde outras aplicações a podem ler. Cola-a no
          destino e copia outra coisa a seguir para a substituíres.
        </p>
      </section>

      <footer className="footer">
        <p>
          Gerador de palavras-passe - corre inteiramente neste separador. Sem
          conta, sem servidor, sem registos.
        </p>
      </footer>
    </div>
  );
}
