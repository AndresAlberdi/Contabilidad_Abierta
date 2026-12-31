import { useMemo, useState } from 'react';
import {
  calcularBalanceGeneral,
  calcularEstadoResultados,
  calcularSumasYSaldos,
  construirContraasiento,
  validarAsiento,
  type CuentaContable,
  type MovimientoMayor,
  type NaturalezaCuenta,
  type SaldoNormal,
} from '@ca/nucleo-contable';
import { traducirLoteGobernanza } from '@ca/conector-gobernanza';
import {
  calcularAjusteInflacionNc3,
  calcularConciliacionIue,
  calcularDepreciacionPeriodo,
  calcularRetencionCompraSinFactura,
  liquidarMesIvaIt,
} from '@ca/paquete-bo';
import { cerrarSesionLocal, leerSesionActiva, type SesionUsuario } from './auth-firebase.js';
import { Login } from './Login.js';
import {
  DATOS_POR_EMPRESA_DEMO,
  EMPRESAS_DEMO,
  PERIODO_DEMO,
  PLAN_CUENTAS_DEMO,
  type AsientoUi,
} from './datos-demo.js';

type Pestana =
  'plan' | 'diario' | 'gobernanza' | 'sumas' | 'eeff' | 'fiscal' | 'avanzado' | 'usuarios';

type RolEmpresaUi = 'administrador' | 'contador' | 'auxiliar' | 'auditor';

interface UsuarioEmpresaUi {
  correo: string;
  nombre: string;
  rol: RolEmpresaUi;
  activo: boolean;
}

function crearEstadoInicialCuentas(): Record<string, CuentaContable[]> {
  const mapa: Record<string, CuentaContable[]> = {};
  for (const emp of EMPRESAS_DEMO) {
    mapa[emp.id] = PLAN_CUENTAS_DEMO.map((c) => ({ ...c }));
  }
  return mapa;
}

function crearEstadoInicialAsientos(): Record<string, AsientoUi[]> {
  const mapa: Record<string, AsientoUi[]> = {};
  for (const emp of EMPRESAS_DEMO) {
    mapa[emp.id] = [...(DATOS_POR_EMPRESA_DEMO[emp.id]?.asientosIniciales ?? [])];
  }
  return mapa;
}

function crearEstadoInicialLotes(): Record<string, string> {
  const mapa: Record<string, string> = {};
  for (const emp of EMPRESAS_DEMO) {
    const lote = DATOS_POR_EMPRESA_DEMO[emp.id]?.loteGobernanza;
    mapa[emp.id] = lote ? JSON.stringify(lote, null, 2) : '{}';
  }
  return mapa;
}

function crearEstadoInicialUsuarios(): Record<string, UsuarioEmpresaUi[]> {
  const mapa: Record<string, UsuarioEmpresaUi[]> = {};
  for (const emp of EMPRESAS_DEMO) {
    mapa[emp.id] = [
      {
        correo: 'alberdi.andres@gmail.com',
        nombre: 'Andrés Alberdi',
        rol: 'administrador',
        activo: true,
      },
    ];
  }
  return mapa;
}

