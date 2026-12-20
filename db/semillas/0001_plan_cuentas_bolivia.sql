-- Contabilidad Abierta — Semilla 0001: Parámetros base y Plan de Cuentas Profesional Bolivia
-- Alineado a: NIIF para PYMES / NIIF Plenas, CTNAC (NC 1, NC 3, NC 6, NC 11),
-- Código de Comercio, Ley 843, DS 24051 (IUE y depreciaciones) y LGT.
--
-- Jerarquía estricta de 4 niveles (extensible por cada empresa a niveles 5 y 6):
--   Nivel 1: Capítulo (1, 2, 3, 4, 5, 6)
--   Nivel 2: Rubro (1.1, 1.2, ...)
--   Nivel 3: Subrubro / Grupo (1.1.1, 1.1.2, ...)
--   Nivel 4: Cuenta imputable base (1.1.1.01, ...)
--
-- Nota: Los parámetros tributarios marcados con verificado = false requieren validación
-- formal de un Contador Público Autorizado (CPA) boliviano antes de pasar a producción.

BEGIN;

-- ============================================================================
-- 1. Definición de parámetros globales
-- ============================================================================

INSERT INTO parametro_def (clave, descripcion, tipo, personalizable) VALUES
  ('iva_alicuota', 'Alícuota general del IVA (Ley 843)', 'numero', false),
  ('iva_regimen', 'Régimen de cálculo del IVA: incluido | separado (Ley 1733)', 'texto', false),
  ('it_alicuota', 'Alícuota del Impuesto a las Transacciones (IT)', 'numero', false),
  ('iue_alicuota', 'Alícuota del Impuesto sobre las Utilidades de las Empresas (IUE)', 'numero', false),
  ('retencion_iue_bienes', 'Retención IUE en compras de bienes sin factura', 'numero', false),
  ('retencion_iue_servicios', 'Retención IUE en compras de servicios sin factura', 'numero', false),
  ('retencion_it', 'Retención IT en compras sin factura', 'numero', false),
  ('rc_iva_alicuota', 'Alícuota del Régimen Complementario al IVA (RC-IVA)', 'numero', false),
  ('aplicar_nc3_ufv', 'Activar ajuste por inflación NC 3 (UFV / AITB) en la gestión', 'booleano', false),
  ('umbral_bancarizacion_bob', 'Umbral de bancarización obligatoria en bolivianos', 'numero', true)
ON CONFLICT (clave) DO NOTHING;

INSERT INTO parametro_pais (pais, clave, valor, vigente_desde, base_normativa, verificado) VALUES
  ('BO', 'iva_alicuota', '0.13', '1986-05-20', 'Ley 843, Art. 15', false),
  ('BO', 'iva_regimen', 'incluido', '1986-05-20', 'Ley 843 (sujeto a fecha de vigencia de Ley 1733)', false),
  ('BO', 'it_alicuota', '0.03', '1986-05-20', 'Ley 843, Art. 75', false),
  ('BO', 'iue_alicuota', '0.25', '1994-12-22', 'Ley 843 / DS 24051', false),
  ('BO', 'retencion_iue_bienes', '0.05', '1995-06-29', 'DS 24051, Art. 3 (por confirmar CPA)', false),
  ('BO', 'retencion_iue_servicios', '0.125', '1995-06-29', 'DS 24051, Art. 3 (por confirmar CPA)', false),
  ('BO', 'retencion_it', '0.03', '1986-05-20', 'Ley 843 / DS 21532 (por confirmar CPA)', false),
  ('BO', 'rc_iva_alicuota', '0.13', '1986-05-20', 'Ley 843, Art. 30', false),
  ('BO', 'aplicar_nc3_ufv', 'false', '2020-12-11', 'CTNAC Resolución CTNAC N° 03/2020 (confirmar vigencia actual)', false),
  ('BO', 'umbral_bancarizacion_bob', '50000', '2011-05-20', 'DS 27874 / RND SIN Bancarización', false)
ON CONFLICT (pais, clave, vigente_desde) DO NOTHING;

-- ============================================================================
-- 2. Plantilla de Plan de Cuentas Profesional Bolivia (NIIF / CTNAC)
-- ============================================================================

