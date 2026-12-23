// Códigos de SKU y orden de tallas.

const LETTER_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];

/** Para ordenar tallas: 28 < 30 < 32 y XS < S < M < L < XL. */
export function sizeOrder(size: string) {
  const n = Number(size.replace(",", "."));
  if (Number.isFinite(n)) return Math.round(n * 10);
  const i = LETTER_SIZES.indexOf(size.toUpperCase());
  return i >= 0 ? 1000 + i : 2000;
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .trim();

/**
 * Código corto del color: "Negro" → "NEG", "Azul oscuro" → "AZO",
 * "Celeste nevado" → "CEN".
 */
export function colorCode(color: string) {
  const words = plain(color).split(/\s+/).filter(Boolean);
  if (words.length === 0) return "XXX";
  if (words.length === 1) return words[0].slice(0, 3);
  return (
    words[0].slice(0, 2) +
    words
      .slice(1)
      .map((w) => w[0])
      .join("")
  ).slice(0, 4);
}

/** "JN-501", "Azul oscuro", "32" → "JN501-AZO-32". */
export function buildSku(reference: string, color: string, size: string) {
  return [
    plain(reference).replace(/\s+/g, ""),
    colorCode(color),
    plain(size).replace(/\s+/g, ""),
  ].join("-");
}
