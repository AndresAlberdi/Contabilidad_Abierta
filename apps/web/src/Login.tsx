import { useEffect, useState } from 'react';
import {
  confirmarNuevaContrasena,
  enviarEnlaceContrasena,
  extraerCodigoOob,
  iniciarSesionConCorreo,
  verificarCodigoRestablecimiento,
  type SesionUsuario,
} from './auth-firebase.js';

interface PropsLogin {
  onAutenticado: (sesion: SesionUsuario) => void;
}

export function Login({ onAutenticado }: PropsLogin) {
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [confirmarContrasena, setConfirmarContrasena] = useState('');
  const [oobCode, setOobCode] = useState<string | null>(() =>
    extraerCodigoOob(window.location.search),
  );
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  useEffect(() => {
    if (!oobCode) return;
    let activo = true;
    setCargando(true);
    verificarCodigoRestablecimiento(oobCode)
      .then((email) => {
        if (!activo) return;
        if (email) setCorreo(email);
        setAviso({
          tipo: 'ok',
          texto:
            'Define tu nueva contraseña (mínimo 12 caracteres, con al menos una mayúscula, una minúscula y un número).',
        });
      })
      .catch((err) => {
        if (!activo) return;
        setOobCode(null);
        window.history.replaceState({}, '', window.location.pathname);
        setAviso({
          tipo: 'error',
          texto: err instanceof Error ? err.message : 'El enlace no es válido o expiró.',
        });
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [oobCode]);

  async function manejarRestablecimiento(ev: React.FormEvent) {
    ev.preventDefault();
    if (!oobCode) return;
    if (nuevaContrasena.length < 12) {
      setAviso({ tipo: 'error', texto: 'La contraseña debe tener al menos 12 caracteres.' });
      return;
    }
    if (nuevaContrasena !== confirmarContrasena) {
      setAviso({ tipo: 'error', texto: 'Las contraseñas no coinciden.' });
      return;
    }
    setCargando(true);
    setAviso(null);
    try {
      const email = await confirmarNuevaContrasena(oobCode, nuevaContrasena);
      if (email) setCorreo(email);
      setOobCode(null);
      setNuevaContrasena('');
      setConfirmarContrasena('');
      window.history.replaceState({}, '', window.location.pathname);
      setAviso({
        tipo: 'ok',
        texto: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión.',
      });
    } catch (err) {
      setAviso({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo actualizar la contraseña.',
      });
    } finally {
      setCargando(false);
    }
  }

  async function manejarIngreso(ev: React.FormEvent) {
    ev.preventDefault();
    setCargando(true);
    setAviso(null);
    try {
      const sesion = await iniciarSesionConCorreo(correo, contrasena);
      onAutenticado(sesion);
    } catch (err) {
      setAviso({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo iniciar sesión.',
      });
    } finally {
      setCargando(false);
    }
  }

  async function solicitarEnlace() {
    if (!correo.trim()) {
      setAviso({ tipo: 'error', texto: 'Ingresa tu correo registrado para recibir el enlace.' });
      return;
    }
    setCargando(true);
    setAviso(null);
    try {
      await enviarEnlaceContrasena(correo);
      setAviso({
        tipo: 'ok',
        texto:
          'Si el correo está habilitado por invitación, recibirás un enlace oficial de Firebase para establecer o restablecer tu contraseña (mínimo 12 caracteres con mayúscula, minúscula y número).',
      });
    } catch (err) {
      setAviso({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'Error al enviar el enlace.',
      });
    } finally {
      setCargando(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
      }}
    >
      <div className="tarjeta" style={{ width: '100%', maxWidth: 440, margin: 0 }}>
        <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.35rem', color: 'var(--primario)' }}>
          Contabilidad Abierta — Bolivia
        </h1>
        <p style={{ margin: '0 0 1.25rem', color: 'var(--texto-suave)', fontSize: '0.9rem' }}>
          Acceso restringido por invitación (Identity Platform · RBAC multiempresa).
        </p>

        {aviso && (
          <div className={`aviso ${aviso.tipo === 'ok' ? 'aviso-ok' : 'aviso-error'}`}>
            {aviso.texto}
          </div>
        )}

        {oobCode ? (
          <form onSubmit={manejarRestablecimiento} style={{ display: 'grid', gap: '0.85rem' }}>
            {correo && (
              <div>
                <label htmlFor="reset-correo">Cuenta</label>
                <input id="reset-correo" className="campo" type="email" value={correo} disabled />
              </div>
            )}
            <div>
              <label htmlFor="reset-pass">Nueva contraseña</label>
              <input
                id="reset-pass"
                className="campo"
                type="password"
                autoComplete="new-password"
                minLength={12}
                placeholder="Mínimo 12 caracteres (Aa1...)"
                value={nuevaContrasena}
                onChange={(e) => setNuevaContrasena(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="reset-pass-confirm">Confirmar nueva contraseña</label>
              <input
                id="reset-pass-confirm"
                className="campo"
                type="password"
                autoComplete="new-password"
                minLength={12}
                value={confirmarContrasena}
                onChange={(e) => setConfirmarContrasena(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn" disabled={cargando}>
              {cargando ? 'Guardando...' : 'Guardar nueva contraseña'}
            </button>
            <button
              type="button"
              className="btn btn-secundario"
              disabled={cargando}
              onClick={() => {
                setOobCode(null);
                setAviso(null);
                window.history.replaceState({}, '', window.location.pathname);
              }}
            >
              Volver al inicio de sesión
            </button>
          </form>
        ) : (
          <form onSubmit={manejarIngreso} style={{ display: 'grid', gap: '0.85rem' }}>
            <div>
              <label htmlFor="login-correo">Correo electrónico</label>
              <input
                id="login-correo"
                className="campo"
                type="email"
                autoComplete="username"
                placeholder="usuario@empresa.bo"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="login-pass">Contraseña</label>
              <input
                id="login-pass"
                className="campo"
                type="password"
                autoComplete="current-password"
                value={contrasena}
                onChange={(e) => setContrasena(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn" disabled={cargando}>
              {cargando ? 'Verificando...' : 'Iniciar sesión'}
            </button>
            <button
              type="button"
              className="btn btn-secundario"
              disabled={cargando}
              onClick={solicitarEnlace}
            >
              Primer acceso / Restablecer contraseña por correo
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
