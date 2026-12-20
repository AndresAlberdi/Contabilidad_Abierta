# 05 — Plan de Cuentas Profesional (Bolivia + NIIF)

El Plan de Cuentas es la columna vertebral de **Contabilidad Abierta**: organiza todos los registros del Libro Diario, vincula los asientos propuestos por `Gobernanza_Contable` y alimenta automáticamente los Estados Financieros y los reportes tributarios del SIN/SIAT.

La plantilla oficial de arranque vive en [`db/semillas/0001_plan_cuentas_bolivia.sql`](../db/semillas/0001_plan_cuentas_bolivia.sql) y se clona automáticamente para cada nueva empresa mediante la función PostgreSQL `clonar_plan_cuentas_empresa(empresa_id, 'BO')`.

---

## 1. Estructura jerárquica (4 niveles base, extensible a 6)

| Nivel | Ejemplo | Función | ¿Imputable? |
| --- | --- | --- | --- |
| **1 — Capítulo** | `1` ACTIVO | Gran masa patrimonial o de resultados | No |
| **2 — Rubro** | `1.1` ACTIVO CORRIENTE | Clasificación corriente / no corriente (NIC 1) | No |
| **3 — Subrubro** | `1.1.1` DISPONIBILIDADES | Agrupación para presentación en EEFF | No |
| **4 — Cuenta base** | `1.1.1.04` Bancos Moneda Nacional (BOB) | Cuenta imputable estándar para PyME | Sí |
| **5–6 — Subcuentas de empresa** | `1.1.1.04.01` Banco Nacional de Bolivia Cta. Cte. | Personalización por empresa (bancos, sucursales, líneas de producto) | Sí (al crear hijas, la padre puede pasar a no imputable si no tiene movimientos) |

---

## 2. Capítulos y cobertura contable

| Capítulo | Cobertura principal | Normativa de referencia |
| --- | --- | --- |
| **1. ACTIVO** | Disponibilidades (BOB/USD/Caja Chica/DPF), Inversiones, Cuentas por Cobrar + Previsión Incobrables, Créditos Fiscales (IVA, IUE por compensar con IT, CEDEIM), Anticipos, Inventarios (Mercaderías, MP, PP, PT, Importaciones), Diferidos, PPE desglosado según vida útil del Anexo DS 24051 + Depreciaciones Acumuladas por clase, Intangibles y Activo por Impuesto Diferido. | NIC 1, NIC 2, NIC 7, NIC 12, NIC 16, NIC 21, NIC 38, NIIF 9, DS 24051 |
| **2. PASIVO** | Proveedores (BOB/USD/Exterior), Obligaciones Tributarias completas (Débito IVA, IVA por Pagar, IT, IUE, Retenciones IUE/IT/RC-IVA, Municipales), Obligaciones Laborales y Sociales (Sueldos, Gestora Pública SIP, CNS, Aguinaldo, Prima, Finiquitos), Deuda Financiera CP/LP, Anticipos de Clientes, Previsión para Indemnizaciones (LGT) y Pasivo por Impuesto Diferido. | NIC 1, NIC 12, NIC 19, NIC 37, NIIF 9, NIIF 15, NIIF 16, Ley 843, LGT, Ley 065 |
| **3. PATRIMONIO** | Capital Social, Aportes por Capitalizar, Ajuste de Capital (NC 3), Reserva Legal (Art. 169 Cód. Comercio), Reserva por Revalúo Técnico, Ajuste de Reservas Patrimoniales (NC 3), Resultados Acumulados y Resultado de la Gestión. | NIC 1, NC 3, NC 4, Código de Comercio |
| **4. INGRESOS** | Ventas Mercado Interno, Exportaciones, Servicios, cuentas reguladoras de Devoluciones y Descuentos sobre Ventas, Ingresos Financieros (Intereses, Diferencia de Cambio, Mantenimiento de Valor, AITB Acreedor) y Otros Ingresos No Operativos. | NIIF 15, NIC 21, NC 3, NC 6 |
| **5. COSTOS Y GASTOS** | Costo de Ventas/Servicios (inventario perpetuo y periódico), Gastos de Administración (Personal, Servicios Generales, Depreciaciones por clase), Gastos de Comercialización (incl. IT 3% Gasto y comisiones POS/QR), Gastos Financieros (Intereses, Diferencia de Cambio, AITB Deudor) y **subrubro 5.5 de Tributos y Partidas No Deducibles** para conciliación automática del IUE (DS 24051 Art. 18). | NIC 1, NIC 2, NIC 16, NIC 19, NIC 21, DS 24051 |
| **6. CUENTAS DE ORDEN** | Garantías recibidas y mercaderías en consignación (deudoras y acreedoras) para revelación fuera de balance. | NC 11 |

---

## 3. Reglas clave de diseño

1. **Cuentas reguladoras explícitas:** las cuentas que restan a su rubro (ej. `1.1.3.99` Previsión para Cuentas Incobrables, `1.2.3.92–98` Depreciaciones Acumuladas, `4.1.1.91–92` Devoluciones/Descuentos sobre Ventas, `5.1.1.91` Descuentos sobre Compras) usan códigos terminados en `.9x` y `saldo_normal` inverso al de su naturaleza, permitiendo exponer valores netos en los EEFF sin fórmulas frágiles.
2. **Desacoplamiento de reportes mediante `clasificacion_eeff`:** cada cuenta lleva una etiqueta estructural estable (`activo_corriente_disponibilidades`, `pasivo_corriente_tributario`, `gastos_no_deducibles_iue`, etc.). Así, una empresa puede renombrar cuentas o añadir subcuentas sin romper el Balance General, el Estado de Resultados ni el cálculo de la base imponible del IUE.
3. **Personalización segura por empresa:** cada tenant recibe su propia copia aislada por RLS en `plan_cuentas`. Puede desactivar cuentas que no utilice (por ejemplo, cuentas de manufactura en un comercio minorista) o crear subcuentas de nivel 5 y 6 por sucursal, banco o línea de negocio.
4. **Mapeo con `Gobernanza_Contable`:** las cuentas sugeridas en `registro_linea` se vinculan por código contra `plan_cuentas` de la empresa activa; el contador puede mantener el mapeo por defecto o ajustarlo por empresa sin alterar la trazabilidad (`origen_huella_cierre`).
