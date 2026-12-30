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
  const res = await fetchImpl(
    `${API_BASE}/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requestType: 'PASSWORD_RESET',
        email: correo.trim(),
      }),
    },
  );
  if (!res.ok) {
    throw new Error('No se pudo enviar el enlace de restablecimiento. Verifique el correo.');
  }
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