INSERT INTO plantilla_cuenta (
  pais, codigo, codigo_padre, nombre, nivel, naturaleza, saldo_normal, imputable, clasificacion_eeff, norma_referencia
) VALUES
  -- ==========================================================================
  -- 1. ACTIVO
  -- ==========================================================================
  ('BO', '1',         NULL,      'ACTIVO',                                            1, 'activo', 'deudor',   false, 'activo',                              'NIC 1 / NC 11'),

  -- 1.1 ACTIVO CORRIENTE
  ('BO', '1.1',       '1',       'ACTIVO CORRIENTE',                                  2, 'activo', 'deudor',   false, 'activo_corriente',                    'NIC 1'),

  -- 1.1.1 Disponibilidades
  ('BO', '1.1.1',     '1.1',     'DISPONIBILIDADES (EFECTIVO Y EQUIVALENTES)',        3, 'activo', 'deudor',   false, 'activo_corriente_disponibilidades',   'NIC 7'),
  ('BO', '1.1.1.01',  '1.1.1',   'Caja Moneda Nacional (BOB)',                        4, 'activo', 'deudor',   true,  'activo_corriente_disponibilidades',   'NIC 7'),
  ('BO', '1.1.1.02',  '1.1.1',   'Caja Moneda Extranjera (USD)',                      4, 'activo', 'deudor',   true,  'activo_corriente_disponibilidades',   'NIC 7 / NIC 21'),
  ('BO', '1.1.1.03',  '1.1.1',   'Caja Chica / Fondo Fijo',                           4, 'activo', 'deudor',   true,  'activo_corriente_disponibilidades',   'NIC 7'),
  ('BO', '1.1.1.04',  '1.1.1',   'Bancos Moneda Nacional (BOB)',                      4, 'activo', 'deudor',   true,  'activo_corriente_disponibilidades',   'NIC 7'),
  ('BO', '1.1.1.05',  '1.1.1',   'Bancos Moneda Extranjera (USD)',                    4, 'activo', 'deudor',   true,  'activo_corriente_disponibilidades',   'NIC 7 / NIC 21'),
  ('BO', '1.1.1.06',  '1.1.1',   'Fondos en Tránsito y Cobranzas por Depositar',      4, 'activo', 'deudor',   true,  'activo_corriente_disponibilidades',   'NIC 7'),
  ('BO', '1.1.1.07',  '1.1.1',   'Depósitos a Plazo Fijo (Hasta 90 días)',            4, 'activo', 'deudor',   true,  'activo_corriente_disponibilidades',   'NIC 7'),

  -- 1.1.2 Inversiones Temporarias
  ('BO', '1.1.2',     '1.1',     'INVERSIONES TEMPORARIAS',                           3, 'activo', 'deudor',   false, 'activo_corriente_inversiones',        'NIIF 9 / NIIF PYMES S11'),
  ('BO', '1.1.2.01',  '1.1.2',   'Depósitos a Plazo Fijo (Mayor a 90 días, CP)',      4, 'activo', 'deudor',   true,  'activo_corriente_inversiones',        'NIIF 9'),
  ('BO', '1.1.2.02',  '1.1.2',   'Inversiones en Títulos Valores a Corto Plazo',      4, 'activo', 'deudor',   true,  'activo_corriente_inversiones',        'NIIF 9'),

  -- 1.1.3 Exigible Comercial
  ('BO', '1.1.3',     '1.1',     'CUENTAS POR COBRAR COMERCIALES',                    3, 'activo', 'deudor',   false, 'activo_corriente_exigible_comercial', 'NIIF 9 / NIIF PYMES S11'),
  ('BO', '1.1.3.01',  '1.1.3',   'Cuentas por Cobrar Clientes (BOB)',                 4, 'activo', 'deudor',   true,  'activo_corriente_exigible_comercial', 'NIIF 9'),
  ('BO', '1.1.3.02',  '1.1.3',   'Cuentas por Cobrar Clientes (USD)',                 4, 'activo', 'deudor',   true,  'activo_corriente_exigible_comercial', 'NIIF 9 / NIC 21'),
  ('BO', '1.1.3.03',  '1.1.3',   'Documentos por Cobrar Comerciales',                 4, 'activo', 'deudor',   true,  'activo_corriente_exigible_comercial', 'NIIF 9'),
  ('BO', '1.1.3.04',  '1.1.3',   'Tarjetas de Crédito, Débito y QR por Cobrar',       4, 'activo', 'deudor',   true,  'activo_corriente_exigible_comercial', 'NIIF 9'),
  ('BO', '1.1.3.99',  '1.1.3',   'Previsión para Cuentas Incobrables',                4, 'activo', 'acreedor', true,  'activo_corriente_exigible_reg',       'NIIF 9 / DS 24051 Art. 17'),

  -- 1.1.4 Créditos Fiscales y Tributarios
  ('BO', '1.1.4',     '1.1',     'CRÉDITOS FISCALES Y TRIBUTARIOS',                   3, 'activo', 'deudor',   false, 'activo_corriente_tributario',         'Ley 843'),
  ('BO', '1.1.4.01',  '1.1.4',   'Crédito Fiscal IVA (13%)',                          4, 'activo', 'deudor',   true,  'activo_corriente_tributario',         'Ley 843'),
  ('BO', '1.1.4.02',  '1.1.4',   'Crédito Fiscal IVA Diferido / por Validar',         4, 'activo', 'deudor',   true,  'activo_corriente_tributario',         'Ley 843'),
  ('BO', '1.1.4.03',  '1.1.4',   'IUE Pagado por Compensar con IT',                   4, 'activo', 'deudor',   true,  'activo_corriente_tributario',         'Ley 843, Art. 77'),
  ('BO', '1.1.4.04',  '1.1.4',   'Anticipos y Pagos a Cuenta de Impuestos',           4, 'activo', 'deudor',   true,  'activo_corriente_tributario',         'Ley 843'),
  ('BO', '1.1.4.05',  '1.1.4',   'Notas de Crédito Fiscal / CEDEIM',                  4, 'activo', 'deudor',   true,  'activo_corriente_tributario',         'Ley 1489 / SIN'),

  -- 1.1.5 Otros Deudores y Anticipos
  ('BO', '1.1.5',     '1.1',     'OTRAS CUENTAS POR COBRAR Y ANTICIPOS',              3, 'activo', 'deudor',   false, 'activo_corriente_otros_exigibles',    'NIC 1'),
  ('BO', '1.1.5.01',  '1.1.5',   'Anticipos a Proveedores',                           4, 'activo', 'deudor',   true,  'activo_corriente_otros_exigibles',    'NIC 1'),
  ('BO', '1.1.5.02',  '1.1.5',   'Anticipos y Préstamos al Personal',                 4, 'activo', 'deudor',   true,  'activo_corriente_otros_exigibles',    'NIC 1'),
  ('BO', '1.1.5.03',  '1.1.5',   'Fondos con Cargo a Rendición de Cuentas',           4, 'activo', 'deudor',   true,  'activo_corriente_otros_exigibles',    'NIC 1'),
  ('BO', '1.1.5.04',  '1.1.5',   'Cuentas por Cobrar a Socios y Accionistas',         4, 'activo', 'deudor',   true,  'activo_corriente_otros_exigibles',    'NIC 24'),
  ('BO', '1.1.5.05',  '1.1.5',   'Deudores Varios',                                   4, 'activo', 'deudor',   true,  'activo_corriente_otros_exigibles',    'NIC 1'),

  -- 1.1.6 Realizable / Inventarios
  ('BO', '1.1.6',     '1.1',     'INVENTARIOS (REALIZABLE)',                          3, 'activo', 'deudor',   false, 'activo_corriente_inventarios',        'NIC 2'),
  ('BO', '1.1.6.01',  '1.1.6',   'Inventario de Mercaderías',                         4, 'activo', 'deudor',   true,  'activo_corriente_inventarios',        'NIC 2'),
  ('BO', '1.1.6.02',  '1.1.6',   'Inventario de Materias Primas y Materiales',        4, 'activo', 'deudor',   true,  'activo_corriente_inventarios',        'NIC 2'),
  ('BO', '1.1.6.03',  '1.1.6',   'Inventario de Productos en Proceso',                4, 'activo', 'deudor',   true,  'activo_corriente_inventarios',        'NIC 2'),
  ('BO', '1.1.6.04',  '1.1.6',   'Inventario de Productos Terminados',                4, 'activo', 'deudor',   true,  'activo_corriente_inventarios',        'NIC 2'),
  ('BO', '1.1.6.05',  '1.1.6',   'Inventario de Suministros, Repuestos y Envases',    4, 'activo', 'deudor',   true,  'activo_corriente_inventarios',        'NIC 2'),
  ('BO', '1.1.6.06',  '1.1.6',   'Mercaderías en Tránsito (Importaciones)',           4, 'activo', 'deudor',   true,  'activo_corriente_inventarios',        'NIC 2'),
  ('BO', '1.1.6.99',  '1.1.6',   'Previsión por Desvalorización de Inventarios',      4, 'activo', 'acreedor', true,  'activo_corriente_inventarios_reg',    'NIC 2'),

  -- 1.1.7 Gastos Pagados por Anticipado
  ('BO', '1.1.7',     '1.1',     'GASTOS PAGADOS POR ANTICIPADO',                     3, 'activo', 'deudor',   false, 'activo_corriente_diferidos',          'NIC 1'),
  ('BO', '1.1.7.01',  '1.1.7',   'Seguros Pagados por Anticipado',                    4, 'activo', 'deudor',   true,  'activo_corriente_diferidos',          'NIC 1'),
  ('BO', '1.1.7.02',  '1.1.7',   'Alquileres Pagados por Anticipado',                 4, 'activo', 'deudor',   true,  'activo_corriente_diferidos',          'NIC 1'),
  ('BO', '1.1.7.03',  '1.1.7',   'Suscripciones y Licencias Pagadas por Anticipado',  4, 'activo', 'deudor',   true,  'activo_corriente_diferidos',          'NIC 1'),
  ('BO', '1.1.7.04',  '1.1.7',   'Intereses Pagados por Anticipado',                  4, 'activo', 'deudor',   true,  'activo_corriente_diferidos',          'NIC 1'),

  -- 1.2 ACTIVO NO CORRIENTE
  ('BO', '1.2',       '1',       'ACTIVO NO CORRIENTE',                               2, 'activo', 'deudor',   false, 'activo_no_corriente',                 'NIC 1'),

  -- 1.2.1 Exigible a Largo Plazo
  ('BO', '1.2.1',     '1.2',     'EXIGIBLE A LARGO PLAZO',                            3, 'activo', 'deudor',   false, 'activo_no_corriente_exigible',        'NIC 1'),
  ('BO', '1.2.1.01',  '1.2.1',   'Cuentas y Documentos por Cobrar a Largo Plazo',     4, 'activo', 'deudor',   true,  'activo_no_corriente_exigible',        'NIIF 9'),
  ('BO', '1.2.1.02',  '1.2.1',   'Depósitos Entregados en Garantía',                  4, 'activo', 'deudor',   true,  'activo_no_corriente_exigible',        'NIC 1'),

  -- 1.2.2 Inversiones Permanentes
  ('BO', '1.2.2',     '1.2',     'INVERSIONES PERMANENTES',                           3, 'activo', 'deudor',   false, 'activo_no_corriente_inversiones',     'NIC 28 / NIIF 9'),
  ('BO', '1.2.2.01',  '1.2.2',   'Participaciones en Empresas Relacionadas',          4, 'activo', 'deudor',   true,  'activo_no_corriente_inversiones',     'NIC 28'),
  ('BO', '1.2.2.02',  '1.2.2',   'Acciones y Certificados de Aportación (Cooperativas)', 4, 'activo', 'deudor', true,  'activo_no_corriente_inversiones',     'NIIF 9'),

  -- 1.2.3 Propiedad, Planta y Equipo (Anexo DS 24051)
  ('BO', '1.2.3',     '1.2',     'PROPIEDAD, PLANTA Y EQUIPO (ACTIVOS FIJOS)',        3, 'activo', 'deudor',   false, 'activo_no_corriente_ppe',             'NIC 16 / DS 24051'),
  ('BO', '1.2.3.01',  '1.2.3',   'Terrenos',                                          4, 'activo', 'deudor',   true,  'activo_no_corriente_ppe',             'NIC 16 / DS 24051'),
  ('BO', '1.2.3.02',  '1.2.3',   'Edificaciones (40 años / 2,5%)',                    4, 'activo', 'deudor',   true,  'activo_no_corriente_ppe',             'NIC 16 / DS 24051'),
  ('BO', '1.2.3.03',  '1.2.3',   'Muebles y Enseres (10 años / 10%)',                 4, 'activo', 'deudor',   true,  'activo_no_corriente_ppe',             'NIC 16 / DS 24051'),
  ('BO', '1.2.3.04',  '1.2.3',   'Maquinaria en General (8 años / 12,5%)',            4, 'activo', 'deudor',   true,  'activo_no_corriente_ppe',             'NIC 16 / DS 24051'),
  ('BO', '1.2.3.05',  '1.2.3',   'Equipos e Instalaciones (8 años / 12,5%)',          4, 'activo', 'deudor',   true,  'activo_no_corriente_ppe',             'NIC 16 / DS 24051'),
  ('BO', '1.2.3.06',  '1.2.3',   'Vehículos Automotores (5 años / 20%)',              4, 'activo', 'deudor',   true,  'activo_no_corriente_ppe',             'NIC 16 / DS 24051'),
  ('BO', '1.2.3.07',  '1.2.3',   'Equipos de Computación (4 años / 25%)',             4, 'activo', 'deudor',   true,  'activo_no_corriente_ppe',             'NIC 16 / DS 24051'),
  ('BO', '1.2.3.08',  '1.2.3',   'Herramientas en General (4 años / 25%)',            4, 'activo', 'deudor',   true,  'activo_no_corriente_ppe',             'NIC 16 / DS 24051'),
  ('BO', '1.2.3.09',  '1.2.3',   'Obras en Construcción y Activos en Tránsito',       4, 'activo', 'deudor',   true,  'activo_no_corriente_ppe',             'NIC 16'),
  ('BO', '1.2.3.92',  '1.2.3',   'Depreciación Acumulada Edificaciones',              4, 'activo', 'acreedor', true,  'activo_no_corriente_ppe_dep',         'NIC 16 / DS 24051'),
  ('BO', '1.2.3.93',  '1.2.3',   'Depreciación Acumulada Muebles y Enseres',          4, 'activo', 'acreedor', true,  'activo_no_corriente_ppe_dep',         'NIC 16 / DS 24051'),
  ('BO', '1.2.3.94',  '1.2.3',   'Depreciación Acumulada Maquinaria en General',      4, 'activo', 'acreedor', true,  'activo_no_corriente_ppe_dep',         'NIC 16 / DS 24051'),
  ('BO', '1.2.3.95',  '1.2.3',   'Depreciación Acumulada Equipos e Instalaciones',    4, 'activo', 'acreedor', true,  'activo_no_corriente_ppe_dep',         'NIC 16 / DS 24051'),
  ('BO', '1.2.3.96',  '1.2.3',   'Depreciación Acumulada Vehículos Automotores',      4, 'activo', 'acreedor', true,  'activo_no_corriente_ppe_dep',         'NIC 16 / DS 24051'),
  ('BO', '1.2.3.97',  '1.2.3',   'Depreciación Acumulada Equipos de Computación',     4, 'activo', 'acreedor', true,  'activo_no_corriente_ppe_dep',         'NIC 16 / DS 24051'),
  ('BO', '1.2.3.98',  '1.2.3',   'Depreciación Acumulada Herramientas en General',    4, 'activo', 'acreedor', true,  'activo_no_corriente_ppe_dep',         'NIC 16 / DS 24051'),

  -- 1.2.4 Activos Intangibles
  ('BO', '1.2.4',     '1.2',     'ACTIVOS INTANGIBLES',                               3, 'activo', 'deudor',   false, 'activo_no_corriente_intangibles',     'NIC 38'),
  ('BO', '1.2.4.01',  '1.2.4',   'Software y Licencias Perpetuas',                    4, 'activo', 'deudor',   true,  'activo_no_corriente_intangibles',     'NIC 38'),
  ('BO', '1.2.4.02',  '1.2.4',   'Marcas, Patentes y Derechos de Autor',              4, 'activo', 'deudor',   true,  'activo_no_corriente_intangibles',     'NIC 38'),
  ('BO', '1.2.4.03',  '1.2.4',   'Gastos de Organización y Constitución',             4, 'activo', 'deudor',   true,  'activo_no_corriente_intangibles',     'DS 24051, Art. 27'),
  ('BO', '1.2.4.99',  '1.2.4',   'Amortización Acumulada de Intangibles',             4, 'activo', 'acreedor', true,  'activo_no_corriente_intangibles_reg', 'NIC 38'),

  -- 1.2.5 Impuesto Diferido y Otros Activos LP
  ('BO', '1.2.5',     '1.2',     'IMPUESTO DIFERIDO Y OTROS ACTIVOS NO CORRIENTES',   3, 'activo', 'deudor',   false, 'activo_no_corriente_otros',           'NIC 12'),
  ('BO', '1.2.5.01',  '1.2.5',   'Activo por Impuesto Diferido (IUE)',                4, 'activo', 'deudor',   true,  'activo_no_corriente_otros',           'NIC 12'),

  -- ==========================================================================
  -- 2. PASIVO
  -- ==========================================================================
  ('BO', '2',         NULL,      'PASIVO',                                            1, 'pasivo', 'acreedor', false, 'pasivo',                              'NIC 1 / NC 11'),

  -- 2.1 PASIVO CORRIENTE
  ('BO', '2.1',       '2',       'PASIVO CORRIENTE',                                  2, 'pasivo', 'acreedor', false, 'pasivo_corriente',                    'NIC 1'),

  -- 2.1.1 Obligaciones Comerciales
  ('BO', '2.1.1',     '2.1',     'OBLIGACIONES COMERCIALES',                          3, 'pasivo', 'acreedor', false, 'pasivo_corriente_comercial',          'NIC 1'),
  ('BO', '2.1.1.01',  '2.1.1',   'Cuentas por Pagar Proveedores (BOB)',               4, 'pasivo', 'acreedor', true,  'pasivo_corriente_comercial',          'NIC 1'),
  ('BO', '2.1.1.02',  '2.1.1',   'Cuentas por Pagar Proveedores (USD)',               4, 'pasivo', 'acreedor', true,  'pasivo_corriente_comercial',          'NIC 1 / NIC 21'),
  ('BO', '2.1.1.03',  '2.1.1',   'Documentos por Pagar Comerciales',                  4, 'pasivo', 'acreedor', true,  'pasivo_corriente_comercial',          'NIC 1'),
  ('BO', '2.1.1.04',  '2.1.1',   'Proveedores del Exterior (Importaciones)',          4, 'pasivo', 'acreedor', true,  'pasivo_corriente_comercial',          'NIC 21'),

  -- 2.1.2 Obligaciones Tributarias (SIN / Municipios)
  ('BO', '2.1.2',     '2.1',     'OBLIGACIONES TRIBUTARIAS',                          3, 'pasivo', 'acreedor', false, 'pasivo_corriente_tributario',         'Ley 843 / SIN'),
  ('BO', '2.1.2.01',  '2.1.2',   'Débito Fiscal IVA (13%)',                           4, 'pasivo', 'acreedor', true,  'pasivo_corriente_tributario',         'Ley 843'),
  ('BO', '2.1.2.02',  '2.1.2',   'IVA por Pagar (Saldo Mensual Neto)',                4, 'pasivo', 'acreedor', true,  'pasivo_corriente_tributario',         'Ley 843'),
  ('BO', '2.1.2.03',  '2.1.2',   'Impuesto a las Transacciones (IT 3%) por Pagar',    4, 'pasivo', 'acreedor', true,  'pasivo_corriente_tributario',         'Ley 843'),
  ('BO', '2.1.2.04',  '2.1.2',   'IUE por Pagar (25%)',                               4, 'pasivo', 'acreedor', true,  'pasivo_corriente_tributario',         'Ley 843 / DS 24051'),
  ('BO', '2.1.2.05',  '2.1.2',   'Retenciones IUE por Pagar (Bienes y Servicios)',    4, 'pasivo', 'acreedor', true,  'pasivo_corriente_tributario',         'DS 24051, Art. 3'),
  ('BO', '2.1.2.06',  '2.1.2',   'Retenciones IT por Pagar (3%)',                     4, 'pasivo', 'acreedor', true,  'pasivo_corriente_tributario',         'Ley 843 / DS 21532'),
  ('BO', '2.1.2.07',  '2.1.2',   'Retenciones RC-IVA por Pagar (Dependientes / Terceros)', 4, 'pasivo', 'acreedor', true, 'pasivo_corriente_tributario',      'Ley 843 / DS 21531'),
  ('BO', '2.1.2.08',  '2.1.2',   'Patentes e Impuestos Municipales por Pagar',        4, 'pasivo', 'acreedor', true,  'pasivo_corriente_tributario',         'Código Tributario'),

  -- 2.1.3 Obligaciones Laborales y Sociales (LGT / Gestora / CNS)
  ('BO', '2.1.3',     '2.1',     'OBLIGACIONES LABORALES Y SOCIALES',                 3, 'pasivo', 'acreedor', false, 'pasivo_corriente_laboral',            'NIC 19 / LGT'),
  ('BO', '2.1.3.01',  '2.1.3',   'Sueldos y Salarios por Pagar',                      4, 'pasivo', 'acreedor', true,  'pasivo_corriente_laboral',            'NIC 19 / LGT'),
  ('BO', '2.1.3.02',  '2.1.3',   'Aportes Laborales por Pagar (Gestora Pública SIP)', 4, 'pasivo', 'acreedor', true,  'pasivo_corriente_laboral',            'Ley 065'),
  ('BO', '2.1.3.03',  '2.1.3',   'Aportes Patronales por Pagar (CNS / Gestora / Provivienda)', 4, 'pasivo', 'acreedor', true, 'pasivo_corriente_laboral',     'Ley 065 / CSS'),
  ('BO', '2.1.3.04',  '2.1.3',   'Provisión para Aguinaldo de Navidad',               4, 'pasivo', 'acreedor', true,  'pasivo_corriente_laboral',            'LGT'),
  ('BO', '2.1.3.05',  '2.1.3',   'Provisión para Prima Anual y Vacaciones',           4, 'pasivo', 'acreedor', true,  'pasivo_corriente_laboral',            'LGT'),
  ('BO', '2.1.3.06',  '2.1.3',   'Finiquitos y Beneficios Sociales por Pagar CP',     4, 'pasivo', 'acreedor', true,  'pasivo_corriente_laboral',            'LGT'),

  -- 2.1.4 Obligaciones Financieras CP
  ('BO', '2.1.4',     '2.1',     'OBLIGACIONES FINANCIERAS A CORTO PLAZO',            3, 'pasivo', 'acreedor', false, 'pasivo_corriente_financiero',         'NIIF 9'),
  ('BO', '2.1.4.01',  '2.1.4',   'Préstamos Bancarios a Corto Plazo',                 4, 'pasivo', 'acreedor', true,  'pasivo_corriente_financiero',         'NIIF 9'),
  ('BO', '2.1.4.02',  '2.1.4',   'Porción Corriente de Préstamos a Largo Plazo',      4, 'pasivo', 'acreedor', true,  'pasivo_corriente_financiero',         'NIC 1'),
  ('BO', '2.1.4.03',  '2.1.4',   'Intereses Financieros por Pagar',                   4, 'pasivo', 'acreedor', true,  'pasivo_corriente_financiero',         'NIIF 9'),

  -- 2.1.5 Ingresos Diferidos y Otras Obligaciones CP
  ('BO', '2.1.5',     '2.1',     'INGRESOS DIFERIDOS Y OTRAS OBLIGACIONES CP',        3, 'pasivo', 'acreedor', false, 'pasivo_corriente_otros',              'NIIF 15'),
  ('BO', '2.1.5.01',  '2.1.5',   'Anticipos Recibidos de Clientes',                   4, 'pasivo', 'acreedor', true,  'pasivo_corriente_otros',              'NIIF 15'),
  ('BO', '2.1.5.02',  '2.1.5',   'Ingresos Cobrados por Anticipado',                  4, 'pasivo', 'acreedor', true,  'pasivo_corriente_otros',              'NIIF 15'),
  ('BO', '2.1.5.03',  '2.1.5',   'Dividendos y Utilidades por Pagar a Socios',        4, 'pasivo', 'acreedor', true,  'pasivo_corriente_otros',              'NIC 1'),
  ('BO', '2.1.5.04',  '2.1.5',   'Cuentas por Pagar a Socios y Accionistas',          4, 'pasivo', 'acreedor', true,  'pasivo_corriente_otros',              'NIC 24'),
  ('BO', '2.1.5.05',  '2.1.5',   'Acreedores Varios',                                 4, 'pasivo', 'acreedor', true,  'pasivo_corriente_otros',              'NIC 1'),

  -- 2.2 PASIVO NO CORRIENTE
  ('BO', '2.2',       '2',       'PASIVO NO CORRIENTE',                               2, 'pasivo', 'acreedor', false, 'pasivo_no_corriente',                 'NIC 1'),

  -- 2.2.1 Obligaciones Financieras LP
  ('BO', '2.2.1',     '2.2',     'OBLIGACIONES FINANCIERAS A LARGO PLAZO',            3, 'pasivo', 'acreedor', false, 'pasivo_no_corriente_financiero',      'NIIF 9 / NIIF 16'),
  ('BO', '2.2.1.01',  '2.2.1',   'Préstamos Bancarios a Largo Plazo',                 4, 'pasivo', 'acreedor', true,  'pasivo_no_corriente_financiero',      'NIIF 9'),
  ('BO', '2.2.1.02',  '2.2.1',   'Arrendamientos Financieros por Pagar LP',           4, 'pasivo', 'acreedor', true,  'pasivo_no_corriente_financiero',      'NIIF 16'),

  -- 2.2.2 Previsiones y Beneficios a Largo Plazo
  ('BO', '2.2.2',     '2.2',     'PREVISIONES Y BENEFICIOS SOCIALES LP',              3, 'pasivo', 'acreedor', false, 'pasivo_no_corriente_previsiones',     'NIC 19 / NIC 37'),
  ('BO', '2.2.2.01',  '2.2.2',   'Previsión para Indemnizaciones (LGT)',              4, 'pasivo', 'acreedor', true,  'pasivo_no_corriente_previsiones',     'LGT / DS 24051 Art. 17'),
  ('BO', '2.2.2.02',  '2.2.2',   'Provisión para Litigios y Contingencias',           4, 'pasivo', 'acreedor', true,  'pasivo_no_corriente_previsiones',     'NIC 37'),

  -- 2.2.3 Pasivo por Impuesto Diferido
  ('BO', '2.2.3',     '2.2',     'PASIVO POR IMPUESTO DIFERIDO',                      3, 'pasivo', 'acreedor', false, 'pasivo_no_corriente_tributario',      'NIC 12'),
  ('BO', '2.2.3.01',  '2.2.3',   'Pasivo por Impuesto Diferido (IUE)',                4, 'pasivo', 'acreedor', true,  'pasivo_no_corriente_tributario',      'NIC 12'),

  -- ==========================================================================
  -- 3. PATRIMONIO
  -- ==========================================================================
  ('BO', '3',         NULL,      'PATRIMONIO',                                        1, 'patrimonio', 'acreedor', false, 'patrimonio',                      'NIC 1 / NC 11'),

  -- 3.1 Capital y Aportes
  ('BO', '3.1',       '3',       'CAPITAL Y APORTES',                                 2, 'patrimonio', 'acreedor', false, 'patrimonio_capital',              'Código de Comercio'),
  ('BO', '3.1.1',     '3.1',     'CAPITAL SOCIAL Y AJUSTES',                          3, 'patrimonio', 'acreedor', false, 'patrimonio_capital',              'Código de Comercio'),
  ('BO', '3.1.1.01',  '3.1.1',   'Capital Social Pagado',                             4, 'patrimonio', 'acreedor', true,  'patrimonio_capital',              'Código de Comercio'),
  ('BO', '3.1.1.02',  '3.1.1',   'Aportes por Capitalizar',                           4, 'patrimonio', 'acreedor', true,  'patrimonio_capital',              'Código de Comercio'),
  ('BO', '3.1.1.03',  '3.1.1',   'Ajuste de Capital (NC 3)',                          4, 'patrimonio', 'acreedor', true,  'patrimonio_ajustes',              'NC 3'),

  -- 3.2 Reservas
  ('BO', '3.2',       '3',       'RESERVAS',                                          2, 'patrimonio', 'acreedor', false, 'patrimonio_reservas',             'Código de Comercio'),
  ('BO', '3.2.1',     '3.2',     'RESERVAS LEGALES, ESTATUTARIAS Y AJUSTES',          3, 'patrimonio', 'acreedor', false, 'patrimonio_reservas',             'Código de Comercio'),
  ('BO', '3.2.1.01',  '3.2.1',   'Reserva Legal (Art. 169 Cód. Comercio)',            4, 'patrimonio', 'acreedor', true,  'patrimonio_reservas',             'Código de Comercio, Art. 169'),
  ('BO', '3.2.1.02',  '3.2.1',   'Reserva por Revalúo Técnico de Activos Fijos',      4, 'patrimonio', 'acreedor', true,  'patrimonio_reservas',             'NC 4 / NIC 16'),
  ('BO', '3.2.1.03',  '3.2.1',   'Reservas Estatutarias y Voluntarias',               4, 'patrimonio', 'acreedor', true,  'patrimonio_reservas',             'Código de Comercio'),
  ('BO', '3.2.1.04',  '3.2.1',   'Ajuste de Reservas Patrimoniales (NC 3)',           4, 'patrimonio', 'acreedor', true,  'patrimonio_ajustes',              'NC 3'),

  -- 3.3 Resultados
  ('BO', '3.3',       '3',       'RESULTADOS',                                        2, 'patrimonio', 'acreedor', false, 'patrimonio_resultados',           'NIC 1'),
  ('BO', '3.3.1',     '3.3',     'RESULTADOS ACUMULADOS Y DE LA GESTIÓN',             3, 'patrimonio', 'acreedor', false, 'patrimonio_resultados',           'NIC 1'),
  ('BO', '3.3.1.01',  '3.3.1',   'Resultados Acumulados de Gestiones Anteriores',     4, 'patrimonio', 'acreedor', true,  'patrimonio_resultados',           'NIC 1'),
  ('BO', '3.3.1.02',  '3.3.1',   'Resultado de la Gestión',                           4, 'patrimonio', 'acreedor', true,  'patrimonio_resultado_gestion',    'NIC 1'),

  -- ==========================================================================
  -- 4. INGRESOS
  -- ==========================================================================
  ('BO', '4',         NULL,      'INGRESOS',                                          1, 'ingreso', 'acreedor', false, 'ingresos',                           'NIIF 15 / NC 11'),

  -- 4.1 Ingresos Operativos
  ('BO', '4.1',       '4',       'INGRESOS OPERATIVOS',                               2, 'ingreso', 'acreedor', false, 'ingresos_operativos',                'NIIF 15'),
  ('BO', '4.1.1',     '4.1',     'VENTAS Y PRESTACIÓN DE SERVICIOS',                  3, 'ingreso', 'acreedor', false, 'ingresos_operativos',                'NIIF 15'),
  ('BO', '4.1.1.01',  '4.1.1',   'Ventas de Mercaderías (Mercado Interno)',           4, 'ingreso', 'acreedor', true,  'ingresos_operativos',                'NIIF 15'),
  ('BO', '4.1.1.02',  '4.1.1',   'Ventas de Exportación',                             4, 'ingreso', 'acreedor', true,  'ingresos_operativos',                'NIIF 15'),
  ('BO', '4.1.1.03',  '4.1.1',   'Ingresos por Prestación de Servicios',              4, 'ingreso', 'acreedor', true,  'ingresos_operativos',                'NIIF 15'),
  ('BO', '4.1.1.91',  '4.1.1',   'Devoluciones y Rebajas sobre Ventas',               4, 'ingreso', 'deudor',   true,  'ingresos_operativos_reg',            'NIIF 15'),
  ('BO', '4.1.1.92',  '4.1.1',   'Descuentos Comerciales sobre Ventas',               4, 'ingreso', 'deudor',   true,  'ingresos_operativos_reg',            'NIIF 15'),

  -- 4.2 Otros Ingresos y Resultados Financieros
  ('BO', '4.2',       '4',       'OTROS INGRESOS Y RESULTADOS FINANCIEROS',           2, 'ingreso', 'acreedor', false, 'ingresos_no_operativos',             'NIC 1'),
  ('BO', '4.2.1',     '4.2',     'INGRESOS FINANCIEROS Y POR TENENCIA',               3, 'ingreso', 'acreedor', false, 'ingresos_financieros',               'NIC 21 / NC 3'),
  ('BO', '4.2.1.01',  '4.2.1',   'Intereses Ganados',                                 4, 'ingreso', 'acreedor', true,  'ingresos_financieros',               'NIIF 9'),
  ('BO', '4.2.1.02',  '4.2.1',   'Diferencia de Cambio (Ganancia)',                   4, 'ingreso', 'acreedor', true,  'ingresos_financieros',               'NIC 21 / NC 6'),
  ('BO', '4.2.1.03',  '4.2.1',   'Mantenimiento de Valor (Ganancia)',                 4, 'ingreso', 'acreedor', true,  'ingresos_financieros',               'NC 6'),
  ('BO', '4.2.1.04',  '4.2.1',   'AITB — Saldo Acreedor (NC 3)',                      4, 'ingreso', 'acreedor', true,  'ingresos_financieros',               'NC 3'),
  ('BO', '4.2.2',     '4.2',     'OTROS INGRESOS NO OPERATIVOS',                      3, 'ingreso', 'acreedor', false, 'ingresos_no_operativos',             'NIC 1'),
  ('BO', '4.2.2.01',  '4.2.2',   'Ingresos por Alquileres y Comisiones',              4, 'ingreso', 'acreedor', true,  'ingresos_no_operativos',             'NIC 1'),
  ('BO', '4.2.2.02',  '4.2.2',   'Utilidad en Venta de Activos Fijos',                4, 'ingreso', 'acreedor', true,  'ingresos_no_operativos',             'NIC 16'),
  ('BO', '4.2.2.03',  '4.2.2',   'Recuperación de Cuentas Incobrables y Otros',       4, 'ingreso', 'acreedor', true,  'ingresos_no_operativos',             'NIC 1'),

  -- ==========================================================================
  -- 5. COSTOS Y GASTOS
  -- ==========================================================================
  ('BO', '5',         NULL,      'COSTOS Y GASTOS',                                   1, 'gasto', 'deudor',     false, 'egresos',                            'NIC 1 / NC 11'),

  -- 5.1 Costo de Ventas y Servicios
  ('BO', '5.1',       '5',       'COSTO DE VENTAS Y SERVICIOS',                       2, 'costo', 'deudor',     false, 'costo_ventas',                       'NIC 2'),
  ('BO', '5.1.1',     '5.1',     'COSTO DE MERCADERÍAS Y SERVICIOS',                  3, 'costo', 'deudor',     false, 'costo_ventas',                       'NIC 2'),
  ('BO', '5.1.1.01',  '5.1.1',   'Costo de Mercadería Vendida (CMV)',                 4, 'costo', 'deudor',     true,  'costo_ventas',                       'NIC 2'),
  ('BO', '5.1.1.02',  '5.1.1',   'Costo de Prestación de Servicios',                  4, 'costo', 'deudor',     true,  'costo_ventas',                       'NIC 2'),
  ('BO', '5.1.1.03',  '5.1.1',   'Compras de Mercaderías (Inventario Periódico)',     4, 'costo', 'deudor',     true,  'costo_ventas',                       'NIC 2'),
  ('BO', '5.1.1.04',  '5.1.1',   'Fletes, Seguros y Acarreos sobre Compras',          4, 'costo', 'deudor',     true,  'costo_ventas',                       'NIC 2'),
  ('BO', '5.1.1.05',  '5.1.1',   'Mermas y Desvalorización de Inventarios',           4, 'costo', 'deudor',     true,  'costo_ventas',                       'NIC 2'),
  ('BO', '5.1.1.91',  '5.1.1',   'Descuentos y Devoluciones sobre Compras',           4, 'costo', 'acreedor',   true,  'costo_ventas_reg',                   'NIC 2'),

  -- 5.2 Gastos de Administración
  ('BO', '5.2',       '5',       'GASTOS DE ADMINISTRACIÓN',                          2, 'gasto', 'deudor',     false, 'gastos_administracion',              'NIC 1'),
  ('BO', '5.2.1',     '5.2',     'GASTOS DE PERSONAL (ADMINISTRACIÓN)',               3, 'gasto', 'deudor',     false, 'gastos_administracion_personal',     'NIC 19 / LGT'),
  ('BO', '5.2.1.01',  '5.2.1',   'Sueldos y Salarios',                                4, 'gasto', 'deudor',     true,  'gastos_administracion_personal',     'NIC 19 / LGT'),
  ('BO', '5.2.1.02',  '5.2.1',   'Aportes Patronales (CNS, Gestora, Provivienda)',    4, 'gasto', 'deudor',     true,  'gastos_administracion_personal',     'Ley 065 / CSS'),
  ('BO', '5.2.1.03',  '5.2.1',   'Aguinaldos',                                        4, 'gasto', 'deudor',     true,  'gastos_administracion_personal',     'LGT'),
  ('BO', '5.2.1.04',  '5.2.1',   'Indemnizaciones y Beneficios Sociales',             4, 'gasto', 'deudor',     true,  'gastos_administracion_personal',     'LGT / DS 24051'),
  ('BO', '5.2.1.05',  '5.2.1',   'Bonos, Subsidios y Refrigerios del Personal',       4, 'gasto', 'deudor',     true,  'gastos_administracion_personal',     'NIC 19'),

  ('BO', '5.2.2',     '5.2',     'SERVICIOS Y GASTOS GENERALES',                      3, 'gasto', 'deudor',     false, 'gastos_administracion_generales',    'NIC 1'),
  ('BO', '5.2.2.01',  '5.2.2',   'Alquileres de Oficinas y Locales',                  4, 'gasto', 'deudor',     true,  'gastos_administracion_generales',    'NIIF 16 / NIC 1'),
  ('BO', '5.2.2.02',  '5.2.2',   'Servicios Básicos (Energía, Agua, Gas)',            4, 'gasto', 'deudor',     true,  'gastos_administracion_generales',    'NIC 1'),
  ('BO', '5.2.2.03',  '5.2.2',   'Telecomunicaciones e Internet',                     4, 'gasto', 'deudor',     true,  'gastos_administracion_generales',    'NIC 1'),
  ('BO', '5.2.2.04',  '5.2.2',   'Honorarios Profesionales (Auditoría, Legal, Contable)', 4, 'gasto', 'deudor', true,  'gastos_administracion_generales',    'NIC 1'),
  ('BO', '5.2.2.05',  '5.2.2',   'Seguros Generales',                                 4, 'gasto', 'deudor',     true,  'gastos_administracion_generales',    'NIC 1'),
  ('BO', '5.2.2.06',  '5.2.2',   'Mantenimiento y Reparaciones',                      4, 'gasto', 'deudor',     true,  'gastos_administracion_generales',    'NIC 1'),
  ('BO', '5.2.2.07',  '5.2.2',   'Material de Escritorio y Papelería',                4, 'gasto', 'deudor',     true,  'gastos_administracion_generales',    'NIC 1'),
  ('BO', '5.2.2.08',  '5.2.2',   'Suscripciones, Software y Servicios en la Nube',    4, 'gasto', 'deudor',     true,  'gastos_administracion_generales',    'NIC 1'),
  ('BO', '5.2.2.09',  '5.2.2',   'Servicios de Limpieza, Seguridad y Mensajería',     4, 'gasto', 'deudor',     true,  'gastos_administracion_generales',    'NIC 1'),
  ('BO', '5.2.2.10',  '5.2.2',   'Gastos de Viaje, Pasajes y Viáticos',               4, 'gasto', 'deudor',     true,  'gastos_administracion_generales',    'DS 24051'),
  ('BO', '5.2.2.11',  '5.2.2',   'Gastos Notariales, Legales y Trámites (SEPREC)',    4, 'gasto', 'deudor',     true,  'gastos_administracion_generales',    'NIC 1'),

  ('BO', '5.2.3',     '5.2',     'DEPRECIACIONES, AMORTIZACIONES Y PROVISIONES',      3, 'gasto', 'deudor',     false, 'gastos_administracion_depreciacion', 'NIC 16 / DS 24051'),
  ('BO', '5.2.3.01',  '5.2.3',   'Depreciación de Edificaciones',                     4, 'gasto', 'deudor',     true,  'gastos_administracion_depreciacion', 'NIC 16 / DS 24051'),
  ('BO', '5.2.3.02',  '5.2.3',   'Depreciación de Muebles y Enseres',                 4, 'gasto', 'deudor',     true,  'gastos_administracion_depreciacion', 'NIC 16 / DS 24051'),
  ('BO', '5.2.3.03',  '5.2.3',   'Depreciación de Maquinaria y Equipos',              4, 'gasto', 'deudor',     true,  'gastos_administracion_depreciacion', 'NIC 16 / DS 24051'),
  ('BO', '5.2.3.04',  '5.2.3',   'Depreciación de Vehículos Automotores',             4, 'gasto', 'deudor',     true,  'gastos_administracion_depreciacion', 'NIC 16 / DS 24051'),
  ('BO', '5.2.3.05',  '5.2.3',   'Depreciación de Equipos de Computación',            4, 'gasto', 'deudor',     true,  'gastos_administracion_depreciacion', 'NIC 16 / DS 24051'),
  ('BO', '5.2.3.06',  '5.2.3',   'Depreciación de Herramientas en General',           4, 'gasto', 'deudor',     true,  'gastos_administracion_depreciacion', 'NIC 16 / DS 24051'),
  ('BO', '5.2.3.07',  '5.2.3',   'Amortización de Intangibles y Gastos de Org.',      4, 'gasto', 'deudor',     true,  'gastos_administracion_depreciacion', 'NIC 38 / DS 24051'),
  ('BO', '5.2.3.08',  '5.2.3',   'Castigo y Previsión para Cuentas Incobrables',      4, 'gasto', 'deudor',     true,  'gastos_administracion_depreciacion', 'NIIF 9 / DS 24051'),

  -- 5.3 Gastos de Comercialización y Ventas
  ('BO', '5.3',       '5',       'GASTOS DE COMERCIALIZACIÓN Y VENTAS',               2, 'gasto', 'deudor',     false, 'gastos_comercializacion',            'NIC 1'),
  ('BO', '5.3.1',     '5.3',     'GASTOS COMERCIALES Y TRIBUTARIOS DE VENTA',         3, 'gasto', 'deudor',     false, 'gastos_comercializacion',            'NIC 1'),
  ('BO', '5.3.1.01',  '5.3.1',   'Sueldos y Comisiones de Ventas',                    4, 'gasto', 'deudor',     true,  'gastos_comercializacion',            'NIC 19'),
  ('BO', '5.3.1.02',  '5.3.1',   'Publicidad, Marketing y Promoción',                 4, 'gasto', 'deudor',     true,  'gastos_comercializacion',            'NIC 1'),
  ('BO', '5.3.1.03',  '5.3.1',   'Fletes, Transporte y Distribución sobre Ventas',    4, 'gasto', 'deudor',     true,  'gastos_comercializacion',            'NIC 1'),
  ('BO', '5.3.1.04',  '5.3.1',   'Comisiones de Pasarelas de Pago, POS y QR',         4, 'gasto', 'deudor',     true,  'gastos_comercializacion',            'NIC 1'),
  ('BO', '5.3.1.05',  '5.3.1',   'Empaques, Embalajes y Material de Entrega',         4, 'gasto', 'deudor',     true,  'gastos_comercializacion',            'NIC 1'),
  ('BO', '5.3.1.06',  '5.3.1',   'Impuesto a las Transacciones (IT 3% — Gasto)',      4, 'gasto', 'deudor',     true,  'gastos_comercializacion_tributario', 'Ley 843'),

  -- 5.4 Gastos Financieros y Ajustes
  ('BO', '5.4',       '5',       'GASTOS FINANCIEROS Y AJUSTES',                      2, 'gasto', 'deudor',     false, 'gastos_financieros',                 'NIC 21 / NC 3'),
  ('BO', '5.4.1',     '5.4',     'INTERESES, COMISIONES Y DIFERENCIAS DE CAMBIO',     3, 'gasto', 'deudor',     false, 'gastos_financieros',                 'NIC 21 / NC 3'),
  ('BO', '5.4.1.01',  '5.4.1',   'Intereses Bancarios y Financieros',                 4, 'gasto', 'deudor',     true,  'gastos_financieros',                 'NIIF 9'),
  ('BO', '5.4.1.02',  '5.4.1',   'Comisiones y Gastos Bancarios',                     4, 'gasto', 'deudor',     true,  'gastos_financieros',                 'NIC 1'),
  ('BO', '5.4.1.03',  '5.4.1',   'Diferencia de Cambio (Pérdida)',                    4, 'gasto', 'deudor',     true,  'gastos_financieros',                 'NIC 21 / NC 6'),
  ('BO', '5.4.1.04',  '5.4.1',   'Mantenimiento de Valor (Pérdida)',                  4, 'gasto', 'deudor',     true,  'gastos_financieros',                 'NC 6'),
  ('BO', '5.4.1.05',  '5.4.1',   'AITB — Saldo Deudor (NC 3)',                        4, 'gasto', 'deudor',     true,  'gastos_financieros',                 'NC 3'),

  -- 5.5 Impuestos y Gastos No Deducibles (Control IUE)
  ('BO', '5.5',       '5',       'IMPUESTOS Y PARTIDAS NO DEDUCIBLES (CONTROL IUE)',  2, 'gasto', 'deudor',     false, 'gastos_tributarios_iue',             'DS 24051'),
  ('BO', '5.5.1',     '5.5',     'TRIBUTOS Y PARTIDAS NO DEDUCIBLES',                 3, 'gasto', 'deudor',     false, 'gastos_tributarios_iue',             'DS 24051'),
  ('BO', '5.5.1.01',  '5.5.1',   'Patentes, Tasas e Impuestos Municipales',           4, 'gasto', 'deudor',     true,  'gastos_tributarios_deducibles',      'DS 24051, Art. 14'),
  ('BO', '5.5.1.02',  '5.5.1',   'Multas, Intereses y Accesorios Tributarios (No Deducible)', 4, 'gasto', 'deudor', true, 'gastos_no_deducibles_iue',        'DS 24051, Art. 18'),
  ('BO', '5.5.1.03',  '5.5.1',   'Gastos sin Respaldo / Factura No Válida (No Deducible)', 4, 'gasto', 'deudor', true, 'gastos_no_deducibles_iue',           'DS 24051, Art. 18'),
  ('BO', '5.5.1.04',  '5.5.1',   'Otros Gastos No Deducibles (Control IUE)',          4, 'gasto', 'deudor',     true,  'gastos_no_deducibles_iue',           'DS 24051, Art. 18'),
  ('BO', '5.5.1.05',  '5.5.1',   'Impuesto sobre las Utilidades de las Empresas (IUE)', 4, 'gasto', 'deudor',   true,  'gasto_iue_ejercicio',                'Ley 843 / NIC 12'),

  -- ==========================================================================
  -- 6. CUENTAS DE ORDEN (NC 11)
  -- ==========================================================================
  ('BO', '6',         NULL,      'CUENTAS DE ORDEN',                                  1, 'orden_deudora',   'deudor',   false, 'cuentas_orden',                'NC 11'),
  ('BO', '6.1',       '6',       'CUENTAS DE ORDEN DEUDORAS',                         2, 'orden_deudora',   'deudor',   false, 'cuentas_orden_deudoras',       'NC 11'),
  ('BO', '6.1.1',     '6.1',     'GARANTÍAS Y BIENES DE TERCEROS (DEUDORAS)',         3, 'orden_deudora',   'deudor',   false, 'cuentas_orden_deudoras',       'NC 11'),
  ('BO', '6.1.1.01',  '6.1.1',   'Boletas de Garantía Recibidas',                     4, 'orden_deudora',   'deudor',   true,  'cuentas_orden_deudoras',       'NC 11'),
  ('BO', '6.1.1.02',  '6.1.1',   'Mercaderías Recibidas en Consignación',             4, 'orden_deudora',   'deudor',   true,  'cuentas_orden_deudoras',       'NC 11'),
  ('BO', '6.2',       '6',       'CUENTAS DE ORDEN ACREEDORAS',                       2, 'orden_acreedora', 'acreedor', false, 'cuentas_orden_acreedoras',     'NC 11'),
  ('BO', '6.2.1',     '6.2',     'GARANTÍAS Y BIENES DE TERCEROS (ACREEDORAS)',       3, 'orden_acreedora', 'acreedor', false, 'cuentas_orden_acreedoras',     'NC 11'),
  ('BO', '6.2.1.01',  '6.2.1',   'Responsabilidad por Boletas de Garantía Recibidas', 4, 'orden_acreedora', 'acreedor', true,  'cuentas_orden_acreedoras',     'NC 11'),
  ('BO', '6.2.1.02',  '6.2.1',   'Consignantes de Mercaderías',                       4, 'orden_acreedora', 'acreedor', true,  'cuentas_orden_acreedoras',     'NC 11')
ON CONFLICT (pais, codigo) DO NOTHING;

COMMIT;
