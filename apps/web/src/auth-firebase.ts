export interface SesionUsuario {
  uid: string;
  correo: string;
  idToken: string;
  expiraEn: number;
}

const CLAVE_SESION = 'ca_sesion_firebase_v1';
const API_BASE = 'https://identitytoolkit.googleapis.com/v1';

function obtenerApiKey(): string {
  const key = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
  if (!key) {
    throw new Error(
      'Falta VITE_FIREBASE_API_KEY en el entorno de compilación. Configure la clave pública web de Firebase.',
    );
  }
  return key;
}

export async function iniciarSesionConCorreo(
  correo: string,
  contrasena: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SesionUsuario> {
  const apiKey = obtenerApiKey();
  const res = await fetchImpl(
    `${API_BASE}/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: correo.trim(),
        password: contrasena,
        returnSecureToken: true,
      }),
    },
  );

  if (!res.ok) {
    throw new Error('Credenciales inválidas o cuenta no habilitada.');
  }

  const data = (await res.json()) as {
    localId: string;
    email: string;
    idToken: string;
    expiresIn: string;
  };

  const sesion: SesionUsuario = {
    uid: data.localId,
    correo: data.email,
    idToken: data.idToken,
    expiraEn: Date.now() + Number(data.expiresIn || '3600') * 1000,
  };
  guardarSesion(sesion);
  return sesion;
}

export async function enviarEnlaceContrasena(
  correo: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const apiKey = obtenerApiKey();
  const continueUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/`
      : 'https://contabilidad-abierta.web.app/';
  const res = await fetchImpl(
    `${API_BASE}/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requestType: 'PASSWORD_RESET',
        email: correo.trim(),
        continueUrl,
      }),
    },
  );
  if (!res.ok) {
    throw new Error('No se pudo enviar el enlace de restablecimiento. Verifique el correo.');
  }
}

export function extraerCodigoOob(search: string): string | null {
  const normalizado = search.replaceAll('&amp;', '&');
  const params = new URLSearchParams(normalizado);
  const oobCode = params.get('oobCode')?.trim();
  return oobCode || null;
}

export async function verificarCodigoRestablecimiento(
  oobCode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const apiKey = obtenerApiKey();
  const res = await fetchImpl(
    `${API_BASE}/accounts:resetPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ oobCode }),
    },
  );
  if (!res.ok) {
    throw new Error('El enlace expiró o ya fue utilizado. Solicita uno nuevo.');
  }
  const data = (await res.json()) as { email?: string };
  return data.email ?? '';
}

export async function confirmarNuevaContrasena(
  oobCode: string,
  nuevaContrasena: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const apiKey = obtenerApiKey();
  const res = await fetchImpl(
    `${API_BASE}/accounts:resetPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ oobCode, newPassword: nuevaContrasena }),
    },
  );
  if (!res.ok) {
    let mensaje =
      'No se pudo actualizar la contraseña. Verifica que tenga mínimo 12 caracteres, mayúscula, minúscula y número.';
    try {
      const cuerpo = (await res.json()) as { error?: { message?: string } };
      if (cuerpo.error?.message?.includes('EXPIRED_OOB_CODE')) {
        mensaje = 'El enlace expiró. Solicita un nuevo correo de restablecimiento.';
      } else if (cuerpo.error?.message?.includes('INVALID_OOB_CODE')) {
        mensaje = 'El enlace ya fue utilizado o no es válido. Solicita uno nuevo.';
      }
    } catch {
      // mantener mensaje por defecto
    }
    throw new Error(mensaje);
  }
  const data = (await res.json()) as { email?: string };
  return data.email ?? '';
}

export function guardarSesion(sesion: SesionUsuario): void {
  try {
    sessionStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
  } catch {
    // Entorno sin sessionStorage (pruebas)
  }
}

export function leerSesionActiva(): SesionUsuario | null {
  try {
    const raw = sessionStorage.getItem(CLAVE_SESION);
    if (!raw) return null;
    const sesion = JSON.parse(raw) as SesionUsuario;
    if (!sesion.idToken || sesion.expiraEn <= Date.now()) {
      sessionStorage.removeItem(CLAVE_SESION);
      return null;
    }
    return sesion;
  } catch {
    return null;
  }
}

export function cerrarSesionLocal(): void {
  try {
    sessionStorage.removeItem(CLAVE_SESION);
  } catch {
    // Entorno sin sessionStorage
  }
}
