# Telar Índigo · Inventario, compras y ventas

Sistema web para una distribuidora mayorista de jeans y prendas de denim: catálogo con tallas y colores, existencias en dos bodegas, compras con costo promedio, pedidos con precios por volumen, reportes con exportación a Excel y usuarios con permisos por módulo. Telar Índigo es una empresa inventada: los clientes, proveedores, RUC y cifras son **datos de ejemplo**.

**Demo:** [telar-indigo.vercel.app](https://telar-indigo.vercel.app). En la pantalla de entrada hay un botón por rol que entra con un clic. Si nadie la usó en un rato, la primera carga tarda unos segundos mientras la API despierta, y los datos vuelven a los de ejemplo cada día.

Lo que más cuida el sistema es el stock: **dos pedidos al mismo tiempo nunca venden la misma última prenda**, y hay un test automático que lo prueba (ver [Concurrencia](#concurrencia-la-última-prenda)).

## Capturas

![Inicio en escritorio: inventario valorizado, pedidos pendientes, ventas por semana y alertas de stock](docs/capturas/escritorio-inicio.jpg)

| Inicio de Ventas en el celular (sin costos)                                                                                | Pedidos pendientes en el celular                                                                          | Existencias en el celular                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| <img src="docs/capturas/celular-inicio.jpg" alt="Inicio del rol Ventas en el celular, sin costos ni márgenes" width="260"> | <img src="docs/capturas/celular-pedidos.jpg" alt="Lista de pedidos pendientes en el celular" width="260"> | <img src="docs/capturas/celular-existencias.jpg" alt="Existencias por variante en el celular" width="260"> |

| Reporte de rentabilidad por referencia                                               | Pedido despachado con su costo fijado                                   |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| ![Rentabilidad y márgenes por referencia](docs/capturas/escritorio-rentabilidad.jpg) | ![Detalle de un pedido despachado](docs/capturas/escritorio-pedido.jpg) |

| Existencias con disponible y comprometido                           | Roles y permisos por módulo                                       |
| ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| ![Existencias por bodega](docs/capturas/escritorio-existencias.jpg) | ![Editor de roles y permisos](docs/capturas/escritorio-roles.jpg) |

## Usuarios de prueba

El seed crea un usuario por rol. La contraseña de todos es la de `SEED_PASSWORD` en `.env` (por defecto `telar-demo-2026`). En la pantalla de entrada hay un botón por rol que entra con un clic.

| Usuario                   | Rol            | Qué puede hacer                                                                     |
| ------------------------- | -------------- | ----------------------------------------------------------------------------------- |
| `admin@telarindigo.pe`    | Administración | Todo, incluidos usuarios, roles y permisos                                          |
| `gerencia@telarindigo.pe` | Gerencia       | Ve todo, con costos, márgenes, reportes y el registro de actividad; no cambia datos |
| `compras@telarindigo.pe`  | Compras        | Proveedores, compras y costos; crea referencias; ve el inventario y los reportes    |
| `ventas@telarindigo.pe`   | Ventas         | Clientes, pedidos y listas de precios; ve el stock, **sin costos**                  |
| `bodega@telarindigo.pe`   | Bodega         | Entradas, salidas, ajustes y traslados; recibe compras y despacha pedidos           |

## Qué hace

**Productos.** Cada referencia (por ejemplo `JN-501 Jean clásico recto hombre`) tiene categoría y variantes por talla y color, cada una con su SKU (`JN501-NEG-32`), su stock mínimo y su costo promedio. Los precios van por lista y por volumen: una referencia puede costar S/ 54 la unidad y S/ 51 desde la docena.

**Inventario.** Dos bodegas (Bodega Central en Ate y la tienda de Gamarra). Para cada variante y bodega se lleva el stock **físico**, el **comprometido** (en pedidos pendientes) y el **disponible** (físico menos comprometido). Se registran entradas, salidas, ajustes por conteo físico y traslados entre bodegas, y cada cambio queda en el historial de movimientos con quién, cuándo, el saldo y el costo. Las variantes por debajo de su mínimo aparecen como alertas.

**Compras y costos.** Proveedores y órdenes de compra con flete, estiba u otros gastos. Al recibir la compra, los gastos se reparten entre las líneas según su valor (costo puesto en bodega), el stock sube y el **costo promedio ponderado** de cada variante se recalcula:

```
costo nuevo = (stock actual × costo actual + unidades recibidas × costo puesto en bodega) / stock total
```

**Ventas.** Clientes con su lista de precios (Mayorista, Distribuidor o Tienda) y su descuento. Al crear un pedido, el precio de cada referencia sale de su escala por volumen, sumando todas sus tallas y colores: una docena surtida paga precio de docena. El pedido **compromete** el stock al crearse; al despacharlo, las prendas salen de la bodega y se fija el costo de lo vendido para el margen. Anular un pedido pendiente libera lo comprometido.

**Reportes.** Inventario valorizado, rotación (días de stock y clase Alta, Media, Baja o Sin ventas), rentabilidad y margen por referencia, historial de compras y de ventas. Todos se filtran por fechas, bodega o categoría y se exportan a Excel.

**Administración.** Usuarios, roles con un nivel por módulo (sin acceso, ver o editar) y un registro de actividad con quién hizo qué y cuándo, que se guarda en la misma transacción que el cambio.

## Concurrencia: la última prenda

Cada operación de stock es **una sola sentencia `UPDATE` con la condición dentro**. Comprometer prendas para un pedido, por ejemplo:

```sql
UPDATE "Stock" SET "reserved" = "reserved" + 1
WHERE "variantId" = $1 AND "warehouseId" = $2
  AND "onHand" - "reserved" >= 1
RETURNING "onHand", "reserved";
```

Si dos pedidos llegan a la vez por la última prenda, PostgreSQL bloquea la fila: el segundo espera a que termine el primero, vuelve a evaluar la condición con el valor nuevo, no actualiza nada y la API responde **409** con «No hay suficiente stock». No hace falta leer y luego escribir, que es justo donde se cuela el error.

Además:

- Las líneas de un pedido se bloquean siempre en el mismo orden (variante y bodega), así dos pedidos cruzados no se traban entre sí (deadlock).
- Un pedido con varias prendas es todo o nada: si una no alcanza, la transacción entera se deshace.
- Los cambios de estado (despachar, anular, recibir una compra) son `UPDATE ... WHERE status = 'PENDING'`: un doble clic o dos personas a la vez solo lo hacen una vez.
- La base tiene restricciones `CHECK` (`onHand >= 0`, `0 <= reserved <= onHand`) como última defensa.

`apps/api/test/concurrencia.e2e-spec.ts` lo prueba contra un PostgreSQL real, con peticiones HTTP en paralelo:

| Test                                                  | Qué comprueba                                       |
| ----------------------------------------------------- | --------------------------------------------------- |
| Dos pedidos simultáneos por la última prenda          | Uno recibe 201 y el otro 409; el stock queda bien   |
| 20 pedidos a la vez por 5 prendas                     | Exactamente 5 se crean                              |
| Un pedido de varias prendas compite con otro          | Es todo o nada: no queda nada comprometido a medias |
| Una salida de bodega y un pedido por la última prenda | Solo uno pasa                                       |
| Dos despachos simultáneos del mismo pedido            | Las prendas salen una sola vez                      |

Para comprobar que el test sirve, se probó con una versión ingenua de `reserve` (leer el stock y luego escribir): el test falla.

## Permisos

Los permisos se revisan en la API, no solo en el menú: cada ruta declara qué módulo y nivel pide, y el guard vuelve a leer el usuario y su rol en cada petición, así un rol cambiado o un usuario desactivado vale desde la siguiente petición. Los costos (costo promedio, costo de cada movimiento, valor del inventario, costo de lo vendido) solo se envían a quien tiene Compras o Reportes; para el resto, la API los manda vacíos. El rol Administración no puede perder el permiso de administrar, y un rol con usuarios no se puede borrar.

## Tecnologías

| Parte      | Elección                                                            |
| ---------- | ------------------------------------------------------------------- |
| Web        | Next.js 16 (App Router, server actions), TypeScript, Tailwind CSS 4 |
| API        | NestJS 12, Prisma 7, PostgreSQL                                     |
| Validación | zod, en los formularios y en la API                                 |
| Excel      | ExcelJS, generado en la API                                         |
| Tests      | Vitest y Supertest, con PostgreSQL real para los e2e                |
| Monorepo   | npm workspaces: `apps/web` y `apps/api`                             |

## Cómo correrlo en local

Necesitas Node.js 22.18 o más nuevo. No hace falta instalar PostgreSQL: `npm run db:local` descarga y levanta uno real con el paquete `embedded-postgres`.

```bash
npm install
cp .env.example .env
npm run db:local      # PostgreSQL en el puerto 54330, con las bases telar y telar_test
npm run db:migrate    # crea las tablas
npm run db:seed       # carga 120 días de operación de ejemplo y los usuarios de prueba
npm run dev           # API en http://localhost:4200 y web en http://localhost:3200
```

Cambia `JWT_SECRET` en `.env` por una cadena aleatoria (el comando para generarla está en el archivo). Para apagar la base: `npm run db:stop`.

Los datos de ejemplo no se escriben a mano: el seed simula 120 días de operación **con los mismos servicios que usa la API**, con fechas pasadas. Hay compras recibidas, una pendiente y una anulada, unos 90 pedidos (los de los últimos días siguen pendientes), traslados entre bodegas, ajustes por conteo y salidas de prendas con falla. Así los reportes, el costo promedio y los saldos del historial cuadran entre sí.

## Comandos

| Comando             | Qué hace                                                              |
| ------------------- | --------------------------------------------------------------------- |
| `npm run dev`       | API y web en modo desarrollo                                          |
| `npm test`          | Tests unitarios (precios por volumen, costos, fechas, permisos, SKU)  |
| `npm run test:e2e`  | Tests contra `telar_test`: concurrencia, flujos y modo demo           |
| `npm run lint`      | ESLint en la web y la API                                             |
| `npm run typecheck` | Revisa los tipos de TypeScript                                        |
| `npm run db:seed`   | Vuelve a cargar los datos de ejemplo (borra los actuales)             |
| `npm run db:reset`  | Borra la base local, aplica las migraciones y carga los datos         |
| `npm run capturas`  | Vuelve a tomar las capturas de `docs/capturas` con Chrome sin ventana |

## Publicación

La demo corre así: la API y la base en Railway, y la web en Vercel. Para publicar otra copia:

**API y base de datos.** Cualquier hosting con Docker y PostgreSQL (por ejemplo, Railway). La imagen se construye desde la raíz con `apps/api/Dockerfile` (en Railway, la variable `RAILWAY_DOCKERFILE_PATH=apps/api/Dockerfile`); al arrancar aplica las migraciones pendientes. Variables del servicio:

| Variable        | Valor                                                                   |
| --------------- | ----------------------------------------------------------------------- |
| `DATABASE_URL`  | La de PostgreSQL en el hosting                                          |
| `JWT_SECRET`    | Una cadena larga y aleatoria (ver `.env.example`)                       |
| `WEB_URL`       | La dirección de la web                                                  |
| `DEMO_MODE`     | `true` en la demo pública                                               |
| `SEED_PASSWORD` | La contraseña de los usuarios de prueba (por defecto `telar-demo-2026`) |

Con `DEMO_MODE=true`:

- Los datos vuelven a los de ejemplo cada día a las 4:00 (hora de Lima), y también al arrancar si nunca se cargaron o son de otro día. Así el primer despliegue arranca con datos y los reportes siempre muestran los últimos 120 días. Mientras se recargan (unos 10 segundos), la API responde 503 con un aviso.
- Los cinco usuarios y roles de prueba no se pueden cambiar ni borrar: cualquier visita entra como Administración, y sin esto podría dejar a las demás sin acceso. Los usuarios y roles nuevos sí se pueden cambiar.

Para que el servicio no gaste crédito sin visitas, en Railway se activa la suspensión (Serverless): al despertar, si los datos son de otro día, se recargan antes de responder.

**Web (Vercel).** Importa el repositorio con `apps/web` como carpeta raíz y define `NEXT_PUBLIC_API_URL` con la dirección de la API.

## Decisiones técnicas

- **PostgreSQL real también en los tests.** La concurrencia depende de los bloqueos de fila de la base, así que no se puede probar con una base en memoria ni con mocks. `embedded-postgres` lo levanta sin instalar nada.
- **El dinero va en céntimos** (enteros) y el costo promedio en `Decimal` con cuatro decimales, para que repartir el flete o promediar costos no acumule errores de redondeo.
- **El pedido guarda el precio y, al despacharse, el costo** de cada línea: si después cambia la lista de precios o el costo promedio, el pedido y el margen siguen diciendo lo que pasó.
- **El stock comprometido es una columna**, no una suma de pedidos: el disponible se lee en una consulta y la condición del `UPDATE` lo protege.
- **La sesión** es el token de la API en una cookie `httpOnly`: el navegador no puede leerlo, y las páginas y acciones de la web llaman a la API desde el servidor de Next.
- **Las fechas de los reportes van en hora de Lima** (UTC−5), sin depender de la zona horaria del servidor.

---

Proyecto de portafolio de Mijhali. Telar Índigo, sus clientes, proveedores y cifras son ficticios.
