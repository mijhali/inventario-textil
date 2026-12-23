// Toma las capturas de docs/capturas con Chrome sin ventana (headless).
// Necesita la API (4200) y la web (3200) corriendo con los datos de ejemplo.
// Uso: node scripts/capturas.mjs [ruta-de-chrome]
// No usa dependencias: habla con Chrome por el protocolo de DevTools.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4200";
const WEB = process.env.WEB_URL || "http://localhost:3200";
const CLAVE = process.env.SEED_PASSWORD || "telar-demo-2026";
const CHROME =
  process.argv[2] || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PUERTO = 9333;
const SALIDA = join(import.meta.dirname, "..", "docs", "capturas");

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function entrar(email) {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: CLAVE }),
  });
  if (!res.ok)
    throw new Error(`No se pudo entrar como ${email}: ${res.status}`);
  return (await res.json()).accessToken;
}

async function pedidoDespachado(token) {
  const res = await fetch(`${API}/orders?estado=DISPATCHED&porPagina=5`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const d = await res.json();
  return (
    d.items.find((o) => o.customer.name !== "Clientes de mostrador")?.id ??
    d.items[0].id
  );
}

const perfil = mkdtempSync(join(tmpdir(), "telar-capturas-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PUERTO}`,
    `--user-data-dir=${perfil}`,
    "--no-first-run",
    "--hide-scrollbars",
    "--lang=es-PE",
    "about:blank",
  ],
  { stdio: "ignore" },
);

try {
  let pagina;
  for (let i = 0; i < 40 && !pagina; i++) {
    await esperar(250);
    pagina = await fetch(`http://127.0.0.1:${PUERTO}/json/list`)
      .then((r) => r.json())
      .then((l) => l.find((t) => t.type === "page"))
      .catch(() => undefined);
  }
  if (!pagina) throw new Error("Chrome no abrió el puerto de depuración.");

  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((r, e) => ((ws.onopen = r), (ws.onerror = e)));
  let id = 0;
  const pendientes = new Map();
  const eventos = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pendientes.has(d.id)) {
      const { ok, mal } = pendientes.get(d.id);
      pendientes.delete(d.id);
      d.error ? mal(new Error(d.error.message)) : ok(d.result);
    } else if (d.method) eventos.push(d.method);
  };
  const cdp = (method, params = {}) =>
    new Promise((ok, mal) => {
      pendientes.set(++id, { ok, mal });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await cdp("Page.enable");
  await cdp("Network.enable");

  async function captura(
    nombre,
    ruta,
    { ancho, alto, movil = false, token, largo = false },
  ) {
    await cdp("Network.clearBrowserCookies");
    if (token)
      await cdp("Network.setCookie", {
        name: "telar_sesion",
        value: token,
        url: WEB,
        httpOnly: true,
      });
    await cdp("Emulation.setDeviceMetricsOverride", {
      width: ancho,
      height: alto,
      deviceScaleFactor: movil ? 3 : 1,
      mobile: movil,
    });
    eventos.length = 0;
    await cdp("Page.navigate", { url: WEB + ruta });
    for (let i = 0; i < 80 && !eventos.includes("Page.loadEventFired"); i++)
      await esperar(100);
    await esperar(1200); // fuentes y animaciones de entrada
    let clip;
    if (largo) {
      const { cssContentSize } = await cdp("Page.getLayoutMetrics");
      clip = {
        x: 0,
        y: 0,
        width: ancho,
        height: Math.min(cssContentSize.height, alto * 2),
        scale: 1,
      };
    }
    const { data } = await cdp("Page.captureScreenshot", {
      format: "jpeg",
      quality: 88,
      captureBeyondViewport: Boolean(clip),
      ...(clip ? { clip } : {}),
    });
    writeFileSync(join(SALIDA, nombre), Buffer.from(data, "base64"));
    console.log(`  ${nombre}`);
  }

  mkdirSync(SALIDA, { recursive: true });
  const admin = await entrar("admin@telarindigo.pe");
  const ventas = await entrar("ventas@telarindigo.pe");
  const pedido = await pedidoDespachado(admin);
  const escritorio = { ancho: 1440, alto: 900 };
  const celular = { ancho: 390, alto: 844, movil: true };

  console.log("Capturas en docs/capturas:");
  await captura("escritorio-entrar.jpg", "/entrar", escritorio);
  await captura("escritorio-inicio.jpg", "/", { ...escritorio, token: admin });
  await captura("escritorio-existencias.jpg", "/inventario", {
    ...escritorio,
    token: admin,
  });
  await captura("escritorio-pedido.jpg", `/ventas/${pedido}`, {
    ...escritorio,
    token: admin,
  });
  await captura("escritorio-rentabilidad.jpg", "/reportes?r=rentabilidad", {
    ...escritorio,
    token: admin,
  });
  await captura("escritorio-roles.jpg", "/admin/roles", {
    ...escritorio,
    token: admin,
  });
  await captura("celular-inicio.jpg", "/", { ...celular, token: ventas });
  await captura("celular-pedidos.jpg", "/ventas?estado=PENDING", {
    ...celular,
    token: ventas,
  });
  await captura("celular-existencias.jpg", "/inventario", {
    ...celular,
    token: ventas,
  });
  ws.close();
} finally {
  chrome.kill();
  await esperar(500);
  rmSync(perfil, { recursive: true, force: true, maxRetries: 5 });
}
