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
  type EntropyClassification,
  type PasswordOptions,
} from "./lib/password";
import {
  LOCALES,
  applyDocumentLang,
  initialLang,
  persistLang,
  syncLangUrl,
  type Lang,
} from "./lib/i18n";

const SET_EXAMPLES: Record<CharacterSetName, string> = {
  lowercase: "a-z",
  uppercase: "A-Z",
  digits: "0-9",
  symbols: "!@#$%^&*()-_=+[]{}…",
};

const SET_NAMES = Object.keys(SET_EXAMPLES) as CharacterSetName[];

/* Limiares da escala de entropia, em bits. As marcas da régua ficam nas
   posições reais destes valores sobre a escala de 0 a 128. */
const THRESHOLDS = [45, 65, 90] as const;
const METER_MAX = 128;
const LENGTH_MARKS = [8, 16, 24, 32, 40, 48, 56, 64] as const;

type CopyState = "idle" | "copied" | "error";

interface Strings {
  title: string;
  metaDescription: string;
  skipLink: string;
  languageLabel: string;
  heading: string;
  lede: string;
  specLabel: string;
  specRandomness: string;
  specStorage: string;
  specStorageValue: string;
  specNetwork: string;
  specLength: string;
  lengthRange: (min: number, max: number) => string;
  generatedHeading: string;
  generatedLabel: string;
  generatedHiddenLabel: string;
  hide: string;
  show: string;
  readoutMeta: (length: number, alphabet: number, active: number) => string;
  copy: string;
  copied: string;
  generateAnother: string;
  copiedFeedback: string;
  copyErrorFeedback: string;
  entropyCaption: string;
  combinations: string;
  entropyMeterLabel: string;
  entropyValueText: (bits: string, classification: string) => string;
  classesCaption: string;
  classes: Record<EntropyClassification, string>;
  perCharacter: (bits: string) => string;
  toNextClass: (threshold: number, characters: number) => string;
  nextClassBySets: (threshold: number) => string;
  topClass: string;
  compositionTitle: string;
  compositionCaption: string;
  setLabels: Record<CharacterSetName, string>;
  formulaNote: string;
  optionsLabel: string;
  configHeading: string;
  lengthLabel: string;
  lengthInputLabel: string;
  charactersUnit: string;
  lengthHelp: (min: number, max: number) => string;
  setsLegend: string;
  resultingAlphabet: string;
  alphabetCharacters: (count: number) => string;
  setsHint: string;
  excludeAmbiguous: string;
  excludeOn: (removed: number, from: number, to: number) => string;
  excludeOff: (removed: number) => string;
  methodHeading: string;
  method: { heading: string; body: React.ReactNode }[];
  clipboardNoteLabel: string;
  clipboardNote: string;
  footer: string;
}

