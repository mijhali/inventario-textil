/**
 * WEB_URL puede traer varias direcciones separadas por coma (por ejemplo, el
 * dominio de producción y el de Vercel). CORS acepta todas.
 */
export function webOrigins(value = "http://localhost:3200") {
  return value
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}
