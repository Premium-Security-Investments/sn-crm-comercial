#!/usr/bin/env python3
"""AGT-004 / Vig-IA Operaciones: cifras mensuales de SecurityOps por cliente para la Torre de Gerencia.

Dos pasos, separados a propósito:

  extract  Lee Firestore de SecurityOps (solo lectura, credenciales ADC de gcloud) y escribe un
           JSON de cifras agregadas. Solo pide a Firestore los campos de fecha, estado y enlace al
           puesto: nunca nombres, cédulas, correos, GPS, placas, fotos, firmas ni textos libres.
           Del campo `zone` solo se conserva el número (el nombre lleva el del coordinador).
  sql      Convierte ese JSON en la entrada de `composio execute SUPABASE_BETA_RUN_SQL_QUERY`
           que carga una corrida nueva en siio_operations_runs / siio_operations_metrics (mig. 128).

Cliente del puesto (SecurityOps no tiene campo cliente): misma precedencia que sus informes
(`src/utils/marcaInformes.js` resolverMarca): marcaId del puesto → nombre exacto del puesto en una
marca → zona de la marca. Marcas = las integradas en el código + las de Firestore `config`
(tipo = marca), que ganan. Además, la palabra ARA en el nombre cuenta como ARA (tiendas fuera de
las Zonas 1-3). Lo que no casa con ninguna marca queda en "otros". Es aproximado y así se marca.
"""
import argparse
import datetime as dt
import json
import re
import subprocess
import sys
import unicodedata
import os
import urllib.parse
import urllib.request
from collections import defaultdict

EXTRACTOR_VERSION = 'agt004-ops-v4'
PROJECT = 'security-ops-e8534'
SOURCE_ID = 'SRC-OPS-SECURITYOPS'
SUPABASE_REF = 'tyfzjqzcpgwcjnxozaaf'
CLIENT_RULE = ('Marca del puesto como en los informes de SecurityOps (marcaId → nombre de puesto → zona; '
               'ARA = Zonas 1-3) + palabra ARA en el nombre; aprovisionamientos sin puesto = ARA '
               '(programación de camiones ARA); resto = otros')
# Copia de SecurityOps src/utils/marcasIntegradas.js (3143e6d). La marca ARA es Jerónimo Martins.
BUILTIN_BRANDS = [
    {'id': 'marca_jeronimo-martins', 'nombre': 'Jerónimo Martins', 'zonas': [1, 2, 3], 'puestos': []},
    {'id': 'marca_cide', 'nombre': 'CIDE', 'zonas': [], 'puestos': ['CIDE GALERIAS', 'CIDE RIONEGRO', 'CIDE SOLEDAD']},
    {'id': 'marca_grandbay', 'nombre': 'Grandbay · Papeles Nacionales', 'zonas': [], 'puestos': ['PAPELES FUNZA']},
    {'id': 'marca_redes-medicas', 'nombre': 'Redes Médicas', 'zonas': [], 'puestos': ['REDES MEDICAS']},
    {'id': 'marca_hitachi', 'nombre': 'HITACHI', 'zonas': [], 'puestos': ['HITACHI LA ESTANCIA']},
    {'id': 'marca_suzuki', 'nombre': 'Suzuki', 'zonas': [], 'puestos': ['SUZUKI 22', 'SUZUKI 36']},
]
ARA_BRAND_ID = 'marca_jeronimo-martins'
FIXED_LABELS = {'ara': 'ARA (Jerónimo Martins)', 'otros': 'Otros clientes', 'sin_identificar': 'Sin puesto identificado', 'total': 'Total'}
TICKET_OPEN = {'nuevo', 'convertido', 'atendido', 'en_aprobacion', 'cotizacion_aprobada', 'cotizacion_rechazada'}
PROVISION_DONE = {'descargado', 'puerta_abierta'}
TICKET_OVERDUE_DAYS = 5  # SecurityOps src/utils/reportesFallas.js DIAS_PARA_ALERTA

