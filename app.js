const exprInput = document.getElementById("expr");
const exprResult = document.getElementById("exprResult");
const evalBtn = document.getElementById("evalBtn");

const ohmBtn = document.getElementById("ohmBtn");
const ohmResult = document.getElementById("ohmResult");
const voltageInput = document.getElementById("voltage");
const currentInput = document.getElementById("current");
const resistanceInput = document.getElementById("resistance");

const converterType = document.getElementById("converterType");
const fromUnit = document.getElementById("fromUnit");
const toUnit = document.getElementById("toUnit");
const unitValue = document.getElementById("unitValue");
const convertBtn = document.getElementById("convertBtn");
const convResult = document.getElementById("convResult");
const currencyFrom = document.getElementById("currencyFrom");
const currencyTo = document.getElementById("currencyTo");
const currencyAmount = document.getElementById("currencyAmount");
const currencyConvertBtn = document.getElementById("currencyConvertBtn");
const currencyRefreshBtn = document.getElementById("currencyRefreshBtn");
const currencySwapBtn = document.getElementById("currencySwapBtn");
const currencyResult = document.getElementById("currencyResult");
const currencyMeta = document.getElementById("currencyMeta");

let currencyRates = null;
let currencySourceDate = null;

const unitConfig = {
  length: {
    m: 1,
    cm: 0.01,
    mm: 0.001,
    in: 0.0254,
    ft: 0.3048,
  },
  pressure: {
    Pa: 1,
    kPa: 1000,
    bar: 100000,
    psi: 6894.757,
  },
  energy: {
    J: 1,
    kJ: 1000,
    cal: 4.184,
    "kWh": 3600000,
  },
};

function degToRad(v) {
  return (v * Math.PI) / 180;
}

function sanitizeExpression(expr) {
  let out = expr.trim();
  if (!out) throw new Error("Порожній вираз");

  out = out.replace(/\^/g, "**");
  out = out.replace(/\bsqrt\s*\(/g, "Math.sqrt(");
  out = out.replace(/\blog\s*\(/g, "Math.log10(");
  out = out.replace(/\bln\s*\(/g, "Math.log(");

  out = out.replace(/\bsin\s*\(([^)]+)\)/g, "Math.sin(degToRad($1))");
  out = out.replace(/\bcos\s*\(([^)]+)\)/g, "Math.cos(degToRad($1))");
  out = out.replace(/\btan\s*\(([^)]+)\)/g, "Math.tan(degToRad($1))");

  if (/[^0-9+\-*/().,\s*MathdegToRad]/.test(out)) {
    throw new Error("Недопустимі символи у виразі");
  }

  return out;
}

function evaluateExpression() {
  try {
    const prepared = sanitizeExpression(exprInput.value);
    const fn = new Function("degToRad", `return (${prepared});`);
    const value = fn(degToRad);
    if (!Number.isFinite(value)) throw new Error("Невалідний результат");
    exprResult.textContent = `Результат: ${value}`;
  } catch (err) {
    exprResult.textContent = `Помилка: ${err.message}`;
  }
}

function calculateOhm() {
  const U = parseFloat(voltageInput.value);
  const I = parseFloat(currentInput.value);
  const R = parseFloat(resistanceInput.value);

  const known = [U, I, R].filter((v) => Number.isFinite(v)).length;
  if (known !== 2) {
    ohmResult.textContent = "Помилка: заповніть рівно 2 поля";
    return;
  }

  if (!Number.isFinite(U)) {
    const value = I * R;
    voltageInput.value = value;
    ohmResult.textContent = `U = ${value.toFixed(6)} В`;
    return;
  }

  if (!Number.isFinite(I)) {
    if (R === 0) {
      ohmResult.textContent = "Помилка: R не може бути 0";
      return;
    }
    const value = U / R;
    currentInput.value = value;
    ohmResult.textContent = `I = ${value.toFixed(6)} А`;
    return;
  }

  if (I === 0) {
    ohmResult.textContent = "Помилка: I не може бути 0";
    return;
  }
  const value = U / I;
  resistanceInput.value = value;
  ohmResult.textContent = `R = ${value.toFixed(6)} Ом`;
}

function loadUnits() {
  const type = converterType.value;
  const units = Object.keys(unitConfig[type]);
  fromUnit.innerHTML = "";
  toUnit.innerHTML = "";

  units.forEach((u, idx) => {
    const a = document.createElement("option");
    a.value = u;
    a.textContent = u;
    fromUnit.appendChild(a);

    const b = document.createElement("option");
    b.value = u;
    b.textContent = u;
    toUnit.appendChild(b);

    if (idx === 1) toUnit.value = u;
  });
}

function convertUnits() {
  const value = parseFloat(unitValue.value);
  if (!Number.isFinite(value)) {
    convResult.textContent = "Помилка: введіть число";
    return;
  }

  const type = converterType.value;
  const from = fromUnit.value;
  const to = toUnit.value;

  const base = value * unitConfig[type][from];
  const result = base / unitConfig[type][to];

  convResult.textContent = `Результат: ${result}`;
}