const STRINGS: Record<Lang, Strings> = {
  pt: {
    title: "Gerador de palavras-passe",
    metaDescription:
      "Gerador de palavras-passe fortes que corre 100% no browser: aleatoriedade criptográfica, sem guardar, sem enviar, sem registar.",
    skipLink: "Saltar para o gerador",
    languageLabel: "Idioma",
    heading: "Gerador de palavras-passe",
    lede: "Ferramenta local para gerar palavras-passe e comparar configurações pela entropia estimada. Ajusta o comprimento e os conjuntos - o resultado e as contas atualizam de imediato.",
    specLabel: "Especificação",
    specRandomness: "Fonte de aleatoriedade",
    specStorage: "Armazenamento",
    specStorageValue: "Só a preferência de idioma",
    specNetwork: "Pedidos de rede ao gerar",
    specLength: "Comprimento",
    lengthRange: (min, max) => `${min} a ${max} caracteres`,
    generatedHeading: "Palavra-passe gerada",
    generatedLabel: "Palavra-passe gerada",
    generatedHiddenLabel: "Palavra-passe gerada, oculta",
    hide: "Ocultar",
    show: "Mostrar",
    readoutMeta: (length, alphabet, active) =>
      `${length} caracteres, alfabeto de ${alphabet}, ${active} ${active === 1 ? "conjunto ativo" : "conjuntos ativos"}`,
    copy: "Copiar palavra-passe",
    copied: "Copiada",
    generateAnother: "Gerar outra",
    copiedFeedback:
      "Copiada para a área de transferência. Cola-a no gestor de palavras-passe e copia outra coisa a seguir.",
    copyErrorFeedback:
      "Não foi possível copiar automaticamente. Seleciona o texto acima e copia manualmente.",
    entropyCaption: "de entropia estimada",
    combinations: "combinações",
    entropyMeterLabel: "Entropia estimada",
    entropyValueText: (bits, classification) => `${bits} bits, ${classification}`,
    classesCaption: "Classes de entropia e respetivos intervalos em bits",
    classes: {
      Fraca: "Fraca",
      Razoável: "Razoável",
      Forte: "Forte",
      "Muito forte": "Muito forte",
    },
    perCharacter: (bits) =>
      `Com este alfabeto, cada carácter a mais soma ${bits} bits.`,
    toNextClass: (threshold, characters) =>
      `Para a classe seguinte (${threshold} bits) faltam ${characters} ${characters === 1 ? "carácter" : "caracteres"}, mantendo o alfabeto.`,
    nextClassBySets: (threshold) =>
      `A classe seguinte começa nos ${threshold} bits - com este alfabeto, só alargando os conjuntos lá chegas.`,
    topClass:
      "Já está na classe mais alta desta escala; comprimento extra continua a somar bits.",
    compositionTitle: "Composição desta palavra-passe",
    compositionCaption:
      "Número de caracteres de cada conjunto na palavra-passe atual",
    setLabels: {
      lowercase: "Minúsculas",
      uppercase: "Maiúsculas",
      digits: "Dígitos",
      symbols: "Símbolos",
    },
    formulaNote:
      "A fórmula assume sorteio uniforme e independente por posição. A garantia de um carácter de cada conjunto reduz ligeiramente o espaço efetivo, por isso lê o valor como aproximação por cima - serve para comparar configurações, não como garantia.",
    optionsLabel: "Opções de geração",
    configHeading: "Configuração",
    lengthLabel: "Comprimento",
    lengthInputLabel: "Comprimento em caracteres",
    charactersUnit: "caracteres",
    lengthHelp: (min, max) =>
      `De ${min} a ${max}. Se tiveres de escolher entre comprimento e símbolos, escolhe comprimento: é a forma mais simples de ganhar bits.`,
    setsLegend: "Conjuntos de caracteres",
    resultingAlphabet: "Alfabeto resultante",
    alphabetCharacters: (count) => `${count} caracteres`,
    setsHint:
      "Pelo menos um conjunto tem de estar ativo. Cada conjunto ativo entra pelo menos uma vez na palavra-passe, em posição sorteada.",
    excludeAmbiguous: "Excluir caracteres ambíguos",
    excludeOn: (removed, from, to) =>
      `Retira ${removed} ${removed === 1 ? "carácter" : "caracteres"} dos conjuntos ativos: o alfabeto passa de ${from} para ${to}. Mais fácil de ler e ditar, um pouco menos de entropia por carácter.`,
    excludeOff: (removed) =>
      `Retiraria ${removed} ${removed === 1 ? "carácter" : "caracteres"} dos conjuntos ativos. Útil quando a palavra-passe vai ser lida ou ditada à mão.`,
    methodHeading: "Método",
    method: [
      {
        heading: "Fonte de aleatoriedade",
        body: (
          <>
            Cada carácter é sorteado com{" "}
            <code>crypto.getRandomValues</code>, a fonte criptográfica do
            browser. <code>Math.random</code> nunca é usado: o seu estado pode
            ser inferido a partir de saídas observadas.
          </>
        ),
      },
      {
        heading: "Sorteio sem viés",
        body: (
          <>
            Rejection sampling: os valores que enviesariam o sorteio por módulo
            são rejeitados e sorteados de novo, para cada carácter ter
            exatamente a mesma probabilidade. No fim, Fisher-Yates baralha as
            posições dos caracteres garantidos.
          </>
        ),
      },
      {
        heading: "Onde fica a palavra-passe",
        body: (
          <>
            Só na memória desta página. Não há conta, servidor, cookies nem
            registos; em armazenamento local fica apenas a preferência de
            idioma (PT/EN). Ao fechares o separador, a palavra-passe
            desaparece - guarda-a antes num gestor dedicado.
          </>
        ),
      },
    ],
    clipboardNoteLabel: "Área de transferência:",
    clipboardNote:
      "depois de copiares, a palavra-passe fica onde outras aplicações a podem ler. Cola-a no destino e copia outra coisa a seguir para a substituíres.",
    footer:
      "Gerador de palavras-passe - corre inteiramente neste separador. Sem conta, sem servidor, sem registos.",
  },
  en: {
    title: "Password Generator",
    metaDescription:
      "Strong password generator that runs 100% in your browser: cryptographic randomness, nothing stored, sent or logged.",
    skipLink: "Skip to the generator",
    languageLabel: "Language",
    heading: "Password Generator",
    lede: "A local tool for generating passwords and comparing setups by their estimated entropy. Adjust the length and character sets - the result and the maths update straight away.",
    specLabel: "Specification",
    specRandomness: "Randomness source",
    specStorage: "Storage",
    specStorageValue: "Language preference only",
    specNetwork: "Network requests when generating",
    specLength: "Length",
    lengthRange: (min, max) => `${min} to ${max} characters`,
    generatedHeading: "Generated password",
    generatedLabel: "Generated password",
    generatedHiddenLabel: "Generated password, hidden",
    hide: "Hide",
    show: "Show",
    readoutMeta: (length, alphabet, active) =>
      `${length} characters, alphabet of ${alphabet}, ${active} ${active === 1 ? "active set" : "active sets"}`,
    copy: "Copy password",
    copied: "Copied",
    generateAnother: "Generate another",
    copiedFeedback:
      "Copied to the clipboard. Paste it into your password manager, then copy something else over it.",
    copyErrorFeedback:
      "Automatic copying was not possible. Select the text above and copy it manually.",
    entropyCaption: "of estimated entropy",
    combinations: "combinations",
    entropyMeterLabel: "Estimated entropy",
    entropyValueText: (bits, classification) => `${bits} bits, ${classification}`,
    classesCaption: "Entropy classes and their ranges in bits",
    classes: {
      Fraca: "Weak",
      Razoável: "Fair",
      Forte: "Strong",
      "Muito forte": "Very strong",
    },
    perCharacter: (bits) =>
      `With this alphabet, each extra character adds ${bits} bits.`,
    toNextClass: (threshold, characters) =>
      `The next class (${threshold} bits) is ${characters} ${characters === 1 ? "character" : "characters"} away, keeping the same alphabet.`,
    nextClassBySets: (threshold) =>
      `The next class starts at ${threshold} bits - with this alphabet, only widening the sets gets you there.`,
    topClass:
      "Already in the highest class on this scale; extra length keeps adding bits.",
    compositionTitle: "Make-up of this password",
    compositionCaption:
      "Number of characters from each set in the current password",
    setLabels: {
      lowercase: "Lowercase",
      uppercase: "Uppercase",
      digits: "Digits",
      symbols: "Symbols",
    },
    formulaNote:
      "The formula assumes each position is drawn uniformly and independently. Guaranteeing one character from each set slightly reduces the effective space, so read the value as an upper approximation - it is for comparing setups, not a guarantee.",
    optionsLabel: "Generation options",
    configHeading: "Settings",
    lengthLabel: "Length",
    lengthInputLabel: "Length in characters",
    charactersUnit: "characters",
    lengthHelp: (min, max) =>
      `From ${min} to ${max}. If you have to choose between length and symbols, choose length: it is the simplest way to gain bits.`,
    setsLegend: "Character sets",
    resultingAlphabet: "Resulting alphabet",
    alphabetCharacters: (count) => `${count} characters`,
    setsHint:
      "At least one set must stay active. Each active set appears at least once in the password, in a randomly drawn position.",
    excludeAmbiguous: "Exclude ambiguous characters",
    excludeOn: (removed, from, to) =>
      `Removes ${removed} ${removed === 1 ? "character" : "characters"} from the active sets: the alphabet goes from ${from} to ${to}. Easier to read and dictate, slightly less entropy per character.`,
    excludeOff: (removed) =>
      `Would remove ${removed} ${removed === 1 ? "character" : "characters"} from the active sets. Useful when the password will be read or dictated by hand.`,
    methodHeading: "Method",
    method: [
      {
        heading: "Randomness source",
        body: (
          <>
            Each character is drawn with{" "}
            <code>crypto.getRandomValues</code>, the browser&apos;s
            cryptographic source. <code>Math.random</code> is never used: its
            state can be inferred from observed outputs.
          </>
        ),
      },
      {
        heading: "Unbiased drawing",
        body: (
          <>
            Rejection sampling: values that would bias the draw through the
            modulo are rejected and drawn again, so every character has
            exactly the same probability. Finally, Fisher-Yates shuffles the
            positions of the guaranteed characters.
          </>
        ),
      },
      {
        heading: "Where the password lives",
        body: (
          <>
            Only in this page&apos;s memory. There is no account, server,
            cookies or logs; local storage holds only the language preference
            (PT/EN). When you close the tab, the password is gone - save it in
            a dedicated manager first.
          </>
        ),
      },
    ],
    clipboardNoteLabel: "Clipboard:",
    clipboardNote:
      "after copying, the password sits where other apps can read it. Paste it at its destination, then copy something else to replace it.",
    footer:
      "Password Generator - runs entirely in this tab. No account, no server, no logs.",
  },
};