# Campos pedidos a Firestore por colección (proyección: lo demás nunca sale de la base).
FIELDS = {
    'puestos': ['name', 'zone', 'regional', 'sap', 'status', 'esUnidadMonitoreo', 'origenDato', 'cuenta', 'marcaId'],
    # Marcas de cliente. `zonas` lleva el nombre del coordinador: solo se conserva el número.
    'config': ['tipo', 'nombre', 'zonas', 'puestos', 'activa'],
    'puesto_visits': ['puestoId', 'arrivalAt', 'status', 'tipoVisita'],
    'novedades': ['puestoId', 'createdAt', 'status', 'prioridad'],
    'reportes_fallas': ['puestoId', 'sap', 'createdAt', 'estado', 'respondidoAt'],
    'visitas_tecnico': ['puestoId', 'sap', 'fecha', 'status'],
    'aprovisionamientos': ['puestoId', 'sap', 'regional', 'fecha', 'estado', 'anulado'],
    'rondas': ['puestoId', 'iniciadaEn', 'status'],
    # Noche de Bogotá (2026-11-17): revistas de los motorizados y sus jornadas (sin el motorizado: solo cuántas y tarde).
    'revistas_noche': ['puestoId', 'asignadaAt', 'estado'],
    'jornadas_noche': ['regional', 'inicioAt', 'minutosTarde'],
    # Técnicos y lo que sale de ellos (Juan, 2026-12-01: «avancemos en lo que usted propone»). Sin el técnico: solo cuántas.
    'jornadas': ['fecha', 'tardanza'],
    'tareas': ['puestoId', 'sap', 'estado', 'fechaLimite'],
    # El nombre del puesto solo sirve para ligarla (172 de 222 llegan sin SAP); nunca sale en una fila.
    'aprobaciones_cotizacion': ['sap', 'puestoName', 'estado', 'enviadaAt', 'enviadaClienteAt', 'respuestaClienteAt', 'respuestaCliente'],
    # Lecturas de los puntos de control dentro de cada ronda (hoy solo Bogotá).
    'checkpoint_scans': ['puestoId', 'at', 'alerta', 'sinGps', 'fueraDeRango'],
    # Actas de novedad de un trabajador: solo en qué paso van y desde cuándo.
    'reportes_novedad_empleado': ['regional', 'fecha', 'flujo'],
}
# La semana de «¿Qué falló?»: los últimos 7 días completos de Bogotá, contados el día de la extracción.
DIAS_SEMANA = 7
NOVEDAD_GRAVE = {'critica', 'alta'}
# Plazos de lo que se queda quieto (propuesta del 2026-12-01; se ajustan con Juan si no sirven).
TAREA_CERRADA = {'completada', 'cancelada', 'anulada'}
DIAS_COTIZACION_SIN_APROBAR = 3   # la mediana de noviembre fue 4 días
DIAS_COTIZACION_SIN_RESPUESTA = 7
DIAS_ACTA_EN_COORDINACION = 15
ACTA_PENDIENTE = 'pendiente_coordinacion'  # SecurityOps src/pages/supervisor/reporteNovedadEmpleado.js FLUJO_PENDIENTE


# ---------------------------------------------------------------- lógica pura (probada)

def zone_number(zone):
    m = re.match(r'\s*zona\s*(\d+)', str(zone or ''), re.I)
    return int(m.group(1)) if m else None


def is_monitoring_unit(p):
    """Copia de SecurityOps src/utils/unidadMonitoreo.js."""
    if isinstance(p.get('esUnidadMonitoreo'), bool):
        return p['esUnidadMonitoreo']
    if str(p.get('origenDato') or '').startswith('listado-unidades'):
        return True
    return bool(str(p.get('cuenta') or '').strip()) and not str(p.get('sap') or '').strip()


