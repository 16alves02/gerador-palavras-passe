import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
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
  symbols: { label: "Símbolos", example: "!@#$%" },
};

const SET_NAMES = Object.keys(SET_LABELS) as CharacterSetName[];

type CopyState = "idle" | "copied" | "error";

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
  const meterPercent = Math.min(100, (entropyBits / 128) * 100);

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

  return (
    <div className="page">
      <a className="skip-link" href="#gerador">
        Saltar para o gerador
      </a>

      <header className="masthead">
        <p className="eyebrow">
          <span className="eyebrow-dot" aria-hidden="true" />
          Ferramenta local · Sem conta · Sem servidor
        </p>
        <h1>
          Gerador de
          <br />
          palavras-passe<span className="accent">.</span>
        </h1>
        <p className="lede">
          Palavras-passe fortes geradas no teu browser, com aleatoriedade
          criptográfica. Nada sai daqui: sem guardar, sem enviar, sem registar.
        </p>
      </header>

      <main id="gerador" className="panel">
        <section aria-labelledby="resultado-titulo">
          <h2 id="resultado-titulo" className="section-label">
            A tua palavra-passe
          </h2>

          <div className="password-strip">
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
              className="ghost-button"
              onClick={() => setVisible((current) => !current)}
              aria-pressed={!visible}
            >
              {visible ? "Ocultar" : "Mostrar"}
            </button>
          </div>

          <div className="actions">
            <button type="button" className="primary-button" onClick={handleCopy}>
              {copyState === "copied" ? "Copiada ✓" : "Copiar"}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => regenerate(options)}
            >
              Gerar nova
            </button>
          </div>

          <p className="copy-feedback" role="status" aria-live="polite">
            {copyState === "copied" &&
              "Copiada para a área de transferência. Cola-a onde precisares e guarda-a num gestor de palavras-passe."}
            {copyState === "error" &&
              "Não foi possível copiar automaticamente. Seleciona o texto acima e copia manualmente."}
          </p>

          <div className="entropy">
            <div className="entropy-head">
              <span>
                Entropia estimada:{" "}
                <strong>{Math.round(entropyBits)} bits</strong>
              </span>
              <span className="entropy-class">{classification}</span>
            </div>
            <div
              className="meter"
              role="meter"
              aria-label="Entropia estimada"
              aria-valuemin={0}
              aria-valuemax={128}
              aria-valuenow={Math.round(entropyBits)}
              aria-valuetext={`${Math.round(entropyBits)} bits, ${classification}`}
            >
              <div
                className="meter-fill"
                style={{ width: `${meterPercent}%` }}
              />
            </div>
            <p className="hint">
              Estimativa: {options.length} caracteres de um alfabeto de{" "}
              {alphabetSize}. Serve para comparar configurações - não é uma
              garantia absoluta.
            </p>
          </div>
        </section>

        <form
          className="controls"
          onSubmit={(event) => event.preventDefault()}
          aria-label="Opções de geração"
        >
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
            <p id="comprimento-ajuda" className="hint">
              Entre {MIN_LENGTH} e {MAX_LENGTH}. Mais comprimento é, em geral,
              a forma mais simples de ganhar força.
            </p>
          </div>

          <fieldset className="control-block">
            <legend>Conjuntos de caracteres</legend>
            <div className="toggle-grid">
              {SET_NAMES.map((name) => {
                const isOnlyActive = options[name] && activeCount === 1;
                return (
                  <label
                    key={name}
                    className={`toggle${isOnlyActive ? " toggle-disabled" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={options[name]}
                      disabled={isOnlyActive}
                      onChange={(event) =>
                        updateOptions({ [name]: event.target.checked })
                      }
                    />
                    <span className="toggle-text">
                      <span>{SET_LABELS[name].label}</span>
                      <span className="toggle-example">
                        {SET_LABELS[name].example}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="hint">
              Pelo menos um conjunto tem de estar ativo, e a palavra-passe
              inclui sempre pelo menos um carácter de cada conjunto ativo.
            </p>
          </fieldset>

          <div className="control-block">
            <label className="toggle toggle-wide">
              <input
                type="checkbox"
                checked={options.excludeAmbiguous}
                onChange={(event) =>
                  updateOptions({ excludeAmbiguous: event.target.checked })
                }
              />
              <span className="toggle-text">
                <span>Excluir caracteres ambíguos</span>
                <span className="toggle-example">
                  Sem I, l, 1, O, 0 - mais fácil de ler e ditar
                </span>
              </span>
            </label>
          </div>
        </form>
      </main>

      <section className="notes" aria-labelledby="como-funciona">
        <h2 id="como-funciona" className="section-label">
          Como funciona
        </h2>
        <ol className="notes-grid">
          <li>
            <span className="note-number" aria-hidden="true">
              01
            </span>
            <h3>Aleatoriedade criptográfica</h3>
            <p>
              Cada carácter é sorteado com{" "}
              <code>crypto.getRandomValues</code>, a fonte segura do browser -
              nunca com <code>Math.random</code>.
            </p>
          </li>
          <li>
            <span className="note-number" aria-hidden="true">
              02
            </span>
            <h3>Sem viés de módulo</h3>
            <p>
              Rejection sampling: valores que enviesariam o sorteio são
              rejeitados e sorteados de novo, para cada carácter ter a mesma
              probabilidade.
            </p>
          </li>
          <li>
            <span className="note-number" aria-hidden="true">
              03
            </span>
            <h3>Privacidade por desenho</h3>
            <p>
              A palavra-passe vive só na memória desta página. Não é guardada,
              enviada nem registada em logs. Ao fechares o separador,
              desaparece.
            </p>
          </li>
        </ol>
        <p className="privacy-note">
          <strong>Aviso:</strong> depois de copiares, a palavra-passe fica na
          área de transferência do sistema, onde outras aplicações a podem
          ler. Cola-a num gestor de palavras-passe e, se quiseres, copia
          outra coisa a seguir para a substituíres.
        </p>
      </section>

      <footer className="footer">
        <p>Gerador de palavras-passe - corre 100% no browser.</p>
      </footer>
    </div>
  );
}
