# 03 — Marco Normativo: Estándares Internacionales y Bolivia

Este documento delimita el alcance normativo de **Contabilidad Abierta** para garantizar un manejo contable profesional desde PyME hasta empresa grande.

> [!IMPORTANT]
> Siguiendo la regla de `Gobernanza_Contable`, todo parámetro tributario o contable pendiente de confirmación formal por un Contador Público Autorizado (CPA) en Bolivia se marca como `verificado = false` y no debe promoverse a producción sin validación profesional.

## 1. Estándares internacionales

| Estándar                                                       | Aplicación en Contabilidad Abierta                                                                                                                                                                                                |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **NIIF para PYMES** (y compatibilidad con **NIIF Plenas**)     | Estructura del plan de cuentas, clasificación corriente/no corriente (NIC 1), reconocimiento de ingresos (NIIF 15), inventarios (NIC 2), propiedad planta y equipo (NIC 16), corrección de errores por reversión y notas (NIC 8). |
| **NIC 21 — Efectos de las variaciones en las tasas de cambio** | Moneda funcional por empresa (`BOB` por defecto), moneda de transacción (`USD` u otras), tipo de cambio a la fecha de operación y cálculo de diferencias de cambio al cierre.                                                     |
| **NIC 7 — Estado de Flujos de Efectivo**                       | Clasificación de movimientos de efectivo en actividades de operación, inversión y financiamiento (Fase 3).                                                                                                                        |
| **ISO 21378:2019 — Audit Data Collection**                     | Formato estándar de intercambio del Libro Diario, Libro Mayor y catálogo de cuentas entre `Gobernanza_Contable`, `Contabilidad_Abierta` y auditores externos.                                                                     |

## 2. Normativa contable boliviana (CTNAC / Código de Comercio)

- **Código de Comercio (Arts. 36–65):** libros obligatorios (Diario, Mayor, Inventarios y Balances), idioma español, moneda nacional (`BOB`), prohibición de alterar asientos o dejar espacios en blanco (cumplida por inmutabilidad en PostgreSQL y correlativo sin huecos por gestión).
- **NC 1 (Principios de Contabilidad Generalmente Aceptados):** base de devengado, partida doble, moneda de cuenta, valuación al costo, exposición.
- **NC 3 (Estados Financieros a Moneda Constante — UFV / AITB):**
  - El esquema incluye la tabla global `ufv_indice` y el parámetro por gestión `aplicar_nc3_ufv` (booleano con fecha de vigencia), porque el CTNAC ha emitido resoluciones de suspensión y reactivación según el nivel de inflación acumulada.
  - Cuando está activo, permite calcular el ajuste de rubros no monetarios contra la cuenta **Ajuste por Inflación y Tenencia de Bienes (AITB)**.
- **NC 6 (Tratamiento contable de diferencias de cambio y mantenimiento de valor):** diferencias de cambio de partidas monetarias en moneda extranjera y mantenimiento de valor de saldos indexados a UFV.
- **NC 11 (Información esencial requerida para una adecuada exposición):** soporte a los 5 Estados Financieros básicos exigidos ante SIN y SEPREC.

## 3. Normativa tributaria boliviana (SIN / SIAT)

| Obligación                                    | Implementación prevista                                                                                                                                       | Estado de validación                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **IVA (13%, Ley 843)**                        | Cuentas de Crédito Fiscal (13%) y Débito Fiscal (13%), liquidación mensual y mantenimiento de valor por UFV del saldo a favor.                                | Parámetro base vigente; confirmar tratamiento de mantenimiento de valor con CPA. |
| **Ley 1733 (IVA separado)**                   | Parametrización por `fecha_vigencia` en `parametro_pais` (mismo criterio que `Gobernanza_Contable`) para activar sin cambios de código cuando entre en vigor. | `verificado = false` (fecha aún no fijada).                                      |
| **IT (3%)**                                   | Provisión y devengamiento mensual del Impuesto a las Transacciones y compensación con IUE efectivamente pagado.                                               | Confirmar reglas de compensación con CPA.                                        |
| **IUE (25%, DS 24051)**                       | Determinación anual sobre utilidad neta imponible, marcación de gastos no deducibles y tablas de vida útil/depreciación de activos fijos (Anexo DS 24051).    | Tablas DS 24051 a cargar con `verificado = false` hasta revisión CPA.            |
| **Retenciones (compras sin factura)**         | IUE bienes (5%), IUE servicios (12,5%), IT (3%), RC-IVA (13%), con opción de _gross-up_ si la empresa asume la retención.                                     | `verificado = false` (validar tasas y vigencia con CPA).                         |
| **RCV (Registro de Compras y Ventas — SIAT)** | Generación de libros auxiliares y exportación en formato tabular compatible con SIAT (Fase 2).                                                                | Especificación técnica SIAT vigente al momento de Fase 2.                        |
| **Bancarización (DS 27874 / RND SIN)**        | Validación en `Gobernanza_Contable` (umbral Bs 50.000) y trazabilidad en `asiento` del documento y medio de pago bancario.                                    | Integrado por contrato con `Gobernanza_Contable`.                                |

## 4. Estados Financieros obligatorios (RND SIN / SEPREC)

1. Balance General (Fase 1)
2. Estado de Resultados (Fase 1)
3. Balance de Comprobación de Sumas y Saldos, Libro Diario y Libro Mayor (Fase 1)
4. Estado de Evolución del Patrimonio (Fase 3)
5. Estado de Flujos de Efectivo (Fase 3)
6. Notas a los Estados Financieros — plantillas estructuradas (Fase 3)
