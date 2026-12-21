import { z } from 'zod';

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const PATRON_SHA256 = /^[0-9a-f]{64}$/;
const PATRON_MONTO = /^\d+(\.\d{1,4})?$/;

export const lineaGobernanzaSchema = z.object({
  cuenta_codigo: z.string().min(1),
  descripcion: z.string().optional(),
  debe_funcional: z.string().regex(PATRON_MONTO, 'Monto decimal inválido en debe_funcional'),
  haber_funcional: z.string().regex(PATRON_MONTO, 'Monto decimal inválido en haber_funcional'),
  contraparte_nit: z.string().nullable().optional(),
  documento_tipo: z.string().nullable().optional(),
  documento_numero: z.string().nullable().optional(),
});

export const registroGobernanzaSchema = z.object({
  origen_registro_id: z.string().min(1),
  origen_instancia_id: z.string().min(1),
  origen_huella_cierre: z
    .string()
    .regex(PATRON_SHA256, 'origen_huella_cierre debe ser SHA-256 hexadecimal de 64 caracteres'),
  familia: z.enum(['costo', 'ingreso']).default('costo'),
  fecha_contable: z.string().regex(PATRON_FECHA, 'fecha_contable debe tener formato YYYY-MM-DD'),
  glosa: z.string().min(1),
  moneda_transaccion: z.string().length(3).default('BOB'),
  tipo_cambio: z.string().regex(PATRON_MONTO).default('1'),
  lineas: z.array(lineaGobernanzaSchema).min(2),
});

export const loteGobernanzaSchema = z.object({
  referencia_lote: z.string().min(1),
  origen_sistema: z.string().min(1).default('gobernanza_contable'),
  registros: z.array(registroGobernanzaSchema).min(1),
});

export type LineaGobernanza = z.infer<typeof lineaGobernanzaSchema>;
export type RegistroGobernanza = z.infer<typeof registroGobernanzaSchema>;
export type LoteGobernanza = z.infer<typeof loteGobernanzaSchema>;