export function App() {
  const [sesion, setSesion] = useState<SesionUsuario | null>(() => leerSesionActiva());
  const [empresaId, setEmpresaId] = useState(EMPRESAS_DEMO[0]!.id);
  const [pestana, setPestana] = useState<Pestana>('plan');
  const [busquedaPlan, setBusquedaPlan] = useState('');
  const [cuentasPorEmpresa, setCuentasPorEmpresa] =
    useState<Record<string, CuentaContable[]>>(crearEstadoInicialCuentas);
  const [asientosPorEmpresa, setAsientosPorEmpresa] = useState<Record<string, AsientoUi[]>>(
    crearEstadoInicialAsientos,
  );
  const [loteJsonPorEmpresa, setLoteJsonPorEmpresa] =
    useState<Record<string, string>>(crearEstadoInicialLotes);
  const [usuariosPorEmpresa, setUsuariosPorEmpresa] = useState<Record<string, UsuarioEmpresaUi[]>>(
    crearEstadoInicialUsuarios,
  );
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  // Estado ABM de Plan de Cuentas
  const [editandoCuentaId, setEditandoCuentaId] = useState<string | null>(null);
  const [ctaCodigo, setCtaCodigo] = useState('');
  const [ctaNombre, setCtaNombre] = useState('');
  const [ctaNivel, setCtaNivel] = useState(4);
  const [ctaNaturaleza, setCtaNaturaleza] = useState<NaturalezaCuenta>('activo');
  const [ctaSaldoNormal, setCtaSaldoNormal] = useState<SaldoNormal>('deudor');
  const [ctaImputable, setCtaImputable] = useState(true);
  const [ctaClasificacion, setCtaClasificacion] = useState('activo_corriente_disponibilidades');

  // Estado alta de usuario/rol
  const [nuevoUsrCorreo, setNuevoUsrCorreo] = useState('');
  const [nuevoUsrNombre, setNuevoUsrNombre] = useState('');
  const [nuevoUsrRol, setNuevoUsrRol] = useState<RolEmpresaUi>('contador');

  // Formulario rápido de asiento de 2 líneas
  const [fecha, setFecha] = useState('2026-01-18');
  const [glosa, setGlosa] = useState('');
  const [cuentaDebe, setCuentaDebe] = useState(PLAN_CUENTAS_DEMO[0]!.id);
  const [cuentaHaber, setCuentaHaber] = useState(PLAN_CUENTAS_DEMO[7]!.id);
  const [monto, setMonto] = useState('1000.00');

  // Calculadora fiscal Bolivia (retenciones)
  const [retImporte, setRetImporte] = useState('1000.00');
  const [retTipo, setRetTipo] = useState<'bienes' | 'servicios'>('servicios');
  const [retAsume, setRetAsume] = useState(false);

  const cuentasEmpresa = useMemo(
    () => cuentasPorEmpresa[empresaId] ?? [],
    [cuentasPorEmpresa, empresaId],
  );
  const asientos = useMemo(
    () => asientosPorEmpresa[empresaId] ?? [],
    [asientosPorEmpresa, empresaId],
  );
  const usuariosEmpresa = useMemo(
    () => usuariosPorEmpresa[empresaId] ?? [],
    [usuariosPorEmpresa, empresaId],
  );
  const loteJson = loteJsonPorEmpresa[empresaId] ?? '{}';
  const datosEmpresaActiva = DATOS_POR_EMPRESA_DEMO[empresaId]!;

  const cuentasPorId = useMemo(
    () => new Map(cuentasEmpresa.map((c) => [c.id, c])),
    [cuentasEmpresa],
  );

  const rolActual: RolEmpresaUi = useMemo(() => {
    if (!sesion) return 'auditor';
    const encontrado = usuariosEmpresa.find(
      (u) => u.correo.toLowerCase() === sesion.correo.toLowerCase() && u.activo,
    );
    return encontrado?.rol ?? 'auditor';
  }, [sesion, usuariosEmpresa]);

  const puedeEditarPlan = rolActual === 'administrador' || rolActual === 'contador';
  const puedeConfirmar = rolActual === 'administrador' || rolActual === 'contador';
  const esAdmin = rolActual === 'administrador';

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
    () => calcularSumasYSaldos(cuentasEmpresa, movimientosConfirmados, 'BOB'),
    [cuentasEmpresa, movimientosConfirmados],
  );

  const estadoResultados = useMemo(
    () => calcularEstadoResultados(cuentasEmpresa, movimientosConfirmados, 'BOB'),
    [cuentasEmpresa, movimientosConfirmados],
  );

  const balanceGeneral = useMemo(
    () => calcularBalanceGeneral(cuentasEmpresa, movimientosConfirmados, 'BOB'),
    [cuentasEmpresa, movimientosConfirmados],
  );

  const totalesFiscalesEmpresa = useMemo(() => {
    const filaDf = sumasYSaldos.filas.find((f) => f.cuenta_codigo === '2.1.2.01');
    const filaCf = sumasYSaldos.filas.find((f) => f.cuenta_codigo === '1.1.4.01');
    const filaIt = sumasYSaldos.filas.find((f) => f.cuenta_codigo === '5.3.1.06');
    const debitoFiscal = filaDf?.saldo_acreedor ?? '0.00';
    const creditoFiscal = filaCf?.saldo_deudor ?? '0.00';
    const itDevengado = Number(filaIt?.saldo_deudor ?? '0');
    const ingresosGravadosIt = itDevengado > 0 ? (itDevengado / 0.03).toFixed(2) : '0.00';
    return { debitoFiscal, creditoFiscal, ingresosGravadosIt };
  }, [sumasYSaldos]);

  const cuentasFiltradas = useMemo(() => {
    const q = busquedaPlan.trim().toLowerCase();
    const ordenadas = [...cuentasEmpresa].sort((a, b) => a.codigo.localeCompare(b.codigo));
    if (!q) return ordenadas;
    return ordenadas.filter(
      (c) => c.codigo.toLowerCase().includes(q) || c.nombre.toLowerCase().includes(q),
    );
  }, [busquedaPlan, cuentasEmpresa]);

  // Cierre total del acceso irrestricto: exige autenticación Firebase Auth
  if (!sesion) {
    return <Login onAutenticado={(s) => setSesion(s)} />;
  }

  const empresaActiva = EMPRESAS_DEMO.find((e) => e.id === empresaId) ?? EMPRESAS_DEMO[0]!;

  function cambiarEmpresa(nuevoId: string) {
    setEmpresaId(nuevoId);
    setEditandoCuentaId(null);
    setMensaje(null);
  }

  function salir() {
    cerrarSesionLocal();
    setSesion(null);
  }

  function limpiarFormularioCuenta() {
    setEditandoCuentaId(null);
    setCtaCodigo('');
    setCtaNombre('');
    setCtaNivel(4);
    setCtaNaturaleza('activo');
    setCtaSaldoNormal('deudor');
    setCtaImputable(true);
    setCtaClasificacion('activo_corriente_disponibilidades');
  }

  function iniciarEdicionCuenta(c: CuentaContable) {
    setEditandoCuentaId(c.id);
    setCtaCodigo(c.codigo);
    setCtaNombre(c.nombre);
    setCtaNivel(c.nivel);
    setCtaNaturaleza(c.naturaleza);
    setCtaSaldoNormal(c.saldo_normal);
    setCtaImputable(c.imputable);
    setCtaClasificacion(c.clasificacion_eeff);
  }

  function guardarCuenta(ev: React.FormEvent) {
    ev.preventDefault();
    if (!puedeEditarPlan) {
      setMensaje({ tipo: 'error', texto: 'Tu rol no tiene permiso para modificar el plan.' });
      return;
    }

    if (editandoCuentaId) {
      setCuentasPorEmpresa((prev) => ({
        ...prev,
        [empresaId]: (prev[empresaId] ?? []).map((c) =>
          c.id === editandoCuentaId
            ? {
                ...c,
                nombre: ctaNombre.trim(),
                naturaleza: ctaNaturaleza,
                saldo_normal: ctaSaldoNormal,
                imputable: ctaImputable,
                clasificacion_eeff: ctaClasificacion.trim(),
              }
            : c,
        ),
      }));
      setMensaje({
        tipo: 'ok',
        texto: `Cuenta ${ctaCodigo} actualizada en ${empresaActiva.razonSocial}.`,
      });
      limpiarFormularioCuenta();
      return;
    }

    const codigoLimpio = ctaCodigo.trim();
    if (cuentasEmpresa.some((c) => c.codigo === codigoLimpio)) {
      setMensaje({ tipo: 'error', texto: `Ya existe una cuenta con código ${codigoLimpio}.` });
      return;
    }

    const nueva: CuentaContable = {
      id: `c-${empresaId.slice(0, 4)}-${Date.now()}`,
      codigo: codigoLimpio,
      nombre: ctaNombre.trim(),
      nivel: ctaNivel,
      naturaleza: ctaNaturaleza,
      saldo_normal: ctaSaldoNormal,
      imputable: ctaImputable,
      clasificacion_eeff: ctaClasificacion.trim(),
      activa: true,
    };

    setCuentasPorEmpresa((prev) => ({
      ...prev,
      [empresaId]: [...(prev[empresaId] ?? []), nueva],
    }));
    setMensaje({
      tipo: 'ok',
      texto: `Cuenta ${nueva.codigo} creada en ${empresaActiva.razonSocial}.`,
    });
    limpiarFormularioCuenta();
  }

  function eliminarODesactivarCuentaUi(cuenta: CuentaContable) {
    if (!puedeEditarPlan) return;
    const tieneMovs = asientos.some((a) => a.lineas.some((l) => l.cuenta_id === cuenta.id));
    if (tieneMovs) {
      setCuentasPorEmpresa((prev) => ({
        ...prev,
        [empresaId]: (prev[empresaId] ?? []).map((c) =>
          c.id === cuenta.id ? { ...c, activa: !c.activa } : c,
        ),
      }));
      setMensaje({
        tipo: 'ok',
        texto: `La cuenta ${cuenta.codigo} tiene movimientos históricos: se cambió su estado a ${cuenta.activa ? 'inactiva' : 'activa'} (baja lógica).`,
      });
      return;
    }

    setCuentasPorEmpresa((prev) => ({
      ...prev,
      [empresaId]: (prev[empresaId] ?? []).filter((c) => c.id !== cuenta.id),
    }));
    setMensaje({ tipo: 'ok', texto: `Cuenta ${cuenta.codigo} eliminada (sin movimientos).` });
  }

  function agregarOActualizarUsuario(ev: React.FormEvent) {
    ev.preventDefault();
    if (!esAdmin) return;
    const correoLimpio = nuevoUsrCorreo.trim().toLowerCase();
    setUsuariosPorEmpresa((prev) => {
      const lista = prev[empresaId] ?? [];
      const existe = lista.some((u) => u.correo.toLowerCase() === correoLimpio);
      const actualizada = existe
        ? lista.map((u) =>
            u.correo.toLowerCase() === correoLimpio
              ? { ...u, nombre: nuevoUsrNombre.trim() || u.nombre, rol: nuevoUsrRol, activo: true }
              : u,
          )
        : [
            ...lista,
            {
              correo: correoLimpio,
              nombre: nuevoUsrNombre.trim() || correoLimpio,
              rol: nuevoUsrRol,
              activo: true,
            },
          ];
      return { ...prev, [empresaId]: actualizada };
    });
    setNuevoUsrCorreo('');
    setNuevoUsrNombre('');
    setMensaje({
      tipo: 'ok',
      texto: `Rol "${nuevoUsrRol}" asignado a ${correoLimpio} en ${empresaActiva.razonSocial}.`,
    });
  }

  function actualizarAsientosEmpresa(updater: (prev: AsientoUi[]) => AsientoUi[]) {
    setAsientosPorEmpresa((mapa) => ({
      ...mapa,
      [empresaId]: updater(mapa[empresaId] ?? []),
    }));
  }

  function registrarAsientoManual(ev: React.FormEvent) {
    ev.preventDefault();
    if (!puedeConfirmar) {
      setMensaje({ tipo: 'error', texto: 'Tu rol no permite confirmar asientos.' });
      return;
    }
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
    actualizarAsientosEmpresa((prev) => [
      ...prev,
      {
        ...candidato,
        id: `a-manual-${empresaId.slice(0, 4)}-${siguienteNumero}`,
        numero_correlativo: siguienteNumero,
        estado: 'confirmado',
      },
    ]);
    setGlosa('');
    setMensaje({
      tipo: 'ok',
      texto: `Asiento #${siguienteNumero} confirmado en ${empresaActiva.razonSocial} por Bs ${validacion.total_debe}.`,
    });
  }

  function revertirAsiento(original: AsientoUi) {
    if (!puedeConfirmar) return;
    const contra = construirContraasiento(
      original,
      PERIODO_DEMO.id,
      '2026-01-25',
      `Reversión de asiento #${original.numero_correlativo}: ${original.glosa}`,
    );
    const siguienteNumero = asientos.length + 1;
    actualizarAsientosEmpresa((prev) => [
      ...prev.map((a) => (a.id === original.id ? { ...a, estado: 'revertido' as const } : a)),
      {
        ...contra,
        id: `a-rev-${empresaId.slice(0, 4)}-${siguienteNumero}`,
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
    if (!puedeConfirmar) return;
    try {
      const parsed: unknown = JSON.parse(loteJson);
      const resultado = traducirLoteGobernanza(parsed, [PERIODO_DEMO], cuentasEmpresa);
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
          id: `a-gc-${empresaId.slice(0, 4)}-${numero}`,
          numero_correlativo: numero,
          estado: 'confirmado',
        });
      }

      if (nuevos.length > 0) {
        actualizarAsientosEmpresa((prev) => [...prev, ...nuevos]);
      }
      setMensaje({
        tipo: 'ok',
        texto: `Lote ${resultado.referencia_lote} (${empresaActiva.razonSocial}): ${procesados} contabilizado(s), ${omitidos} omitido(s) por idempotencia.`,
      });
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'JSON inválido',
      });
    }
  }

  return (
    <div>
      <header className="app-cabecera">
        <div>
          <h1>Contabilidad Abierta — Bolivia (NIIF / CTNAC)</h1>
          <p>
            {empresaActiva.razonSocial} · NIT {empresaActiva.nit} · Usuario:{' '}
            <strong>{sesion.correo}</strong> ({rolActual})
          </p>
        </div>
        <div className="app-controles">
          <select
            aria-label="Empresa activa"
            value={empresaId}
            onChange={(e) => cambiarEmpresa(e.target.value)}
          >
            {EMPRESAS_DEMO.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.razonSocial}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-secundario" onClick={salir}>
            Cerrar sesión
          </button>
        </div>
      </header>

      <nav className="tabs" aria-label="Secciones contables">
        {(
          [
            ['plan', 'Plan de Cuentas (ABM)'],
            ['diario', 'Libro Diario'],
            ['gobernanza', 'Ingesta Gobernanza'],
            ['sumas', 'Sumas y Saldos'],
            ['eeff', 'Estados Financieros'],
            ['fiscal', 'Fiscal Bolivia (SIAT)'],
            ['avanzado', 'Avanzado (Activos / NC 3)'],
            ...(esAdmin ? ([['usuarios', 'Usuarios y Roles']] as const) : []),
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
          <>
            {puedeEditarPlan && (
              <section className="tarjeta">
                <h2>
                  {editandoCuentaId
                    ? `Editar cuenta ${ctaCodigo}`
                    : `Alta de Cuenta — ${empresaActiva.razonSocial}`}
                </h2>
                <form onSubmit={guardarCuenta} className="grid-2">
                  <div>
                    <label>Código contable</label>
                    <input
                      className="campo mono"
                      placeholder="Ej. 1.1.1.04.01"
                      value={ctaCodigo}
                      onChange={(e) => setCtaCodigo(e.target.value)}
                      disabled={Boolean(editandoCuentaId)}
                      required
                    />
                  </div>
                  <div>
                    <label>Nombre de la cuenta</label>
                    <input
                      className="campo"
                      placeholder="Ej. Banco Nacional de Bolivia Cta. Cte."
                      value={ctaNombre}
                      onChange={(e) => setCtaNombre(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label>Naturaleza</label>
                    <select
                      className="campo"
                      value={ctaNaturaleza}
                      onChange={(e) => setCtaNaturaleza(e.target.value as NaturalezaCuenta)}
                    >
                      <option value="activo">activo</option>
                      <option value="pasivo">pasivo</option>
                      <option value="patrimonio">patrimonio</option>
                      <option value="ingreso">ingreso</option>
                      <option value="costo">costo</option>
                      <option value="gasto">gasto</option>
                      <option value="orden_deudora">orden_deudora</option>
                      <option value="orden_acreedora">orden_acreedora</option>
                    </select>
                  </div>
                  <div>
                    <label>Saldo normal / Nivel</label>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <select
                        className="campo"
                        value={ctaSaldoNormal}
                        onChange={(e) => setCtaSaldoNormal(e.target.value as SaldoNormal)}
                      >
                        <option value="deudor">deudor</option>
                        <option value="acreedor">acreedor</option>
                      </select>
                      <input
                        className="campo"
                        type="number"
                        min={1}
                        max={6}
                        style={{ maxWidth: 90 }}
                        value={ctaNivel}
                        disabled={Boolean(editandoCuentaId)}
                        onChange={(e) => setCtaNivel(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <div>
                    <label>Clasificación EEFF</label>
                    <input
                      className="campo mono"
                      value={ctaClasificacion}
                      onChange={(e) => setCtaClasificacion(e.target.value)}
                      required
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-end' }}>
                    <label style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                      <input
                        type="checkbox"
                        checked={ctaImputable}
                        onChange={(e) => setCtaImputable(e.target.checked)}
                      />
                      Imputable
                    </label>
                    <button type="submit" className="btn">
                      {editandoCuentaId ? 'Guardar cambios' : 'Crear cuenta'}
                    </button>
                    {editandoCuentaId && (
                      <button
                        type="button"
                        className="btn btn-secundario"
                        onClick={limpiarFormularioCuenta}
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </form>
              </section>
            )}

            <section className="tarjeta">
              <h2>Plan de Cuentas Bolivia — {empresaActiva.razonSocial}</h2>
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
                    <th>Estado</th>
                    <th>Clasificación EEFF</th>
                    {puedeEditarPlan && <th>Acciones (ABM)</th>}
                  </tr>
                </thead>
                <tbody>
                  {cuentasFiltradas.map((c) => (
                    <tr key={c.id}>
                      <td className="mono">{c.codigo}</td>
                      <td>{c.nombre}</td>
                      <td>{c.naturaleza}</td>
                      <td>
                        <span className={`badge ${c.activa ? 'badge-ok' : 'badge-alerta'}`}>
                          {c.activa ? 'activa' : 'inactiva'}
                        </span>
                      </td>
                      <td className="mono">{c.clasificacion_eeff}</td>
                      {puedeEditarPlan && (
                        <td style={{ display: 'flex', gap: '0.4rem' }}>
                          <button
                            type="button"
                            className="btn btn-secundario"
                            onClick={() => iniciarEdicionCuenta(c)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn btn-secundario"
                            onClick={() => eliminarODesactivarCuentaUi(c)}
                          >
                            {c.activa ? 'Baja' : 'Activar'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        {pestana === 'diario' && (
          <>
            {puedeConfirmar && (
              <section className="tarjeta">
                <h2>Nuevo Asiento Contable — {empresaActiva.razonSocial}</h2>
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
                      {cuentasEmpresa
                        .filter((c) => c.activa && c.imputable)
                        .map((c) => (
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
                      {cuentasEmpresa
                        .filter((c) => c.activa && c.imputable)
                        .map((c) => (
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
            )}

            <section className="tarjeta">
              <h2>Libro Diario Inmutable — {empresaActiva.razonSocial}</h2>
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
                        {puedeConfirmar && a.estado === 'confirmado' && a.tipo !== 'reversion' && (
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
            <h2>Ingesta Idempotente desde Gobernanza Contable — {empresaActiva.razonSocial}</h2>
            <p style={{ marginTop: 0, color: 'var(--texto-suave)' }}>
              Procesa lotes de <code>registro_unificado</code> conservando{' '}
              <code>origen_huella_cierre</code>. Reenviar el mismo lote omite duplicados por
              idempotencia.
            </p>
            <textarea
              className="campo mono"
              rows={14}
              value={loteJson}
              onChange={(e) =>
                setLoteJsonPorEmpresa((prev) => ({ ...prev, [empresaId]: e.target.value }))
              }
            />
            {puedeConfirmar && (
              <div style={{ marginTop: '0.75rem' }}>
                <button type="button" className="btn" onClick={ingerirLote}>
                  Ingerir Lote en el Libro Diario
                </button>
              </div>
            )}
          </section>
        )}

        {pestana === 'sumas' && (
          <section className="tarjeta">
            <h2>
              Balance de Comprobación de Sumas y Saldos — {empresaActiva.razonSocial}{' '}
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
                Balance General ({balanceGeneral.moneda}) — {empresaActiva.razonSocial}{' '}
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
              debito_fiscal_iva: totalesFiscalesEmpresa.debitoFiscal,
              credito_fiscal_iva: totalesFiscalesEmpresa.creditoFiscal,
              ingresos_gravados_it: totalesFiscalesEmpresa.ingresosGravadosIt,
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
                  <h2>Liquidación Mensual IVA/IT e IUE — {empresaActiva.razonSocial}</h2>
                  <table className="tabla">
                    <tbody>
                      <tr>
                        <td>Débito Fiscal IVA (2.1.2.01)</td>
                        <td className="num">{liqMes.debito_fiscal_iva}</td>
                      </tr>
                      <tr>
                        <td>Crédito Fiscal IVA (1.1.4.01)</td>
                        <td className="num">{liqMes.credito_fiscal_periodo}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>IVA por Pagar (período)</strong>
                        </td>
                        <td className="num">
                          <strong>{liqMes.iva_por_pagar}</strong>
                        </td>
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
            const depDemo = calcularDepreciacionPeriodo(datosEmpresaActiva.activosFijos, 1);
            const nc3Demo = calcularAjusteInflacionNc3(
              datosEmpresaActiva.partidasNc3,
              '2.50000',
              '2.55000',
              true,
            );
            return (
              <div className="grid-2">
                <section className="tarjeta">
                  <h2>Depreciación Mensual (DS 24051) — {empresaActiva.razonSocial}</h2>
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
                  <h2>Ajuste por Inflación NC 3 (UFV / AITB) — {empresaActiva.razonSocial}</h2>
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

        {pestana === 'usuarios' && esAdmin && (
          <>
            <section className="tarjeta">
              <h2>Asignar Usuario y Rol — {empresaActiva.razonSocial}</h2>
              <form onSubmit={agregarOActualizarUsuario} className="grid-2">
                <div>
                  <label>Correo invitado</label>
                  <input
                    className="campo"
                    type="email"
                    placeholder="contador@empresa.bo"
                    value={nuevoUsrCorreo}
                    onChange={(e) => setNuevoUsrCorreo(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>Nombre completo</label>
                  <input
                    className="campo"
                    placeholder="Nombre del usuario"
                    value={nuevoUsrNombre}
                    onChange={(e) => setNuevoUsrNombre(e.target.value)}
                  />
                </div>
                <div>
                  <label>Rol RBAC</label>
                  <select
                    className="campo"
                    value={nuevoUsrRol}
                    onChange={(e) => setNuevoUsrRol(e.target.value as RolEmpresaUi)}
                  >
                    <option value="administrador">administrador (acceso total + usuarios)</option>
                    <option value="contador">contador (ABM plan, confirmar, cierres)</option>
                    <option value="auxiliar">auxiliar (borradores y consulta)</option>
                    <option value="auditor">auditor (solo lectura)</option>
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button type="submit" className="btn">
                    Guardar Membresía
                  </button>
                </div>
              </form>
            </section>

            <section className="tarjeta">
              <h2>Usuarios habilitados en {empresaActiva.razonSocial}</h2>
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Correo</th>
                    <th>Nombre</th>
                    <th>Rol</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {usuariosEmpresa.map((u) => (
                    <tr key={u.correo}>
                      <td className="mono">{u.correo}</td>
                      <td>{u.nombre}</td>
                      <td>{u.rol}</td>
                      <td>
                        <span className={`badge ${u.activo ? 'badge-ok' : 'badge-alerta'}`}>
                          {u.activo ? 'activo' : 'inactivo'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