def name_key(n):
    """claveNombre de SecurityOps: sin tildes, mayúsculas, espacios simples."""
    t = unicodedata.normalize('NFD', str(n or ''))
    t = ''.join(c for c in t if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', t.upper()).strip()


def brand_key(brand_id):
    """Clave apta para siio_operations_metrics.client_key (^[a-z0-9_]{1,40}$)."""
    if brand_id == ARA_BRAND_ID:
        return 'ara'
    key = re.sub(r'[^a-z0-9]+', '_', name_key(re.sub(r'^marca_', '', brand_id)).lower()).strip('_')[:40]
    return key if key not in ('', 'ara', 'otros', 'total', 'sin_identificar') else f'marca_{key}'[:40]


def merge_brands(firestore_brands):
    """Integradas + Firestore (gana Firestore, como cargarMarcas). Firestore: zonas ya en números."""
    by_id = {b['id']: b for b in BUILTIN_BRANDS}
    for b in firestore_brands:
        if b.get('activa') is not False:
            by_id[b['id']] = b
    return list(by_id.values())


def make_client_of(brands):
    by_id = {b['id']: b for b in brands}
    by_name = {}
    for b in brands:
        for n in b.get('puestos') or []:
            by_name.setdefault(name_key(n), b)
    by_zone = {}
    for b in brands:
        for z in b.get('zonas') or []:
            by_zone.setdefault(int(z), b)

    def client_of(p):
        b = by_id.get(p.get('marcaId') or '') or by_name.get(name_key(p.get('name'))) or by_zone.get(zone_number(p.get('zone')))
        if b:
            return brand_key(b['id'])
        if re.search(r'\bARA\b', str(p.get('name') or ''), re.I):
            return 'ara'
        return 'otros'

    labels = dict(FIXED_LABELS)
    for b in brands:
        if b['id'] != ARA_BRAND_ID:
            labels[brand_key(b['id'])] = str(b.get('nombre') or brand_key(b['id']))[:80]
    return client_of, labels


def regional_of(value):
    r = str(value or '').strip().upper()
    return r[:60] if r else 'SIN REGIONAL'


def local_day(value):
    """Día de Bogotá (UTC−5) de una marca de tiempo; una fecha sola se toma tal cual."""
    s = str(value or '')
    if re.match(r'^\d{4}-\d{2}-\d{2}$', s):
        return s
    try:
        return (dt.datetime.fromisoformat(s.replace('Z', '+00:00')) - dt.timedelta(hours=5)).strftime('%Y-%m-%d')
    except ValueError:
        return None


def month_of(value):
    """'2026-10-03T…' / '2026-10-03' → '2026-10-01'."""
    s = str(value or '')
    return f'{s[:7]}-01' if re.match(r'^\d{4}-\d{2}', s) else None


def parse_ts(value):
    if not value:
        return None
    return dt.datetime.fromisoformat(str(value).replace('Z', '+00:00'))


def aggregate(raw, now, local_today=None):
    """raw: {colección: [docs con solo los campos de FIELDS, más '_id' en puestos y marcas]} → filas.

    local_today (YYYY-MM-DD, Bogotá): los aprovisionamientos de ese día o posteriores no se cuentan,
    porque a la hora de la extracción todavía no ha llegado el camión.
    """
    client_of, labels = make_client_of(merge_brands(raw.get('marcas', [])))
    local_today = local_today or (now - dt.timedelta(hours=5)).strftime('%Y-%m-%d')
    puestos = {p['_id']: p for p in raw['puestos'] if p.get('status') != 'archivado'}
    by_sap = {}
    for pid, p in puestos.items():
        sap = str(p.get('sap') or '').strip()
        if sap:
            by_sap.setdefault(sap, pid)
    # Respaldo por nombre, solo cuando el nombre es de un único puesto (las cotizaciones suelen venir sin SAP).
    by_name = defaultdict(list)
    for pid, p in puestos.items():
        by_name[name_key(p.get('name'))].append(pid)

    counts = defaultdict(float)
    visited = defaultdict(set)
    unmatched = defaultdict(int)
    current_month = now.strftime('%Y-%m-01')

    def resolve(rec, fallback_client=None):
        pid = rec.get('puestoId') or by_sap.get(str(rec.get('sap') or '').strip())
        if not pid and rec.get('puestoName'):
            unicos = by_name.get(name_key(rec.get('puestoName'))) or []
            pid = unicos[0] if len(unicos) == 1 else None
        p = puestos.get(pid) if pid else None
        if p:
            return pid, client_of(p), regional_of(p.get('regional'))
        return None, fallback_client or 'sin_identificar', regional_of(rec.get('regional'))

    def add(month, client, regional, metric, n=1):
        if not month:
            return
        for c in (client, 'total'):
            for r in (regional, 'TODAS'):
                counts[(month, c, r, metric)] += n

    for p in puestos.values():
        if not is_monitoring_unit(p):
            add(current_month, client_of(p), regional_of(p.get('regional')), 'puestos_activos')

    for v in raw['puesto_visits']:
        if v.get('tipoVisita') == 'aprovisionamiento' or v.get('status') == 'ABANDONED':
            continue
        pid, client, regional = resolve(v)
        month = month_of(v.get('arrivalAt'))
        add(month, client, regional, 'visitas_supervisor')
        if pid and month:
            for c in (client, 'total'):
                for r in (regional, 'TODAS'):
                    visited[(month, c, r)].add(pid)
        if not pid:
            unmatched['puesto_visits'] += 1

    for n in raw['novedades']:
        if n.get('status') == 'borrador':
            continue
        pid, client, regional = resolve(n)
        add(month_of(n.get('createdAt')), client, regional, 'novedades')
        if not pid:
            unmatched['novedades'] += 1

    for t in raw['reportes_fallas']:
        pid, client, regional = resolve(t)
        add(month_of(t.get('createdAt')), client, regional, 'tickets_creados')
        estado = t.get('estado') or 'nuevo'
        is_open = estado in TICKET_OPEN or (estado == 'solucionado' and not t.get('respondidoAt'))
        if is_open:
            add(current_month, client, regional, 'tickets_abiertos')
            created = parse_ts(t.get('createdAt'))
            if not t.get('respondidoAt') and created and (now - created).days > TICKET_OVERDUE_DAYS:
                add(current_month, client, regional, 'tickets_vencidos_5d')
        if not pid:
            unmatched['reportes_fallas'] += 1

    for v in raw['visitas_tecnico']:
        if v.get('status') != 'COMPLETED':
            continue
        pid, client, regional = resolve(v)
        add(month_of(v.get('fecha')), client, regional, 'visitas_tecnico')
        if not pid:
            unmatched['visitas_tecnico'] += 1

    for a in raw['aprovisionamientos']:
        if a.get('anulado') is True or str(a.get('fecha') or '') >= local_today:
            continue
        pid, client, regional = resolve(a, fallback_client='ara')
        month = month_of(a.get('fecha'))
        add(month, client, regional, 'aprovisionamientos_programados')
        if a.get('estado') in PROVISION_DONE:
            add(month, client, regional, 'aprovisionamientos_cumplidos')
        if not pid:
            unmatched['aprovisionamientos'] += 1

    for r in raw['rondas']:
        pid, client, regional = resolve(r)
        add(month_of(r.get('iniciadaEn')), client, regional, 'rondas')
        if not pid:
            unmatched['rondas'] += 1

    # La semana: se cuenta en el mes de la extracción con sufijo _7d (la pestaña Operación la muestra como «la semana»).
    desde_semana = (dt.date.fromisoformat(local_today) - dt.timedelta(days=DIAS_SEMANA)).isoformat()

    def en_semana(valor):
        dia = local_day(valor)
        return bool(dia) and desde_semana <= dia < local_today

    for n in raw['novedades']:
        if n.get('status') != 'borrador' and en_semana(n.get('createdAt')) and n.get('prioridad') in NOVEDAD_GRAVE:
            _, client, regional = resolve(n)
            add(current_month, client, regional, 'novedades_criticas_7d')
    for a in raw['aprovisionamientos']:
        if a.get('anulado') is True or not en_semana(a.get('fecha')):
            continue
        _, client, regional = resolve(a, fallback_client='ara')
        add(current_month, client, regional, 'aprovisionamientos_7d')
        if a.get('estado') == 'camion_no_llego':
            add(current_month, client, regional, 'aprovisionamientos_no_llego_7d')
    for r in raw.get('revistas_noche', []):
        if not en_semana(r.get('asignadaAt')):
            continue
        _, client, regional = resolve(r)
        add(current_month, client, regional, 'revistas_7d')
        if r.get('estado') == 'cancelada':
            add(current_month, client, regional, 'revistas_canceladas_7d')
    for j in raw.get('jornadas_noche', []):
        # La jornada es del motorizado, no de un cliente: va solo al total.
        if not en_semana(j.get('inicioAt')):
            continue
        for r in (regional_of(j.get('regional')), 'TODAS'):
            counts[(current_month, 'total', r, 'jornadas_noche_7d')] += 1
            if (j.get('minutosTarde') or 0) > 0:
                counts[(current_month, 'total', r, 'jornadas_tarde_7d')] += 1

    # Técnicos: puntualidad de la semana (la jornada es del técnico, no de un cliente: va solo al total).
    for j in raw.get('jornadas', []):
        if not en_semana(j.get('fecha')):
            continue
        counts[(current_month, 'total', 'TODAS', 'jornadas_tecnico_7d')] += 1
        if j.get('tardanza') is True:
            counts[(current_month, 'total', 'TODAS', 'jornadas_tecnico_tarde_7d')] += 1

    # Tareas de técnicos abiertas y vencidas, a hoy.
    for t in raw.get('tareas', []):
        if (t.get('estado') or 'pendiente') in TAREA_CERRADA:
            continue
        pid, client, regional = resolve(t)
        add(current_month, client, regional, 'tareas_abiertas')
        limite = str(t.get('fechaLimite') or '')
        if re.match(r'^\d{4}-\d{2}-\d{2}', limite) and limite[:10] < local_today:
            add(current_month, client, regional, 'tareas_vencidas')
        if not pid:
            unmatched['tareas'] += 1

    # Cotizaciones de trabajos técnicos: enviadas en el mes, y dónde se quedan quietas a hoy.
    for q in raw.get('aprobaciones_cotizacion', []):
        pid, client, regional = resolve(q)
        add(month_of(q.get('enviadaAt')), client, regional, 'cotizaciones_enviadas')
        estado = q.get('estado') or 'pendiente'
        enviada = parse_ts(q.get('enviadaAt'))
        if estado == 'pendiente':
            add(current_month, client, regional, 'cotizaciones_por_aprobar')
            if enviada and (now - enviada).days >= DIAS_COTIZACION_SIN_APROBAR:
                add(current_month, client, regional, 'cotizaciones_por_aprobar_3d')
        al_cliente = parse_ts(q.get('enviadaClienteAt'))
        if estado == 'aprobada' and al_cliente and not q.get('respuestaClienteAt') and not q.get('respuestaCliente'):
            add(current_month, client, regional, 'cotizaciones_con_cliente')
            if (now - al_cliente).days >= DIAS_COTIZACION_SIN_RESPUESTA:
                add(current_month, client, regional, 'cotizaciones_cliente_7d')
        if not pid:
            unmatched['aprobaciones_cotizacion'] += 1

    # Calidad de las rondas: lecturas de punto de control y las que quedaron con alerta (sin GPS o fuera de rango).
    for c in raw.get('checkpoint_scans', []):
        pid, client, regional = resolve(c)
        month = month_of(local_day(c.get('at')))
        add(month, client, regional, 'lecturas_ronda')
        if c.get('alerta') is True or c.get('sinGps') is True or c.get('fueraDeRango') is True:
            add(month, client, regional, 'lecturas_ronda_dudosas')
        if not pid:
            unmatched['checkpoint_scans'] += 1

    # Actas de novedad de trabajador que llevan más de 15 días esperando a coordinación (no son de un cliente).
    limite_acta = (dt.date.fromisoformat(local_today) - dt.timedelta(days=DIAS_ACTA_EN_COORDINACION)).isoformat()
    for a in raw.get('reportes_novedad_empleado', []):
        if a.get('flujo') != ACTA_PENDIENTE:
            continue
        for r in (regional_of(a.get('regional')), 'TODAS'):
            counts[(current_month, 'total', r, 'actas_en_coordinacion')] += 1
            if str(a.get('fecha') or '9999')[:10] < limite_acta:
                counts[(current_month, 'total', r, 'actas_en_coordinacion_15d')] += 1

    for (month, client, regional), pids in visited.items():
        counts[(month, client, regional, 'puestos_visitados')] = len(pids)

    rows = [
        {'period_month': m, 'client_key': c, 'client_label': labels.get(c, c), 'regional': r, 'metric': k, 'value': v}
        for (m, c, r, k), v in sorted(counts.items())
    ]
    summary = {
        'documentos_leidos': {k: len(v) for k, v in raw.items()},
        'aprovisionamientos_hasta': local_today,
        'sin_puesto_identificado': dict(unmatched),
        'filas': len(rows),
    }
    return rows, summary


def sql_literal(value):
    if value is None:
        return 'null'
    if isinstance(value, (int, float)):
        return repr(float(value)) if isinstance(value, float) else str(value)
    return "'" + str(value).replace("'", "''") + "'"


def build_load_sql(payload):
    run = payload['run']
    values = ',\n'.join(
        '(' + ', '.join(sql_literal(x) for x in (r['period_month'], r['client_key'], r['client_label'], r['regional'], r['metric'], r['value'])) + ')'
        for r in payload['metrics']
    )
    return f"""BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '45s';
WITH run AS (
  INSERT INTO public.siio_operations_runs (source_id, extracted_at, extractor_version, client_rule, summary)
  VALUES ({sql_literal(SOURCE_ID)}, {sql_literal(run['extracted_at'])}::timestamptz, {sql_literal(run['extractor_version'])}, {sql_literal(run['client_rule'])}, {sql_literal(json.dumps(run['summary'], ensure_ascii=False))}::jsonb)
  RETURNING id
)
INSERT INTO public.siio_operations_metrics (run_id, period_month, client_key, client_label, regional, metric, value)
SELECT run.id, v.period_month::date, v.client_key, v.client_label, v.regional, v.metric, v.value::numeric
FROM run, (VALUES
{values}
) AS v(period_month, client_key, client_label, regional, metric, value);
COMMIT;
SELECT r.id, r.extracted_at, count(m.*) AS filas FROM public.siio_operations_runs r
LEFT JOIN public.siio_operations_metrics m ON m.run_id = r.id
GROUP BY r.id, r.extracted_at ORDER BY r.extracted_at DESC LIMIT 3;
"""


# ---------------------------------------------------------------- lectura de Firestore

def _value(f):
    if not f:
        return None
    kind, v = next(iter(f.items()))
    if kind == 'integerValue':
        return int(v)
    if kind == 'arrayValue':
        return [_value(x) for x in v.get('values', []) if 'stringValue' in x]  # solo listas de texto (marcas)
    if kind == 'mapValue':
        return None  # nunca se piden, pero no se arrastran si llegaran
    return v


def _token_cuenta_de_servicio(ruta):
    """Token de solo lectura con la cuenta de servicio de SecurityOps (roles/datastore.viewer)."""
    import jwt  # PyJWT, el mismo que usa /root/.vigia-firestore/leer.py
    with open(ruta, encoding='utf-8') as fh:
        cred = json.load(fh)
    ahora = int(dt.datetime.now(dt.timezone.utc).timestamp())
    afirmacion = jwt.encode({'iss': cred['client_email'], 'scope': 'https://www.googleapis.com/auth/datastore',
                             'aud': 'https://oauth2.googleapis.com/token', 'iat': ahora, 'exp': ahora + 3600},
                            cred['private_key'], algorithm='RS256')
    datos = urllib.parse.urlencode({'grant_type': 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion': afirmacion}).encode()
    with urllib.request.urlopen(urllib.request.Request('https://oauth2.googleapis.com/token', data=datos), timeout=60) as resp:
        return json.load(resp)['access_token']


def _token():
    # Desde 2026-11-17 la cuenta de servicio (la sesión personal de gcloud se revocó el 2026-10-24).
    ruta = os.environ.get('SECURITYOPS_KEY_FILE') or os.environ.get('ESTUDIOS_SECURITYOPS_KEY_FILE')
    if ruta and os.path.exists(ruta):
        return _token_cuenta_de_servicio(ruta)
    gcloud = '/root/google-cloud-sdk/bin/gcloud'
    out = subprocess.run([gcloud, 'auth', 'application-default', 'print-access-token'], capture_output=True, text=True)
    if not out.stdout.strip():
        raise SystemExit('Sin sesión de Google: repetir el inicio de sesión (gcloud auth application-default login)')
    return out.stdout.strip()


def _run_query(token, collection, where=None):
    query = {'from': [{'collectionId': collection}], 'select': {'fields': [{'fieldPath': f} for f in FIELDS[collection]]}}
    if where:
        query['where'] = where
    url = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents:runQuery'
    req = urllib.request.Request(url, data=json.dumps({'structuredQuery': query}).encode(),
                                 headers={'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=120) as resp:
        items = json.load(resp)
    docs = []
    for item in items:
        doc = item.get('document')
        if not doc:
            continue
        row = {k: _value(v) for k, v in doc.get('fields', {}).items() if k in FIELDS[collection]}
        if collection in ('puestos', 'config'):
            row['_id'] = doc['name'].rsplit('/', 1)[-1]
        docs.append(row)
    return docs


def _range(field, start, end, kind):
    def ff(op, value):
        return {'fieldFilter': {'field': {'fieldPath': field}, 'op': op, 'value': {kind: value}}}
    return {'compositeFilter': {'op': 'AND', 'filters': [ff('GREATER_THAN_OR_EQUAL', start), ff('LESS_THAN', end)]}}


def extract(since):
    token = _token()
    start_ts = f'{since}T00:00:00Z'
    end_ts = '2100-01-01T00:00:00Z'
    marcas = [{'id': m['_id'], 'nombre': m.get('nombre'), 'activa': m.get('activa'),
               'puestos': m.get('puestos') or [],
               'zonas': sorted({n for n in (zone_number(z) for z in m.get('zonas') or []) if n is not None})}
              for m in _run_query(token, 'config', {'fieldFilter': {'field': {'fieldPath': 'tipo'}, 'op': 'EQUAL', 'value': {'stringValue': 'marca'}}})
              if m.get('tipo') == 'marca']
    raw = {
        'marcas': marcas,
        'puestos': _run_query(token, 'puestos'),
        'puesto_visits': _run_query(token, 'puesto_visits', _range('arrivalAt', start_ts, end_ts, 'timestampValue')),
        'novedades': _run_query(token, 'novedades', _range('createdAt', start_ts, end_ts, 'timestampValue')),
        # Los tickets abiertos pueden ser viejos: se leen todos (pocos miles, solo 5 campos).
        'reportes_fallas': _run_query(token, 'reportes_fallas'),
        'visitas_tecnico': _run_query(token, 'visitas_tecnico', _range('fecha', since, '9999-12-31', 'stringValue')),
        'aprovisionamientos': _run_query(token, 'aprovisionamientos', _range('fecha', since, '9999-12-31', 'stringValue')),
        'rondas': _run_query(token, 'rondas', _range('iniciadaEn', start_ts, end_ts, 'timestampValue')),
        'revistas_noche': _run_query(token, 'revistas_noche', _range('asignadaAt', start_ts, end_ts, 'timestampValue')),
        'jornadas_noche': _run_query(token, 'jornadas_noche', _range('inicioAt', start_ts, end_ts, 'timestampValue')),
        'jornadas': _run_query(token, 'jornadas', _range('fecha', since, '9999-12-31', 'stringValue')),
        # Abiertas pueden ser viejas: se leen todas (cientos, pocos campos).
        'tareas': _run_query(token, 'tareas'),
        'aprobaciones_cotizacion': _run_query(token, 'aprobaciones_cotizacion'),
        'checkpoint_scans': _run_query(token, 'checkpoint_scans', _range('at', start_ts, end_ts, 'timestampValue')),
        'reportes_novedad_empleado': _run_query(token, 'reportes_novedad_empleado'),
    }
    # reportes_fallas trae todo el histórico para los abiertos; los creados se cuentan desde `since`.
    return raw


# ---------------------------------------------------------------- carga directa y corrida diaria

def _supabase(path, method='GET', body=None, prefer=None):
    url = (os.environ.get('SUPABASE_URL') or os.environ.get('NEXT_PUBLIC_SUPABASE_URL') or '').rstrip('/')
    llave = os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or ''
    if not url or not llave:
        raise SystemExit('Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el ambiente del trabajo.')
    headers = {'apikey': llave, 'Authorization': 'Bearer ' + llave, 'Content-Type': 'application/json'}
    if prefer:
        headers['Prefer'] = prefer
    req = urllib.request.Request(f'{url}/rest/v1/{path}', method=method, headers=headers,
                                 data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(req, timeout=120) as resp:
        texto = resp.read().decode() or 'null'
    return json.loads(texto)


def load(payload):
    """Carga una corrida nueva (la vista siio_operations_metrics_current lee siempre la última)."""
    run = payload['run']
    creada = _supabase('siio_operations_runs', 'POST', [{'source_id': SOURCE_ID, 'extracted_at': run['extracted_at'],
                       'extractor_version': run['extractor_version'], 'client_rule': run['client_rule'], 'summary': run['summary']}],
                       prefer='return=representation')
    run_id = creada[0]['id']
    filas = [{'run_id': run_id, **{k: r[k] for k in ('period_month', 'client_key', 'client_label', 'regional', 'metric', 'value')}} for r in payload['metrics']]
    for i in range(0, len(filas), 500):
        _supabase('siio_operations_metrics', 'POST', filas[i:i + 500], prefer='return=minimal')
    return run_id, len(filas)


# Una vez al día: el trabajo se encadena a uno que corre seguido y sale enseguida si ya cargó en las últimas horas.
HORAS_ENTRE_CORRIDAS = 20


def diaria(since, marca):
    ahora = dt.datetime.now(dt.timezone.utc)
    try:
        ultima = dt.datetime.fromisoformat(open(marca, encoding='utf-8').read().strip())
        if ahora - ultima < dt.timedelta(hours=HORAS_ENTRE_CORRIDAS):
            return 0
    except (OSError, ValueError):
        pass
    raw = extract(since)
    rows, summary = aggregate(raw, ahora)
    rows = [r for r in rows if r['period_month'] >= since]
    summary['desde'] = since
    summary['filas'] = len(rows)
    payload = {'run': {'extracted_at': ahora.isoformat(timespec='seconds'), 'extractor_version': EXTRACTOR_VERSION,
                       'client_rule': CLIENT_RULE, 'summary': summary}, 'metrics': rows}
    run_id, n = load(payload)
    with open(marca, 'w', encoding='utf-8') as fh:
        fh.write(ahora.isoformat(timespec='seconds'))
    semana = {r['metric']: r['value'] for r in rows if r['client_key'] == 'total' and r['regional'] == 'TODAS' and r['metric'].endswith('_7d')}
    print(json.dumps({'corrida': run_id, 'filas': n, 'semana': semana}, ensure_ascii=False))
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    e = sub.add_parser('extract')
    e.add_argument('--since', default='2026-04-01')
    e.add_argument('--out', required=True)
    d = sub.add_parser('diaria', help='extrae y carga si la última carga tiene más de %d horas' % HORAS_ENTRE_CORRIDAS)
    d.add_argument('--since', default=None, help='primer mes (AAAA-MM-01); por defecto, tres meses atrás')
    d.add_argument('--marca', default=os.environ.get('AGT004_MARCA', '/var/lib/agt004-operaciones/ultima'))
    s = sub.add_parser('sql')
    s.add_argument('payload')
    s.add_argument('--out', required=True)
    args = ap.parse_args(argv)

    if args.cmd == 'diaria':
        hoy = dt.date.today()
        mes = hoy.month - 3
        since = args.since or dt.date(hoy.year + (mes - 1) // 12, (mes - 1) % 12 + 1, 1).isoformat()
        return diaria(since, args.marca)
    if args.cmd == 'extract':
        now = dt.datetime.now(dt.timezone.utc)
        raw = extract(args.since)
        rows, summary = aggregate(raw, now)
        rows = [r for r in rows if r['period_month'] >= args.since]
        summary['desde'] = args.since
        summary['filas'] = len(rows)
        payload = {'run': {'extracted_at': now.isoformat(timespec='seconds'), 'extractor_version': EXTRACTOR_VERSION,
                           'client_rule': CLIENT_RULE, 'summary': summary}, 'metrics': rows}
        with open(args.out, 'w', encoding='utf-8') as fh:
            json.dump(payload, fh, ensure_ascii=False, indent=1)
        ara = {r['metric']: r['value'] for r in rows if r['client_key'] == 'ara' and r['regional'] == 'TODAS' and r['period_month'] == now.strftime('%Y-%m-01')}
        print(json.dumps({'resumen': summary, 'ara_mes_actual': ara}, ensure_ascii=False, indent=1))
    else:
        with open(args.payload, encoding='utf-8') as fh:
            payload = json.load(fh)
        with open(args.out, 'w', encoding='utf-8') as fh:
            json.dump({'ref': SUPABASE_REF, 'query': build_load_sql(payload)}, fh, ensure_ascii=False)
        print(f"{len(payload['metrics'])} filas → {args.out}")
    return 0


if __name__ == '__main__':
    sys.exit(main())
