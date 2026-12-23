import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Query,
  StreamableFile,
} from "@nestjs/common";
import {
  type AuthUser,
  CurrentUser,
  Requires,
} from "../auth/auth.decorators.js";
import { type Column, buildWorkbook } from "./excel.js";
import {
  type ReportName,
  type ReportQuery,
  reportQuerySchema,
  REPORTS,
  ReportsService,
} from "./reports.service.js";

const XLSX =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  /** Pantalla de inicio: cualquiera con sesión. */
  @Get("dashboard")
  dashboard(@CurrentUser() user: AuthUser) {
    return this.reports.dashboard(user);
  }

  @Get("reports/:name")
  @Requires(["REPORTS", "VIEW"])
  report(
    @Param("name") name: string,
    @Query({ schema: reportQuerySchema }) q: ReportQuery,
  ) {
    return this.run(this.check(name), q);
  }

  /** El mismo reporte como archivo de Excel. */
  @Get("reports/:name/excel")
  @Requires(["REPORTS", "VIEW"])
  async excel(
    @Param("name") name: string,
    @Query({ schema: reportQuerySchema }) q: ReportQuery,
  ) {
    const report = this.check(name);
    const file = await this.workbook(report, q);
    return new StreamableFile(file.buffer, {
      type: XLSX,
      disposition: `attachment; filename="${file.filename}"`,
      length: file.buffer.length,
    });
  }

  private check(name: string): ReportName {
    if (!(REPORTS as readonly string[]).includes(name))
      throw new BadRequestException("Ese reporte no existe.");
    return name as ReportName;
  }

  private run(name: ReportName, q: ReportQuery) {
    switch (name) {
      case "valorizado":
        return this.reports.valuation(q);
      case "rotacion":
        return this.reports.rotation(q);
      case "rentabilidad":
        return this.reports.profitability(q);
      case "compras":
        return this.reports.purchases(q);
      case "ventas":
        return this.reports.sales(q);
    }
  }

  private async workbook(name: ReportName, q: ReportQuery) {
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `telar-${name}-${stamp}.xlsx`;
    const range = (p: { desde: string; hasta: string }) =>
      `Del ${p.desde} al ${p.hasta}`;

    if (name === "valorizado") {
      const r = await this.reports.valuation(q);
      type Row = (typeof r.items)[number];
      const columns: Column<Row>[] = [
        {
          header: "Referencia",
          type: "text",
          width: 12,
          value: (x) => x.reference,
        },
        { header: "Prenda", type: "text", width: 34, value: (x) => x.name },
        {
          header: "Categoría",
          type: "text",
          width: 16,
          value: (x) => x.category,
        },
        { header: "Existencia", type: "int", value: (x) => x.units },
        { header: "Comprometidas", type: "int", value: (x) => x.reserved },
        { header: "Costo promedio", type: "money", value: (x) => x.avgCost },
        { header: "Valor", type: "money", width: 16, value: (x) => x.value },
      ];
      const buffer = await buildWorkbook({
        name: "Inventario valorizado",
        title: "Inventario valorizado",
        subtitle: `Al ${stamp}, con el costo promedio ponderado`,
        columns,
        rows: r.items,
        totals: [
          "Total",
          null,
          null,
          r.total.units,
          r.total.reserved,
          null,
          r.total.value,
        ],
      });
      return { buffer, filename };
    }

    if (name === "rotacion") {
      const r = await this.reports.rotation(q);
      type Row = (typeof r.items)[number];
      const columns: Column<Row>[] = [
        {
          header: "Referencia",
          type: "text",
          width: 12,
          value: (x) => x.reference,
        },
        { header: "Prenda", type: "text", width: 34, value: (x) => x.name },
        {
          header: "Categoría",
          type: "text",
          width: 16,
          value: (x) => x.category,
        },
        { header: "Stock inicial", type: "int", value: (x) => x.startStock },
        { header: "Vendidas", type: "int", value: (x) => x.sold },
        { header: "Stock final", type: "int", value: (x) => x.endStock },
        { header: "Rotación", type: "decimal", value: (x) => x.rotation },
        { header: "Días de stock", type: "int", value: (x) => x.daysOfStock },
        { header: "Clase", type: "text", width: 12, value: (x) => x.class },
      ];
      return {
        buffer: await buildWorkbook({
          name: "Rotación",
          title: "Rotación por referencia",
          subtitle: range(r.period),
          columns,
          rows: r.items,
        }),
        filename,
      };
    }

    if (name === "rentabilidad") {
      const r = await this.reports.profitability(q);
      type Row = (typeof r.items)[number];
      const columns: Column<Row>[] = [
        {
          header: "Referencia",
          type: "text",
          width: 12,
          value: (x) => x.reference,
        },
        { header: "Prenda", type: "text", width: 34, value: (x) => x.name },
        {
          header: "Categoría",
          type: "text",
          width: 16,
          value: (x) => x.category,
        },
        { header: "Prendas", type: "int", value: (x) => x.units },
        { header: "Precio promedio", type: "money", value: (x) => x.avgPrice },
        {
          header: "Venta neta",
          type: "money",
          width: 16,
          value: (x) => x.revenue,
        },
        { header: "Costo", type: "money", width: 16, value: (x) => x.cost },
        { header: "Margen", type: "money", width: 16, value: (x) => x.margin },
        { header: "Margen %", type: "percent", value: (x) => x.marginPct },
      ];
      const t = r.total;
      return {
        buffer: await buildWorkbook({
          name: "Rentabilidad",
          title: "Rentabilidad y márgenes por referencia",
          subtitle: `${range(r.period)} · pedidos despachados`,
          columns,
          rows: r.items,
          totals: [
            "Total",
            null,
            null,
            t.units,
            null,
            t.revenue,
            t.cost,
            t.margin,
            t.marginPct,
          ],
        }),
        filename,
      };
    }

    if (name === "compras") {
      const r = await this.reports.purchases(q);
      type Row = (typeof r.items)[number];
      const columns: Column<Row>[] = [
        { header: "Compra", type: "text", width: 10, value: (x) => x.code },
        {
          header: "Recibida",
          type: "date",
          width: 18,
          value: (x) => x.receivedAt,
        },
        {
          header: "Proveedor",
          type: "text",
          width: 30,
          value: (x) => x.supplier,
        },
        {
          header: "Bodega",
          type: "text",
          width: 20,
          value: (x) => x.warehouse,
        },
        { header: "Factura", type: "text", width: 16, value: (x) => x.invoice },
        { header: "Prendas", type: "int", value: (x) => x.units },
        {
          header: "Mercadería",
          type: "money",
          width: 16,
          value: (x) => x.subtotal,
        },
        { header: "Gastos", type: "money", value: (x) => x.expenses },
        { header: "Total", type: "money", width: 16, value: (x) => x.total },
      ];
      const t = r.total;
      return {
        buffer: await buildWorkbook({
          name: "Compras",
          title: "Historial de compras",
          subtitle: range(r.period),
          columns,
          rows: r.items,
          totals: [
            "Total",
            null,
            null,
            null,
            null,
            t.units,
            t.subtotal,
            t.expenses,
            t.total,
          ],
        }),
        filename,
      };
    }

    const r = await this.reports.sales(q);
    type Row = (typeof r.items)[number];
    const columns: Column<Row>[] = [
      { header: "Pedido", type: "text", width: 10, value: (x) => x.code },
      { header: "Fecha", type: "date", width: 18, value: (x) => x.createdAt },
      { header: "Cliente", type: "text", width: 30, value: (x) => x.customer },
      { header: "Ciudad", type: "text", width: 14, value: (x) => x.city },
      { header: "Estado", type: "text", width: 12, value: (x) => x.status },
      { header: "Prendas", type: "int", value: (x) => x.units },
      { header: "Subtotal", type: "money", value: (x) => x.subtotal },
      { header: "Descuento", type: "money", value: (x) => x.discount },
      { header: "Total", type: "money", width: 16, value: (x) => x.total },
      { header: "Costo", type: "money", value: (x) => x.cost },
      { header: "Margen", type: "money", value: (x) => x.margin },
    ];
    const t = r.total;
    return {
      buffer: await buildWorkbook({
        name: "Ventas",
        title: "Historial de ventas",
        subtitle: `${range(r.period)} · los totales no cuentan los anulados`,
        columns,
        rows: r.items,
        totals: [
          "Total",
          null,
          null,
          null,
          null,
          t.units,
          t.subtotal,
          t.discount,
          t.total,
          null,
          null,
        ],
      }),
      filename,
    };
  }
}
