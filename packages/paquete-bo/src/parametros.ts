export type ClaveParametroBo =
  | 'iva_alicuota'
  | 'iva_regimen'
  | 'it_alicuota'
  | 'iue_alicuota'
  | 'retencion_iue_bienes'
  | 'retencion_iue_servicios'
  | 'retencion_it'
  | 'rc_iva_alicuota'
  | 'umbral_bancarizacion_bob';

export interface ParametroNormativoBo {
  clave: ClaveParametroBo;
  valor: string;
  vigente_desde: string;
  vigente_hasta?: string | null;
  base_normativa: string;
  verificado: boolean;
}

/**
 * Parámetros tributarios de referencia para Bolivia.
 * Todos los marcados con verificado = false requieren confirmación formal
 * de un Contador Público Autorizado (CPA) antes de promoverse a producción.
 */
export const PARAMETROS_BOLIVIA_DEFECTO: readonly ParametroNormativoBo[] = [
  {
    clave: 'iva_alicuota',
    valor: '0.13',
    vigente_desde: '1986-05-20',
    base_normativa: 'Ley 843, Art. 15',
    verificado: false,
  },
  {
    clave: 'iva_regimen',
    valor: 'incluido',
    vigente_desde: '1986-05-20',
    base_normativa: 'Ley 843 (sujeto a fecha de vigencia de Ley 1733)',
    verificado: false,
  },
  {
    clave: 'it_alicuota',
    valor: '0.03',
    vigente_desde: '1986-05-20',
    base_normativa: 'Ley 843, Art. 75',
    verificado: false,
  },
  {
    clave: 'iue_alicuota',
    valor: '0.25',
    vigente_desde: '1994-12-22',
    base_normativa: 'Ley 843 / DS 24051',
    verificado: false,
  },
  {
    clave: 'retencion_iue_bienes',
    valor: '0.05',
    vigente_desde: '1995-06-29',
    base_normativa: 'DS 24051, Art. 3 (por confirmar CPA)',
    verificado: false,
  },
  {
    clave: 'retencion_iue_servicios',
    valor: '0.125',
    vigente_desde: '1995-06-29',
    base_normativa: 'DS 24051, Art. 3 (por confirmar CPA)',
    verificado: false,
  },
  {
    clave: 'retencion_it',
    valor: '0.03',
    vigente_desde: '1986-05-20',
    base_normativa: 'Ley 843 / DS 21532 (por confirmar CPA)',
    verificado: false,
  },
  {
    clave: 'rc_iva_alicuota',
    valor: '0.13',
    vigente_desde: '1986-05-20',
    base_normativa: 'Ley 843, Art. 30',
    verificado: false,
  },
  {
    clave: 'umbral_bancarizacion_bob',
    valor: '50000',
    vigente_desde: '2011-05-20',
    base_normativa: 'DS 27874 / RND SIN Bancarización',
    verificado: false,
  },
];

export function resolverParametroVigente(
  clave: ClaveParametroBo,
  fecha: string,
  catalogo: readonly ParametroNormativoBo[] = PARAMETROS_BOLIVIA_DEFECTO,
): ParametroNormativoBo {
  const candidatos = catalogo
    .filter(
      (p) =>
        p.clave === clave &&
        p.vigente_desde <= fecha &&
        (p.vigente_hasta === undefined || p.vigente_hasta === null || p.vigente_hasta >= fecha),
    )
    .sort((a, b) => b.vigente_desde.localeCompare(a.vigente_desde));

  const vigente = candidatos[0];
  if (!vigente) {
    throw new Error(`No existe parámetro vigente "${clave}" para la fecha ${fecha}`);
  }
  return vigente;
}
