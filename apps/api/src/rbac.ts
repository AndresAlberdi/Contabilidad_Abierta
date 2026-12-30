export type RolEmpresa = 'administrador' | 'contador' | 'auxiliar' | 'auditor';

export type PermisoContable =
  | 'lectura'
  | 'plan_cuentas:abm'
  | 'asiento:borrador'
  | 'asiento:confirmar'
  | 'asiento:revertir'
  | 'periodo:gestionar'
  | 'gobernanza:ingerir'
  | 'usuarios:gestionar';

const MATRIZ_RBAC: Record<RolEmpresa, ReadonlySet<PermisoContable>> = {
  administrador: new Set([
    'lectura',
    'plan_cuentas:abm',
    'asiento:borrador',
    'asiento:confirmar',
    'asiento:revertir',
    'periodo:gestionar',
    'gobernanza:ingerir',
    'usuarios:gestionar',
  ]),
  contador: new Set([
    'lectura',
    'plan_cuentas:abm',
    'asiento:borrador',
    'asiento:confirmar',
    'asiento:revertir',
    'periodo:gestionar',
    'gobernanza:ingerir',
  ]),
  auxiliar: new Set(['lectura', 'asiento:borrador']),
  auditor: new Set(['lectura']),
};

export function tienePermiso(rol: RolEmpresa, permiso: PermisoContable): boolean {
  return MATRIZ_RBAC[rol].has(permiso);
}

export function exigirPermiso(rol: RolEmpresa, permiso: PermisoContable): void {
  if (!tienePermiso(rol, permiso)) {
    throw Object.assign(new Error(`Rol "${rol}" no autorizado para la operación "${permiso}"`), {
      statusCode: 403,
    });
  }
}
