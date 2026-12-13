const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitsToWords(num: number): string {
  if (num < 20) {
    return ONES[num];
  }
  const ten = Math.floor(num / 10);
  const unit = num % 10;
  return unit > 0 ? `${TENS[ten]} ${ONES[unit]}` : TENS[ten];
}

function threeDigitsToWords(num: number): string {
  const hundred = Math.floor(num / 100);
  const rest = num % 100;
  if (hundred > 0 && rest > 0) {
    return `${ONES[hundred]} hundred and ${twoDigitsToWords(rest)}`;
  }
  if (hundred > 0) {
    return `${ONES[hundred]} hundred`;
  }
  return twoDigitsToWords(rest);
}

function integerToSouthAsianWords(num: number): string {
  if (num === 0) return "Zero";

  const parts: string[] = [];

  const arab = Math.floor(num / 1_000_000_000);
  const crore = Math.floor((num % 1_000_000_000) / 10_000_000);
  const lakh = Math.floor((num % 10_000_000) / 100_000);
  const thousand = Math.floor((num % 100_000) / 1_000);
  const remainder = num % 1_000;

  if (arab > 0) {
    parts.push(`${integerToSouthAsianWords(arab)} arab`);
  }
  if (crore > 0) {
    parts.push(`${twoDigitsToWords(crore)} crore`);
  }
  if (lakh > 0) {
    parts.push(`${twoDigitsToWords(lakh)} lakh`);
  }
  if (thousand > 0) {
    parts.push(`${twoDigitsToWords(thousand)} thousand`);
  }
  if (remainder > 0) {
    parts.push(threeDigitsToWords(remainder));
  }

  return parts.join(" ");
}

/**
 * Converts a numeric string (commas allowed) into English words using
 * South Asian units (lakh, crore), matching the Khadija's ledger style.
 */
export function amountToEnglishWords(rawValue: string): string {
  const cleaned = rawValue.replace(/,/g, "").trim();
  if (!cleaned || cleaned === "-" || cleaned === "." || cleaned === "-.") {
    return "";
  }

  if (!/^-?\d{1,10}(\.\d{0,2})?$/.test(cleaned)) {
    return "";
  }

  const isNegative = cleaned.startsWith("-");
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const [intStr, decStr = ""] = unsigned.split(".");

  const intPart = Number(intStr || "0");
  const paisaPart = decStr ? Number(decStr.padEnd(2, "0")) : 0;

  if (!Number.isFinite(intPart) || !Number.isFinite(paisaPart)) {
    return "";
  }

  if (intPart === 0 && paisaPart === 0) {
    return "Zero rupees";
  }

  const wordsParts: string[] = [];
  if (intPart > 0) {
    wordsParts.push(`${integerToSouthAsianWords(intPart)} rupees`);
  }
  if (paisaPart > 0) {
    wordsParts.push(`${twoDigitsToWords(paisaPart)} paisa`);
  }

  const base = wordsParts.join(" and ");
  return isNegative ? `${base} (Advance)` : base;
}

export function formatRs(value: string | number): string {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    return "Rs 0.00";
  }

  return `Rs ${Math.abs(numeric).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
