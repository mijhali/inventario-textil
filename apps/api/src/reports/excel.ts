import ExcelJS from "exceljs";

export type ColumnType =
  "text" | "int" | "money" | "decimal" | "percent" | "date";

export interface Column<T> {
  header: string;
  type: ColumnType;
  width?: number;
  value: (row: T) => string | number | Date | null;
}

export interface Sheet<T> {
  name: string;
  title: string;
  subtitle?: string;
  columns: Column<T>[];
  rows: T[];
  /** Fila de totales: el valor por columna (null deja la celda vacía). */
  totals?: (string | number | null)[];
}

const FORMATS: Record<ColumnType, string | undefined> = {
  text: undefined,
  int: "#,##0",
  // Los montos llegan en céntimos y se escriben en soles.
  money: '"S/" #,##0.00',
  decimal: "#,##0.00",
  percent: "0.0%",
  date: "dd/mm/yyyy hh:mm",
};

const toCell = (type: ColumnType, v: string | number | Date | null) => {
  if (v === null || v === undefined) return null;
  if (type === "money" && typeof v === "number") return v / 100;
  if (type === "percent" && typeof v === "number") return v / 100;
  return v;
};

/**
 * Libro de Excel con una hoja: título, encabezado fijo con filtros, formato
 * de soles y fila de totales. Devuelve el archivo .xlsx en memoria.
 */
export async function buildWorkbook<T>(sheet: Sheet<T>) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Telar Índigo";
  wb.created = new Date();
  const ws = wb.addWorksheet(sheet.name.slice(0, 31));

  ws.addRow([sheet.title]).font = { bold: true, size: 14 };
  ws.addRow([sheet.subtitle ?? ""]).font = { color: { argb: "FF666666" } };
  ws.addRow([]);

  const header = ws.addRow(sheet.columns.map((c) => c.header));
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1F3A5F" },
    };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  const headerRow = header.number;

  for (const row of sheet.rows) {
    ws.addRow(sheet.columns.map((c) => toCell(c.type, c.value(row))));
  }

  if (sheet.totals) {
    const t = ws.addRow(
      sheet.totals.map((v, i) => toCell(sheet.columns[i].type, v)),
    );
    t.font = { bold: true };
    t.eachCell((cell) => {
      cell.border = { top: { style: "thin" } };
    });
  }

  sheet.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c.width ?? (c.type === "text" ? 24 : 14);
    const fmt = FORMATS[c.type];
    if (fmt) col.numFmt = fmt;
  });

  ws.views = [{ state: "frozen", ySplit: headerRow }];
  ws.autoFilter = {
    from: { row: headerRow, column: 1 },
    to: { row: headerRow + sheet.rows.length, column: sheet.columns.length },
  };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