function formatNumber(value) {
  return new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 6 }).format(value);
}

function normalizeNumericInput(raw) {
  let out = raw.replace(/\s+/g, "");
  out = out.replace(/,/g, ".");
  out = out.replace(/[^\d.]/g, "");

  const firstDot = out.indexOf(".");
  if (firstDot !== -1) {
    out = out.slice(0, firstDot + 1) + out.slice(firstDot + 1).replace(/\./g, "");
  }
  return out;
}

function formatThousands(raw) {
  const normalized = normalizeNumericInput(raw);
  if (!normalized) return "";

  const hasDecimalSeparator = normalized.includes(".");
  const [intPartRaw, fracPartRaw = ""] = normalized.split(".");
  const intPart = intPartRaw.replace(/^0+(?=\d)/, "") || "0";
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");

  if (!hasDecimalSeparator) return grouped;
  return `${grouped},${fracPartRaw}`;
}

function parseLocalizedNumber(raw) {
  const normalized = normalizeNumericInput(raw);
  if (!normalized) return NaN;
  return Number(normalized);
}

function setCurrencyOptions(rates) {
  const priority = ["UAH", "USD", "EUR", "PLN", "GBP", "CHF"];
  const available = Object.keys(rates);
  const other = available.filter((c) => !priority.includes(c)).sort();
  const ordered = priority.filter((c) => available.includes(c)).concat(other);

  currencyFrom.innerHTML = "";
  currencyTo.innerHTML = "";

  ordered.forEach((code) => {
    const optionA = document.createElement("option");
    optionA.value = code;
    optionA.textContent = code;
    currencyFrom.appendChild(optionA);

    const optionB = document.createElement("option");
    optionB.value = code;
    optionB.textContent = code;
    currencyTo.appendChild(optionB);
  });

  if (ordered.includes("USD")) currencyFrom.value = "USD";
  if (ordered.includes("UAH")) currencyTo.value = "UAH";
}

async function loadCurrencyRates() {
  currencyMeta.textContent = "Завантаження курсів...";

  try {
    const response = await fetch("/api/currency-rates", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    if (!data.rates || typeof data.rates !== "object") {
      throw new Error("Некоректний формат курсу");
    }

    currencyRates = data.rates;
    currencySourceDate = data.source_date || null;
    setCurrencyOptions(currencyRates);

    let meta = "Джерело: minfin.com.ua/ua/currency/";
    if (currencySourceDate) {
      meta += `, дата курсу: ${currencySourceDate}`;
    }
    currencyMeta.textContent = meta;
    currencyResult.textContent = "Результат: -";
  } catch (err) {
    currencyMeta.textContent = `Помилка завантаження курсів: ${err.message}`;
  }
}

function convertCurrency() {
  if (!currencyRates) {
    currencyResult.textContent = "Помилка: курси ще не завантажені";
    return;
  }

  const amount = parseLocalizedNumber(currencyAmount.value);
  if (!Number.isFinite(amount)) {
    currencyResult.textContent = "Помилка: введіть суму";
    return;
  }

  const from = currencyFrom.value;
  const to = currencyTo.value;
  const fromRate = currencyRates[from];
  const toRate = currencyRates[to];

  if (!fromRate || !toRate) {
    currencyResult.textContent = "Помилка: курс для вибраної валюти недоступний";
    return;
  }

  const amountInUah = amount * fromRate;
  const converted = amountInUah / toRate;
  currencyResult.textContent = `Результат: ${formatNumber(converted)} ${to}`;
}

function autoConvertCurrencyIfPossible() {
  if (!currencyAmount.value.trim()) {
    currencyResult.textContent = "Результат: -";
    return;
  }
  convertCurrency();
}

function swapCurrencies() {
  const from = currencyFrom.value;
  const to = currencyTo.value;
  currencyFrom.value = to;
  currencyTo.value = from;
  autoConvertCurrencyIfPossible();
}

evalBtn.addEventListener("click", evaluateExpression);
ohmBtn.addEventListener("click", calculateOhm);
convertBtn.addEventListener("click", convertUnits);
converterType.addEventListener("change", loadUnits);
currencyConvertBtn.addEventListener("click", convertCurrency);
currencyRefreshBtn.addEventListener("click", loadCurrencyRates);
currencySwapBtn.addEventListener("click", swapCurrencies);
currencyAmount.addEventListener("input", () => {
  currencyAmount.value = formatThousands(currencyAmount.value);
  autoConvertCurrencyIfPossible();
});
currencyFrom.addEventListener("change", autoConvertCurrencyIfPossible);
currencyTo.addEventListener("change", autoConvertCurrencyIfPossible);

exprInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") evaluateExpression();
});

loadUnits();
loadCurrencyRates();
