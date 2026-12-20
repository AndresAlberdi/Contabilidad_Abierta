#!/usr/bin/env python3
# Versión: 1.0 | Fecha: 2026-10-26
"""Reduce la salida OCSF de Prowler a una lista blanca de campos (JSON Lines).

POR QUÉ EXISTE. El JSON bruto de Prowler (`--output-formats json-ocsf`) trae texto
libre (`message`, `status_detail`, `finding_info.desc`, `finding_info.title`,
`risk_details`, `resources[].labels`, `cloud.account.name`, `cloud.org`, `unmapped`,
`raw_data`) que puede contener valores de secretos: la categoría `secrets` los incluye en el
mensaje del hallazgo. El bruto no sale nunca del runner. Este filtro es el único
paso entre el bruto y lo que se publica: construye cada registro desde cero con
SOLO los campos de abajo, y ningún texto libre cruza.

SALIDA (una línea JSON por hallazgo; claves y patrones del esquema cerrado
`hallazgo-v1.json` de la consola de seguridad):
  fuente ('prowler'), proveedor (aws|gcp), ambito (parámetro; nunca el id de
  cuenta), regla, severidad (critica|alta|media|baja|info), estado (abierto si
  FAIL, resuelto si PASS; MANUAL y suprimidos se omiten), region, recurso,
  controles e id (sha256 hex de fuente|ambito|regla|recurso).

Cada campo se valida con fullmatch; si alguno no pasa, el hallazgo se descarta y
stderr cuenta los descartes POR MOTIVO (nunca el valor). Falla cerrado: rc 2 si
un archivo no se puede leer o no es JSON de Prowler.

Uso: filtro_prowler.py --proveedor aws|gcp --ambito ETIQUETA [--salida ARCHIVO] OCSF.json [...]
Solo biblioteca estándar.
"""

import argparse
import hashlib
import json
import re
import sys

FUENTE = "prowler"
PAT_AMBITO = re.compile(r"[a-z0-9-]{3,40}")
PAT_REGLA = re.compile(r"[A-Za-z0-9_.-]{3,120}")
PAT_REGION = re.compile(r"[a-z0-9-]{0,30}")
PAT_RECURSO = re.compile(r"[A-Za-z0-9:/._+=,()\[\]-]{1,512}")
PAT_CONTROL = re.compile(r"[a-z0-9_.:-]{3,80}")
MAX_CONTROLES = 40
SEVERIDADES = {
    "critical": "critica",
    "high": "alta",
    "medium": "media",
    "low": "baja",
    "informational": "info",
}
ESTADOS = {"FAIL": "abierto", "PASS": "resuelto"}
# El marcador cumple el patrón de recurso (el esquema no admite '<' ni '>').
MARCA_CUENTA = "_cuenta_"
CUENTA_EN_ARN = re.compile(r"(?<![0-9])[0-9]{12}(?![0-9])")
CUENTA_SOLA = re.compile(r"[0-9]{12}")


def obtener(dato, *ruta):
    """Navega diccionarios; devuelve None si algo falta o no es un diccionario."""
    for clave in ruta:
        if not isinstance(dato, dict):
            return None
        dato = dato.get(clave)
    return dato


def enmascarar_cuenta(uid):
    """Oculta ids de cuenta de 12 dígitos en un ARN (o un uid que es solo la cuenta)."""
    if CUENTA_SOLA.fullmatch(uid):
        return MARCA_CUENTA
    if uid.startswith("arn:"):
        return CUENTA_EN_ARN.sub(MARCA_CUENTA, uid)
    return uid


def normalizar_control(texto):
    return re.sub(r"[^a-z0-9_.:-]", "_", texto.strip().lower())


def controles_de(hallazgo):
    """ids de marcos de cumplimiento «marco:requisito». Solo claves y listas de
    `unmapped.compliance`; ningún otro contenido de `unmapped` se mira."""
    cumplimiento = obtener(hallazgo, "unmapped", "compliance")
    salida = set()
    invalidos = 0
    if isinstance(cumplimiento, dict):
        for marco, requisitos in cumplimiento.items():
            if isinstance(requisitos, str):
                requisitos = [requisitos]
            if not isinstance(marco, str) or not isinstance(requisitos, list):
                invalidos += 1
                continue
            for req in requisitos:
                if not isinstance(req, str):
                    invalidos += 1
                    continue
                valor = normalizar_control(f"{marco}:{req}")
                if PAT_CONTROL.fullmatch(valor):
                    salida.add(valor)
                else:
                    invalidos += 1
    return sorted(salida)[:MAX_CONTROLES], invalidos