function setSize(name: CharacterSetName, excludeAmbiguous: boolean): number {
  const characters = CHARACTER_SETS[name];
  if (!excludeAmbiguous) return characters.length;
  return [...characters].filter(
    (character) => !AMBIGUOUS_CHARACTERS.includes(character),
  ).length;
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => initialLang());
  const t = STRINGS[lang];

  const [options, setOptions] = useState<PasswordOptions>(DEFAULT_OPTIONS);
  const [lengthText, setLengthText] = useState(String(DEFAULT_OPTIONS.length));
  const [password, setPassword] = useState<string>(() =>
    generatePassword(DEFAULT_OPTIONS),
  );
  const [visible, setVisible] = useState(true);
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    persistLang(lang);
    applyDocumentLang(lang, t.title, t.metaDescription);
  }, [lang, t]);

  function changeLang(next: Lang) {
    setLang(next);
    syncLangUrl(next);
  }

  /** Número no formato do idioma: vírgula decimal em pt-PT, ponto em en-GB. */
  const fmt = useCallback(
    (value: number, digits = 1): string =>
      new Intl.NumberFormat(LOCALES[lang], {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(value),
    [lang],
  );

  const activeCount = SET_NAMES.filter((name) => options[name]).length;
  const entropyBits = useMemo(() => estimateEntropyBits(options), [options]);
  const classification = classifyEntropy(entropyBits);
  const classificationLabel = t.classes[classification];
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
        {t.skipLink}
      </a>

      <nav className="lang-bar" aria-label={t.languageLabel}>
        <div className="lang-toggle" role="group" aria-label={t.languageLabel}>
          <button
            type="button"
            aria-pressed={lang === "pt"}
            lang="pt-PT"
            onClick={() => changeLang("pt")}
          >
            PT
          </button>
          <button
            type="button"
            aria-pressed={lang === "en"}
            lang="en-GB"
            onClick={() => changeLang("en")}
          >
            EN
          </button>
        </div>
      </nav>

      <header className="masthead">
        <div className="masthead-text">
          <h1>{t.heading}</h1>
          <p className="lede">{t.lede}</p>
        </div>
        <dl className="spec-sheet" aria-label={t.specLabel}>
          <div>
            <dt>{t.specRandomness}</dt>
            <dd><code>crypto.getRandomValues</code></dd>
          </div>
          <div>
            <dt>{t.specStorage}</dt>
            <dd>{t.specStorageValue}</dd>
          </div>
          <div>
            <dt>{t.specNetwork}</dt>
            <dd>0</dd>
          </div>
          <div>
            <dt>{t.specLength}</dt>
            <dd>{t.lengthRange(MIN_LENGTH, MAX_LENGTH)}</dd>
          </div>
        </dl>
      </header>

      <main id="gerador" className="instrument">
        <section className="result" aria-labelledby="resultado-titulo">
          <h2 id="resultado-titulo">{t.generatedHeading}</h2>

          <div className="readout">
            <output
              className="password-value"
              aria-label={visible ? t.generatedLabel : t.generatedHiddenLabel}
            >
              {visible ? password : "•".repeat(password.length)}
            </output>
            <button
              type="button"
              className="visibility-button"
              onClick={() => setVisible((current) => !current)}
              aria-pressed={!visible}
            >
              {visible ? t.hide : t.show}
            </button>
          </div>
          <p className="readout-meta">
            {t.readoutMeta(options.length, alphabetSize, activeCount)}
          </p>

          <div className="actions">
            <button type="button" className="primary-button" onClick={handleCopy}>
              {copyState === "copied" ? t.copied : t.copy}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => regenerate(options)}
            >
              {t.generateAnother}
            </button>
          </div>

          <p className="copy-feedback" role="status" aria-live="polite">
            {copyState === "copied" && t.copiedFeedback}
            {copyState === "error" && t.copyErrorFeedback}
          </p>

          <div className="entropy">
            <div className="entropy-head">
              <p className="entropy-value">
                <strong>{fmt(entropyBits)}</strong>{" "}bits
                <span className="entropy-caption">{t.entropyCaption}</span>
              </p>
              <p className={`entropy-class entropy-class-${classKey}`}>
                <span className="class-swatch" aria-hidden="true" />
                {classificationLabel}
              </p>
            </div>

            <p className="entropy-formula">
              {options.length} × log<sub>2</sub>({alphabetSize}) ={" "}
              {fmt(entropyBits)} bits, ≈ {fmt(combinationsMantissa)} × 10
              <sup>{combinationsExponent}</sup> {t.combinations}
            </p>

            <div className="ruler">
              <div
                className="meter"
                role="meter"
                aria-label={t.entropyMeterLabel}
                aria-valuemin={0}
                aria-valuemax={METER_MAX}
                aria-valuenow={Math.round(entropyBits)}
                aria-valuetext={t.entropyValueText(fmt(entropyBits), classificationLabel)}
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
              <caption className="visually-hidden">{t.classesCaption}</caption>
              <tbody>
                <tr>
                  <th scope="row">{t.classes.Fraca}</th>
                  <td>&lt; 45</td>
                  <th scope="row">{t.classes.Razoável}</th>
                  <td>45-64</td>
                  <th scope="row">{t.classes.Forte}</th>
                  <td>65-89</td>
                  <th scope="row">{t.classes["Muito forte"]}</th>
                  <td>≥ 90</td>
                </tr>
              </tbody>
            </table>

            <p className="hint">
              {t.perCharacter(fmt(bitsPerCharacter, 2))}{" "}
              {nextThreshold !== undefined &&
              charactersToNextClass !== undefined &&
              options.length + charactersToNextClass <= MAX_LENGTH
                ? t.toNextClass(nextThreshold, charactersToNextClass)
                : nextThreshold !== undefined
                  ? t.nextClassBySets(nextThreshold)
                  : t.topClass}
            </p>
            <div className="composition">
              <p className="composition-title">{t.compositionTitle}</p>
              <table className="threshold-table">
                <caption className="visually-hidden">{t.compositionCaption}</caption>
                <tbody>
                  <tr>
                    {composition.map(({ name, count }) => (
                      <Fragment key={name}>
                        <th scope="row">{t.setLabels[name]}</th>
                        <td>{count}</td>
                      </Fragment>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="hint">{t.formulaNote}</p>
          </div>
        </section>

        <form
          className="controls"
          onSubmit={(event) => event.preventDefault()}
          aria-label={t.optionsLabel}
        >
          <h2>{t.configHeading}</h2>

          <div className="control-block">
            <div className="length-head">
              <label htmlFor="comprimento">{t.lengthLabel}</label>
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
                  aria-label={t.lengthInputLabel}
                />
                <span aria-hidden="true">{t.charactersUnit}</span>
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
              {t.lengthHelp(MIN_LENGTH, MAX_LENGTH)}
            </p>
          </div>

          <fieldset className="control-block">
            <legend>{t.setsLegend}</legend>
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
                      <span className="set-name">{t.setLabels[name]}</span>
                      <span className="set-example">{SET_EXAMPLES[name]}</span>
                    </span>
                    <span className="set-count">
                      {setSize(name, options.excludeAmbiguous)}
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="alphabet-total">
              <span>{t.resultingAlphabet}</span>
              <strong>{t.alphabetCharacters(alphabetSize)}</strong>
            </p>
            <p className="hint">{t.setsHint}</p>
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
                <span className="set-name">{t.excludeAmbiguous}</span>
                <span className="set-example">I l 1 O 0</span>
              </span>
            </label>
            <p className="hint">
              {options.excludeAmbiguous
                ? t.excludeOn(
                    ambiguousInActiveSets,
                    alphabetWithoutExclusion,
                    alphabetSize,
                  )
                : t.excludeOff(ambiguousInActiveSets)}
            </p>
          </div>
        </form>
      </main>

      <section className="method" aria-labelledby="metodo-titulo">
        <h2 id="metodo-titulo">{t.methodHeading}</h2>
        <ol className="method-list">
          {t.method.map((item) => (
            <li key={item.heading}>
              <h3>{item.heading}</h3>
              <p>{item.body}</p>
            </li>
          ))}
        </ol>
        <p className="privacy-note">
          <strong>{t.clipboardNoteLabel}</strong> {t.clipboardNote}
        </p>
      </section>

      <footer className="footer">
        <p>{t.footer}</p>
      </footer>
    </div>
  );
}
