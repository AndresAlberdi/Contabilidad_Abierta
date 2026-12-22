import { useMemo, useState } from 'react';
import {
  calcularBalanceGeneral,
  calcularEstadoResultados,
  calcularSumasYSaldos,
  construirContraasiento,
  validarAsiento,
  type MovimientoMayor,
} from '@ca/nucleo-contable';
import { traducirLoteGobernanza } from '@ca/conector-gobernanza';
import {
  calcularAjusteInflacionNc3,
  calcularConciliacionIue,
  calcularDepreciacionPeriodo,
  calcularRetencionCompraSinFactura,
  liquidarMesIvaIt,
} from '@ca/paquete-bo';
import {
  ASIENTOS_INICIALES_DEMO,
  EMPRESAS_DEMO,
  LOTE_GOBERNANZA_EJEMPLO,
  PERIODO_DEMO,
  PLAN_CUENTAS_DEMO,
  type AsientoUi,
} from './datos-demo.js';

type Pestana = 'plan' | 'diario' | 'gobernanza' | 'sumas' | 'eeff' | 'fiscal' | 'avanzado';

export function App() {
  const [empresaId, setEmpresaId] = useState(EMPRESAS_DEMO[0]!.id);
  const [pestana, setPestana] = useState<Pestana>('diario');
  const [busquedaPlan, setBusquedaPlan] = useState('');
  const [asientos, setAsientos] = useState<AsientoUi[]>(ASIENTOS_INICIALES_DEMO);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  // Formulario rápido de asiento de 2 líneas
  const [fecha, setFecha] = useState('2026-01-18');
  const [glosa, setGlosa] = useState('');
  const [cuentaDebe, setCuentaDebe] = useState(PLAN_CUENTAS_DEMO[0]!.id);
  const [cuentaHaber, setCuentaHaber] = useState(PLAN_CUENTAS_DEMO[7]!.id);
  const [monto, setMonto] = useState('1000.00');

  // Lote JSON editable de Gobernanza_Contable
  const [loteJson, setLoteJson] = useState(() => JSON.stringify(LOTE_GOBERNANZA_EJEMPLO, null, 2));

  // Calculadora fiscal Bolivia (retenciones)
  const [retImporte, setRetImporte] = useState('1000.00');
  const [retTipo, setRetTipo] = useState<'bienes' | 'servicios'>('servicios');
  const [retAsume, setRetAsume] = useState(false);

  const cuentasPorId = useMemo(() => new Map(PLAN_CUENTAS_DEMO.map((c) => [c.id, c])), []);

  const movimientosConfirmados = useMemo<MovimientoMayor[]>(() => {
    const lista: MovimientoMayor[] = [];
    for (const a of asientos) {
      if (a.estado !== 'confirmado') continue;
      for (const l of a.lineas) {
        lista.push({
          cuenta_id: l.cuenta_id,
          debe_funcional: l.debe_funcional,
          haber_funcional: l.haber_funcional,
        });
      }
    }
    return lista;
  }, [asientos]);

  const sumasYSaldos = useMemo(
    () => calcularSumasYSaldos(PLAN_CUENTAS_DEMO, movimientosConfirmados, 'BOB'),
    [movimientosConfirmados],
  );

  const estadoResultados = useMemo(
    () => calcularEstadoResultados(PLAN_CUENTAS_DEMO, movimientosConfirmados, 'BOB'),
    [movimientosConfirmados],
  );

  const balanceGeneral = useMemo(
    () => calcularBalanceGeneral(PLAN_CUENTAS_DEMO, movimientosConfirmados, 'BOB'),
    [movimientosConfirmados],
  );

  const cuentasFiltradas = useMemo(() => {
    const q = busquedaPlan.trim().toLowerCase();
    if (!q) return PLAN_CUENTAS_DEMO;
    return PLAN_CUENTAS_DEMO.filter(
      (c) => c.codigo.toLowerCase().includes(q) || c.nombre.toLowerCase().includes(q),
    );
  }, [busquedaPlan]);

  function registrarAsientoManual(ev: React.FormEvent) {
    ev.preventDefault();
    const candidato = {
      periodo_id: PERIODO_DEMO.id,
      tipo: 'diario' as const,
      fecha_contable: fecha,
      glosa,
      moneda_transaccion: 'BOB',
      tipo_cambio: '1',
      lineas: [
        { cuenta_id: cuentaDebe, debe_funcional: monto, haber_funcional: '0' },
        { cuenta_id: cuentaHaber, debe_funcional: '0', haber_funcional: monto },
      ],
    };

    const validacion = validarAsiento(candidato, PERIODO_DEMO, cuentasPorId);
    if (!validacion.valido) {
      setMensaje({ tipo: 'error', texto: validacion.errores.join(' · ') });
      return;
    }

    const siguienteNumero = asientos.length + 1;
    setAsientos((prev) => [
      ...prev,
      {
        ...candidato,
        id: `a-manual-${siguienteNumero}`,
        numero_correlativo: siguienteNumero,
        estado: 'confirmado',
      },
    ]);
    setGlosa('');
    setMensaje({
      tipo: 'ok',
      texto: `Asiento #${siguienteNumero} confirmado por Bs ${validacion.total_debe}.`,
    });
  }

  function revertirAsiento(original: AsientoUi) {
    const contra = construirContraasiento(
      original,
      PERIODO_DEMO.id,
      '2026-01-25',
      `Reversión de asiento #${original.numero_correlativo}: ${original.glosa}`,
    );
    const siguienteNumero = asientos.length + 1;
    setAsientos((prev) => [
      ...prev.map((a) => (a.id === original.id ? { ...a, estado: 'revertido' as const } : a)),
      {
        ...contra,
        id: `a-rev-${siguienteNumero}`,
        numero_correlativo: siguienteNumero,
        estado: 'confirmado',
      },
    ]);
    setMensaje({
      tipo: 'ok',
      texto: `Contraasiento #${siguienteNumero} emitido. El asiento original permanece inmutable en estado revertido.`,
    });
  }

  function ingerirLote() {
    try {
      const parsed: unknown = JSON.parse(loteJson);
      const resultado = traducirLoteGobernanza(parsed, [PERIODO_DEMO], PLAN_CUENTAS_DEMO);
      if (resultado.rechazados.length > 0) {
        setMensaje({
          tipo: 'error',
          texto: `Lote rechazado: ${resultado.rechazados[0]?.errores.join(' · ')}`,
        });
        return;
      }

      let procesados = 0;
      let omitidos = 0;
      const nuevos: AsientoUi[] = [];

      for (const a of resultado.asientos) {
        const existe = asientos.some(
          (x) =>
            x.origen_sistema === a.origen_sistema && x.origen_registro_id === a.origen_registro_id,
        );
        if (existe) {
          omitidos += 1;
          continue;
        }
        procesados += 1;
        const numero = asientos.length + nuevos.length + 1;
        nuevos.push({
          ...a,
          id: `a-gc-${numero}`,
          numero_correlativo: numero,
          estado: 'confirmado',
        });
      }

      if (nuevos.length > 0) {
        setAsientos((prev) => [...prev, ...nuevos]);
      }
      setMensaje({
        tipo: 'ok',
        texto: `Lote ${resultado.referencia_lote}: ${procesados} contabilizado(s), ${omitidos} omitido(s) por idempotencia.`,
      });
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'JSON inválido',
      });
    }
  }

  const empresaActiva = EMPRESAS_DEMO.find((e) => e.id === empresaId) ?? EMPRESAS_DEMO[0]!;

  return (
    <div>
      <header className="app-cabecera">
        <div>
          <h1>Contabilidad Abierta — Bolivia (NIIF / CTNAC)</h1>
          <p>
            Complemento contable abierto de Gobernanza Contable · Período activo: 2026-01 (Abierto)
            · NIT {empresaActiva.nit}
          </p>
        </div>
        <div className="app-controles">
          <select
            aria-label="Empresa activa"
            value={empresaId}
            onChange={(e) => setEmpresaId(e.target.value)}
          >
            {EMPRESAS_DEMO.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.razonSocial}
              </option>
            ))}
          </select>
        </div>
      </header>

      <nav className="tabs" aria-label="Secciones contables">
        {(
          [
            ['plan', 'Plan de Cuentas'],
            ['diario', 'Libro Diario'],
            ['gobernanza', 'Ingesta Gobernanza'],
            ['sumas', 'Sumas y Saldos'],
            ['eeff', 'Estados Financieros'],
            ['fiscal', 'Fiscal Bolivia (SIAT)'],
            ['avanzado', 'Avanzado (Activos / NC 3)'],
          ] as const
        ).map(([id, etiqueta]) => (
          <button
            key={id}
            type="button"
            className={`tab-btn ${pestana === id ? 'activa' : ''}`}
            onClick={() => setPestana(id)}
          >
            {etiqueta}
          </button>
        ))}
      </nav>

      <main className="contenedor">
        {mensaje && (
          <div className={`aviso ${mensaje.tipo === 'ok' ? 'aviso-ok' : 'aviso-error'}`}>
            {mensaje.texto}
          </div>
        )}

        {pestana === 'plan' && (
          <section className="tarjeta">
            <h2>Plan de Cuentas Bolivia (NIIF / CTNAC)</h2>
            <p style={{ marginTop: 0, color: 'var(--texto-suave)' }}>
              Muestra de cuentas imputables del catálogo base (219 cuentas completas en PostgreSQL).
            </p>
            <input
              className="campo"
              style={{ maxWidth: 360, marginBottom: '1rem' }}
              placeholder="Buscar por código o nombre..."
              value={busquedaPlan}
              onChange={(e) => setBusquedaPlan(e.target.value)}
            />
            <table className="tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Cuenta</th>
                  <th>Naturaleza</th>
                  <th>Saldo Normal</th>
                  <th>Clasificación EEFF</th>
                </tr>
              </thead>
              <tbody>
                {cuentasFiltradas.map((c) => (
                  <tr key={c.id}>
                    <td className="mono">{c.codigo}</td>
                    <td>{c.nombre}</td>
                    <td>{c.naturaleza}</td>
                    <td>{c.saldo_normal}</td>
                    <td className="mono">{c.clasificacion_eeff}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {pestana === 'diario' && (
          <>
            <section className="tarjeta">
              <h2>Nuevo Asiento Contable (Partida Doble)</h2>
              <form onSubmit={registrarAsientoManual} className="grid-2">
                <div>
                  <label>Fecha contable</label>
                  <input
                    className="campo"
                    type="date"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>Glosa</label>
                  <input
                    className="campo"
                    placeholder="Descripción de la operación"
                    value={glosa}
                    onChange={(e) => setGlosa(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>Cuenta al Debe</label>
                  <select
                    className="campo"
                    value={cuentaDebe}
                    onChange={(e) => setCuentaDebe(e.target.value)}
                  >
                    {PLAN_CUENTAS_DEMO.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.codigo} — {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Cuenta al Haber</label>
                  <select
                    className="campo"
                    value={cuentaHaber}
                    onChange={(e) => setCuentaHaber(e.target.value)}
                  >
                    {PLAN_CUENTAS_DEMO.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.codigo} — {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Importe (BOB)</label>
                  <input
                    className="campo"
                    value={monto}
                    onChange={(e) => setMonto(e.target.value)}
                    required
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button type="submit" className="btn">
                    Validar y Confirmar Asiento
                  </button>
                </div>
              </form>
            </section>

            <section className="tarjeta">
              <h2>Libro Diario Inmutable</h2>
              <table className="tabla">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Fecha</th>
                    <th>Tipo</th>
                    <th>Glosa / Origen Gobernanza</th>
                    <th>Estado</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {asientos.map((a) => (
                    <tr key={a.id}>
                      <td className="mono">{a.numero_correlativo}</td>
                      <td className="mono">{a.fecha_contable}</td>
                      <td>{a.tipo}</td>
                      <td>
                        <div>{a.glosa}</div>
                        {a.origen_registro_id && (
                          <div className="mono" style={{ color: 'var(--texto-suave)' }}>
                            Origen: {a.origen_registro_id} · Huella:{' '}
                            {a.origen_huella_cierre?.slice(0, 16)}…
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${a.estado === 'confirmado' ? 'badge-ok' : 'badge-alerta'}`}
                        >
                          {a.estado}
                        </span>
                      </td>
                      <td>
                        {a.estado === 'confirmado' && a.tipo !== 'reversion' && (
                          <button
                            type="button"
                            className="btn btn-secundario"
                            onClick={() => revertirAsiento(a)}
                          >
                            Revertir
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        {pestana === 'gobernanza' && (
          <section className="tarjeta">
            <h2>Ingesta Idempotente desde Gobernanza Contable</h2>
            <p style={{ marginTop: 0, color: 'var(--texto-suave)' }}>
              Procesa lotes de <code>registro_unificado</code> conservando{' '}
              <code>origen_huella_cierre</code>. Reenviar el mismo lote omite duplicados por
              idempotencia.
            </p>
            <textarea
              className="campo mono"
              rows={14}
              value={loteJson}
              onChange={(e) => setLoteJson(e.target.value)}
            />
            <div style={{ marginTop: '0.75rem' }}>
              <button type="button" className="btn" onClick={ingerirLote}>
                Ingerir Lote en el Libro Diario
              </button>
            </div>
          </section>
        )}

        {pestana === 'sumas' && (
          <section className="tarjeta">
            <h2>
              Balance de Comprobación de Sumas y Saldos{' '}
              <span className={`badge ${sumasYSaldos.cuadrado ? 'badge-ok' : 'badge-error'}`}>
                {sumasYSaldos.cuadrado ? 'Cuadrado' : 'Descuadrado'}
              </span>
            </h2>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Cuenta</th>
                  <th className="num">Suma Debe</th>
                  <th className="num">Suma Haber</th>
                  <th className="num">Saldo Deudor</th>
                  <th className="num">Saldo Acreedor</th>
                </tr>
              </thead>
              <tbody>
                {sumasYSaldos.filas.map((f) => (
                  <tr key={f.cuenta_id}>
                    <td className="mono">{f.cuenta_codigo}</td>
                    <td>{f.cuenta_nombre}</td>
                    <td className="num">{f.suma_debe}</td>
                    <td className="num">{f.suma_haber}</td>
                    <td className="num">{f.saldo_deudor}</td>
                    <td className="num">{f.saldo_acreedor}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={2}>TOTALES ({sumasYSaldos.moneda})</th>
                  <th className="num">{sumasYSaldos.total_debe}</th>
                  <th className="num">{sumasYSaldos.total_haber}</th>
                  <th className="num">{sumasYSaldos.total_saldo_deudor}</th>
                  <th className="num">{sumasYSaldos.total_saldo_acreedor}</th>
                </tr>
              </tfoot>
            </table>
          </section>
        )}

        {pestana === 'eeff' && (
          <div className="grid-2">
            <section className="tarjeta">
              <h2>
                Balance General ({balanceGeneral.moneda}){' '}
                <span className={`badge ${balanceGeneral.cuadrado ? 'badge-ok' : 'badge-error'}`}>
                  {balanceGeneral.cuadrado ? 'Ecuación Cuadrada' : 'Descuadrado'}
                </span>
              </h2>
              <table className="tabla">
                <tbody>
                  <tr>
                    <td>
                      <strong>Total Activo</strong>
                    </td>
                    <td className="num">
                      <strong>{balanceGeneral.total_activo}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td>Total Pasivo</td>
                    <td className="num">{balanceGeneral.total_pasivo}</td>
                  </tr>
                  <tr>
                    <td>Resultado de la Gestión</td>
                    <td className="num">{balanceGeneral.resultado_gestion}</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>Total Patrimonio</strong>
                    </td>
                    <td className="num">
                      <strong>{balanceGeneral.total_patrimonio}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            <section className="tarjeta">
              <h2>Estado de Resultados ({estadoResultados.moneda})</h2>
              <table className="tabla">
                <tbody>
                  <tr>
                    <td>Ingresos Operativos</td>
                    <td className="num">{estadoResultados.ingresos_operativos}</td>
                  </tr>
                  <tr>
                    <td>(-) Costo de Ventas</td>
                    <td className="num">{estadoResultados.costo_ventas}</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>Utilidad Bruta</strong>
                    </td>
                    <td className="num">
                      <strong>{estadoResultados.utilidad_bruta}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td>(-) Gastos de Administración</td>
                    <td className="num">{estadoResultados.gastos_administracion}</td>
                  </tr>
                  <tr>
                    <td>(-) Gastos de Comercialización (incl. IT)</td>
                    <td className="num">{estadoResultados.gastos_comercializacion}</td>
                  </tr>
                  <tr>
                    <td>(-) Gastos No Deducibles (Control IUE)</td>
                    <td className="num">{estadoResultados.gastos_no_deducibles_iue}</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>Resultado Neto</strong>
                    </td>
                    <td className="num">
                      <strong>{estadoResultados.resultado_neto}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
          </div>
        )}

        {pestana === 'fiscal' &&
          (() => {
            const retRes = (() => {
              try {
                return calcularRetencionCompraSinFactura(
                  retImporte,
                  retTipo,
                  retAsume,
                  '2026-01-31',
                );
              } catch {
                return null;
              }
            })();
            const liqMes = liquidarMesIvaIt({
              fecha_cierre: '2026-01-31',
              debito_fiscal_iva: '1300.00',
              credito_fiscal_iva: '130.00',
              ingresos_gravados_it: '10000.00',
              saldo_iue_por_compensar: '0.00',
            });
            const concIue = calcularConciliacionIue(
              estadoResultados.resultado_antes_iue,
              estadoResultados.gastos_no_deducibles_iue,
            );
            return (
              <div className="grid-2">
                <section className="tarjeta">
                  <h2>Retenciones por Compras sin Factura (DS 24051)</h2>
                  <p style={{ marginTop: 0, color: 'var(--texto-suave)' }}>
                    Parámetros marcados <code>verificado = false</code> hasta validación de CPA.
                  </p>
                  <div style={{ display: 'grid', gap: '0.6rem', marginBottom: '0.85rem' }}>
                    <input
                      className="campo"
                      value={retImporte}
                      onChange={(e) => setRetImporte(e.target.value)}
                      placeholder="Importe en BOB"
                    />
                    <select
                      className="campo"
                      value={retTipo}
                      onChange={(e) => setRetTipo(e.target.value as 'bienes' | 'servicios')}
                    >
                      <option value="bienes">Bienes (IUE 5% + IT 3% = 8%)</option>
                      <option value="servicios">Servicios (IUE 12,5% + IT 3% = 15,5%)</option>
                    </select>
                    <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <input
                        type="checkbox"
                        checked={retAsume}
                        onChange={(e) => setRetAsume(e.target.checked)}
                      />
                      Empresa asume el impuesto (gross-up)
                    </label>
                  </div>
                  {retRes && (
                    <table className="tabla">
                      <tbody>
                        <tr>
                          <td>Monto Bruto</td>
                          <td className="num">{retRes.monto_bruto}</td>
                        </tr>
                        <tr>
                          <td>Retención IUE</td>
                          <td className="num">{retRes.retencion_iue}</td>
                        </tr>
                        <tr>
                          <td>Retención IT</td>
                          <td className="num">{retRes.retencion_it}</td>
                        </tr>
                        <tr>
                          <td>
                            <strong>Líquido Pagable</strong>
                          </td>
                          <td className="num">
                            <strong>{retRes.liquido_pagable}</strong>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  )}
                </section>

                <section className="tarjeta">
                  <h2>Liquidación Mensual IVA/IT y Conciliación IUE</h2>
                  <table className="tabla">
                    <tbody>
                      <tr>
                        <td>IVA por Pagar (estimado período)</td>
                        <td className="num">{liqMes.iva_por_pagar}</td>
                      </tr>
                      <tr>
                        <td>IT 3% por Pagar</td>
                        <td className="num">{liqMes.it_por_pagar}</td>
                      </tr>
                      <tr>
                        <td>Utilidad Neta Imponible (IUE)</td>
                        <td className="num">{concIue.utilidad_neta_imponible}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>IUE Determinado (25%)</strong>
                        </td>
                        <td className="num">
                          <strong>{concIue.iue_determinado}</strong>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </section>
              </div>
            );
          })()}

        {pestana === 'avanzado' &&
          (() => {
            const depDemo = calcularDepreciacionPeriodo(
              [
                {
                  codigo: 'AF-001',
                  descripcion: 'Equipos de Computación (4 años / 25%)',
                  clase: 'equipos_computacion',
                  valor_actualizado: '12000.00',
                  depreciacion_acumulada_previa: '0.00',
                },
                {
                  codigo: 'AF-002',
                  descripcion: 'Muebles y Enseres (10 años / 10%)',
                  clase: 'muebles_enseres',
                  valor_actualizado: '24000.00',
                  depreciacion_acumulada_previa: '2000.00',
                },
              ],
              1,
            );
            const nc3Demo = calcularAjusteInflacionNc3(
              [
                {
                  cuenta_codigo: '1.2.3.07',
                  cuenta_nombre: 'Equipos de Computación',
                  tipo: 'activo_no_monetario',
                  valor_libros: '12000.00',
                },
                {
                  cuenta_codigo: '3.1.1.01',
                  cuenta_nombre: 'Capital Social',
                  tipo: 'capital',
                  valor_libros: '50000.00',
                },
              ],
              '2.50000',
              '2.55000',
              true,
            );
            return (
              <div className="grid-2">
                <section className="tarjeta">
                  <h2>Depreciación Mensual de Activos Fijos (DS 24051)</h2>
                  <table className="tabla">
                    <thead>
                      <tr>
                        <th>Código</th>
                        <th>Activo</th>
                        <th className="num">Dep. Mes</th>
                        <th className="num">Valor Neto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {depDemo.detalles.map((d) => (
                        <tr key={d.codigo}>
                          <td className="mono">{d.codigo}</td>
                          <td>{d.descripcion}</td>
                          <td className="num">{d.depreciacion_periodo}</td>
                          <td className="num">{d.valor_neto_libros}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th colSpan={2}>TOTAL DEPRECIACIÓN (BOB)</th>
                        <th className="num">{depDemo.total_depreciacion}</th>
                        <th />
                      </tr>
                    </tfoot>
                  </table>
                </section>

                <section className="tarjeta">
                  <h2>Simulación Ajuste por Inflación NC 3 (UFV / AITB)</h2>
                  <p style={{ marginTop: 0, color: 'var(--texto-suave)' }}>
                    Factor UFV: <strong>{nc3Demo.factor_ufv}</strong> (configurable por gestión
                    según resolución del CTNAC).
                  </p>
                  <table className="tabla">
                    <tbody>
                      <tr>
                        <td>AITB Acreedor (4.2.1.04)</td>
                        <td className="num">{nc3Demo.aitb_acreedor}</td>
                      </tr>
                      <tr>
                        <td>AITB Deudor (5.4.1.05)</td>
                        <td className="num">{nc3Demo.aitb_deudor}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>Efecto Neto AITB</strong>
                        </td>
                        <td className="num">
                          <strong>{nc3Demo.aitb_neto}</strong>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </section>
              </div>
            );
          })()}
      </main>
    </div>
  );
}
