import { z } from 'zod';

export const filaRcvCompraSchema = z.object({
  nit_proveedor: z.string().min(1),
  razon_social_proveedor: z.string().min(1),
  codigo_autorizacion: z.string().min(1),
  numero_factura: z.string().min(1),
  fecha_factura: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  importe_total: z.string(),
  importe_base_cf: z.string(),
  credito_fiscal: z.string(),
  tipo_compra: z.enum(['1', '2', '3', '4', '5']).default('1'),
});

export const filaRcvVentaSchema = z.object({
  fecha_factura: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  numero_factura: z.string().min(1),
  codigo_autorizacion: z.string().min(1),
  nit_ci_cliente: z.string().min(1),
  nombre_razon_social: z.string().min(1),
  importe_total: z.string(),
  importe_base_df: z.string(),
  debito_fiscal: z.string(),
  estado: z.enum(['V', 'A', 'C']).default('V'),
});

export type FilaRcvCompra = z.infer<typeof filaRcvCompraSchema>;
export type FilaRcvVenta = z.infer<typeof filaRcvVentaSchema>;

const PREFIJO_FORMULA = /^[=+\-@\t\r]/;

function sanitizarCeldaCsv(valor: string): string {
  const sinSaltos = valor.replace(/[\r\n]+/g, ' ').trim();
  const neutralizado = PREFIJO_FORMULA.test(sinSaltos) ? `'${sinSaltos}` : sinSaltos;
  if (neutralizado.includes(';') || neutralizado.includes('"')) {
    return `"${neutralizado.replace(/"/g, '""')}"`;
  }
  return neutralizado;
}

export function generarRegistroComprasCsv(filas: readonly FilaRcvCompra[]): string {
  const encabezado = [
    'NRO',
    'NIT_PROVEEDOR',
    'RAZON_SOCIAL_PROVEEDOR',
    'CODIGO_AUTORIZACION',
    'NUMERO_FACTURA',
    'FECHA_FACTURA',
    'IMPORTE_TOTAL',
    'IMPORTE_BASE_CF',
    'CREDITO_FISCAL',
    'TIPO_COMPRA',
  ].join(';');

  const lineas = filas.map((raw, i) => {
    const f = filaRcvCompraSchema.parse(raw);
    return [
      String(i + 1),
      f.nit_proveedor,
      f.razon_social_proveedor,
      f.codigo_autorizacion,
      f.numero_factura,
      f.fecha_factura,
      f.importe_total,
      f.importe_base_cf,
      f.credito_fiscal,
      f.tipo_compra,
    ]
      .map(sanitizarCeldaCsv)
      .join(';');
  });

  return [encabezado, ...lineas].join('\n');
}

export function generarRegistroVentasCsv(filas: readonly FilaRcvVenta[]): string {
  const encabezado = [
    'NRO',
    'FECHA_FACTURA',
    'NUMERO_FACTURA',
    'CODIGO_AUTORIZACION',
    'NIT_CI_CLIENTE',
    'NOMBRE_RAZON_SOCIAL',
    'IMPORTE_TOTAL',
    'IMPORTE_BASE_DF',
    'DEBITO_FISCAL',
    'ESTADO',
  ].join(';');

  const lineas = filas.map((raw, i) => {
    const f = filaRcvVentaSchema.parse(raw);
    return [
      String(i + 1),
      f.fecha_factura,
      f.numero_factura,
      f.codigo_autorizacion,
      f.nit_ci_cliente,
      f.nombre_razon_social,
      f.importe_total,
      f.importe_base_df,
      f.debito_fiscal,
      f.estado,
    ]
      .map(sanitizarCeldaCsv)
      .join(';');
  });

  return [encabezado, ...lineas].join('\n');
}
