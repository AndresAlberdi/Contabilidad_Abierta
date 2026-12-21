import { describe, expect, it } from 'vitest';
import {
  calcularAjusteDiferenciaCambio,
  calcularConciliacionIue,
  calcularIvaCompraVenta,
  calcularRetencionCompraSinFactura,
  generarRegistroComprasCsv,
  generarRegistroVentasCsv,
  liquidarMesIvaIt,
  PARAMETROS_BOLIVIA_DEFECTO,
  resolverParametroVigente,
} from './index.js';

describe('paquete-bo: impuestos y parámetros con fecha de vigencia', () => {
  it('calcula IVA incluido (Ley 843) y separado (Ley 1733)', () => {
    const vigente = calcularIvaCompraVenta('1000.00', '2026-01-15');
    expect(vigente.regimen).toBe('incluido');
    expect(vigente.iva).toBe('130.00');
    expect(vigente.importe_neto).toBe('870.00');
    expect(vigente.verificado).toBe(false);

    const ley1733 = calcularIvaCompraVenta('1130.00', '2027-01-01', 'separado');
    expect(ley1733.regimen).toBe('separado');
    expect(ley1733.importe_neto).toBe('1000.00');
    expect(ley1733.iva).toBe('130.00');
  });

  it('resuelve parámetro por fecha de vigencia cuando entra en vigor un nuevo régimen', () => {
    const catalogoExtendido = [
      ...PARAMETROS_BOLIVIA_DEFECTO,
      {
        clave: 'iva_regimen' as const,
        valor: 'separado',
        vigente_desde: '2027-01-01',
        base_normativa: 'Ley 1733 (fecha hipotética de entrada en vigor)',
        verificado: true,
      },
    ];
    expect(resolverParametroVigente('iva_regimen', '2026-06-01', catalogoExtendido).valor).toBe(
      'incluido',
    );
    expect(resolverParametroVigente('iva_regimen', '2027-02-01', catalogoExtendido).valor).toBe(
      'separado',
    );
  });

  it('calcula retenciones de bienes (8%) y servicios (15.5%) con y sin gross-up', () => {
    const bienes = calcularRetencionCompraSinFactura('1000.00', 'bienes', false, '2026-01-15');
    expect(bienes.retencion_iue).toBe('50.00');
    expect(bienes.retencion_it).toBe('30.00');
    expect(bienes.liquido_pagable).toBe('920.00');

    const serviciosGrossUp = calcularRetencionCompraSinFactura(
      '845.00',
      'servicios',
      true,
      '2026-01-15',
    );
    expect(serviciosGrossUp.monto_bruto).toBe('1000.00');
    expect(serviciosGrossUp.retencion_iue).toBe('125.00');
    expect(serviciosGrossUp.retencion_it).toBe('30.00');
    expect(serviciosGrossUp.liquido_pagable).toBe('845.00');
  });

  it('liquida IVA mensual (con mantenimiento de valor UFV) e IT compensado con IUE', () => {
    const liq = liquidarMesIvaIt({
      fecha_cierre: '2026-01-31',
      debito_fiscal_iva: '2600.00',
      credito_fiscal_iva: '1000.00',
      saldo_credito_anterior: '500.00',
      ufv_anterior: '2.50000',
      ufv_actual: '2.55000',
      ingresos_gravados_it: '20000.00',
      saldo_iue_por_compensar: '400.00',
    });

    // Mantenimiento de valor: 500 * (2.55/2.50 - 1) = 10.00 -> CF total = 1510.00 -> IVA pagar = 1090.00
    expect(liq.mantenimiento_valor_credito).toBe('10.00');
    expect(liq.credito_fiscal_total).toBe('1510.00');
    expect(liq.iva_por_pagar).toBe('1090.00');
    expect(liq.saldo_credito_siguiente).toBe('0.00');
    // IT 3% de 20000 = 600; compensa 400 de IUE -> IT por pagar = 200
    expect(liq.it_determinado).toBe('600.00');
    expect(liq.iue_compensado).toBe('400.00');
    expect(liq.it_por_pagar).toBe('200.00');
    expect(liq.saldo_iue_restante).toBe('0.00');
  });

  it('determina IUE (25%) sumando gastos no deducibles (DS 24051)', () => {
    const iue = calcularConciliacionIue('10000.00', '2000.00', '0.00', '2026-12-31');
    expect(iue.utilidad_neta_imponible).toBe('12000.00');
    expect(iue.iue_determinado).toBe('3000.00');

    const perdida = calcularConciliacionIue('-5000.00', '500.00', '0.00', '2026-12-31');
    expect(perdida.iue_determinado).toBe('0.00');
  });
});

describe('paquete-bo: RCV SIAT y diferencias de cambio (NIC 21 / NC 6)', () => {
  it('genera CSV RCV de compras y ventas neutralizando inyección de fórmulas', () => {
    const csvCompras = generarRegistroComprasCsv([
      {
        nit_proveedor: '1020304050',
        razon_social_proveedor: '=CMD|Proveedor Malicioso',
        codigo_autorizacion: 'AUT-123',
        numero_factura: '45',
        fecha_factura: '2026-01-12',
        importe_total: '1000.00',
        importe_base_cf: '1000.00',
        credito_fiscal: '130.00',
        tipo_compra: '1',
      },
    ]);
    expect(csvCompras).toContain("'=CMD|Proveedor Malicioso");
    expect(csvCompras.split('\n')).toHaveLength(2);

    const csvVentas = generarRegistroVentasCsv([
      {
        fecha_factura: '2026-01-15',
        numero_factura: '101',
        codigo_autorizacion: 'CUF-999',
        nit_ci_cliente: '9876543',
        nombre_razon_social: 'Cliente; Especial',
        importe_total: '500.00',
        importe_base_df: '500.00',
        debito_fiscal: '65.00',
        estado: 'V',
      },
    ]);
    expect(csvVentas).toContain('"Cliente; Especial"');
  });

  it('calcula ajuste por diferencia de cambio (ganancia en activo USD y pérdida en pasivo USD)', () => {
    const ajuste = calcularAjusteDiferenciaCambio(
      [
        {
          cuenta_codigo: '1.1.1.05',
          cuenta_nombre: 'Bancos USD',
          saldo_normal: 'deudor',
          moneda_original: 'USD',
          saldo_original: '1000.00',
          saldo_funcional_libros: '6960.00',
        },
        {
          cuenta_codigo: '2.1.1.02',
          cuenta_nombre: 'Proveedores USD',
          saldo_normal: 'acreedor',
          moneda_original: 'USD',
          saldo_original: '500.00',
          saldo_funcional_libros: '3480.00',
        },
      ],
      '7.00',
    );

    // Activo sube de 6960 a 7000 (+40 ganancia); Pasivo sube de 3480 a 3500 (+20 pérdida) -> neto +20
    expect(ajuste.ganancia_total).toBe('40.00');
    expect(ajuste.perdida_total).toBe('20.00');
    expect(ajuste.efecto_neto).toBe('20.00');
    expect(ajuste.lineas_propuestas).toHaveLength(4);
  });
});