def convertir(hallazgo, proveedor, ambito):
    """Devuelve (registro, None) o (None, motivo). El motivo es una constante."""
    if not isinstance(hallazgo, dict):
        return None, "no_es_objeto"
    estado_bruto = hallazgo.get("status_code")
    if not isinstance(estado_bruto, str) or estado_bruto.upper() not in ESTADOS:
        return None, "estado_omitido"  # MANUAL u otro: no se publica
    if hallazgo.get("status") == "Suppressed":
        return None, "estado_omitido"  # silenciado (MUTED)
    estado = ESTADOS[estado_bruto.upper()]

    prov = obtener(hallazgo, "cloud", "provider")
    if prov != proveedor:
        return None, "proveedor_distinto"

    sev = hallazgo.get("severity")
    severidad = SEVERIDADES.get(sev.lower()) if isinstance(sev, str) else None
    if severidad is None:
        return None, "severidad_invalida"

    regla = obtener(hallazgo, "metadata", "event_code")
    if not isinstance(regla, str) or not PAT_REGLA.fullmatch(regla):
        return None, "regla_invalida"

    recursos = hallazgo.get("resources")
    recurso0 = recursos[0] if isinstance(recursos, list) and recursos else None
    uid = obtener(recurso0, "uid")
    if not isinstance(uid, str):
        return None, "recurso_invalido"
    if "@" in uid:
        # Correos y cuentas de servicio de GCP: se descartan (y se cuentan aparte).
        return None, "recurso_con_arroba"
    recurso = enmascarar_cuenta(uid)
    if not PAT_RECURSO.fullmatch(recurso):
        return None, "recurso_invalido"

    region = obtener(recurso0, "region")
    if region is None:
        region = obtener(hallazgo, "cloud", "region")
    if region is None:
        region = ""
    if not isinstance(region, str) or not PAT_REGION.fullmatch(region):
        return None, "region_invalida"

    controles, _ = controles_de(hallazgo)
    clave = f"{FUENTE}|{ambito}|{regla}|{recurso}"
    return {
        "fuente": FUENTE,
        "proveedor": proveedor,
        "ambito": ambito,
        "regla": regla,
        "severidad": severidad,
        "estado": estado,
        "region": region,
        "recurso": recurso,
        "controles": controles,
        "id": hashlib.sha256(clave.encode("utf-8")).hexdigest(),
    }, None


def leer(ruta):
    with open(ruta, "r", encoding="utf-8") as f:
        datos = json.load(f)
    if isinstance(datos, dict):
        datos = [datos]
    if not isinstance(datos, list):
        raise ValueError("no es una lista de hallazgos")
    return datos


def main(argv=None):
    ap = argparse.ArgumentParser(
        description="Filtra el OCSF de Prowler a una lista blanca."
    )
    ap.add_argument("--proveedor", required=True, choices=["aws", "gcp"])
    ap.add_argument("--ambito", required=True)
    ap.add_argument("--salida")
    ap.add_argument("archivos", nargs="+")
    args = ap.parse_args(argv)

    if not PAT_AMBITO.fullmatch(args.ambito):
        print("filtro_prowler: --ambito no cumple ^[a-z0-9-]{3,40}$", file=sys.stderr)
        return 2

    registros = {}
    descartes = {}
    leidos = 0
    for ruta in args.archivos:
        try:
            datos = leer(ruta)
        except (
            OSError,
            ValueError,
        ) as e:  # JSONDecodeError y UnicodeDecodeError son ValueError
            # Solo el tipo de error: el mensaje de json puede citar contenido del archivo.
            print(
                f"filtro_prowler: no se pudo leer un archivo de entrada ({type(e).__name__})",
                file=sys.stderr,
            )
            return 2
        for h in datos:
            leidos += 1
            reg, motivo = convertir(h, args.proveedor, args.ambito)
            if reg is None:
                descartes[motivo] = descartes.get(motivo, 0) + 1
                continue
            previo = registros.get(reg["id"])
            # Mismo id repetido: un FAIL prevalece sobre un PASS.
            if previo is None or (
                previo["estado"] == "resuelto" and reg["estado"] == "abierto"
            ):
                registros[reg["id"]] = reg

    lineas = "".join(
        json.dumps(registros[i], sort_keys=True, ensure_ascii=True) + "\n"
        for i in sorted(registros)
    )
    if args.salida:
        with open(args.salida, "w", encoding="utf-8") as f:
            f.write(lineas)
    else:
        sys.stdout.write(lineas)

    print(
        f"filtro_prowler: leidos={leidos} emitidos={len(registros)} descartados={sum(descartes.values())}",
        file=sys.stderr,
    )
    for motivo in sorted(descartes):
        print(
            f"filtro_prowler: descartes {motivo}={descartes[motivo]}", file=sys.stderr
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
