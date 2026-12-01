import datetime as dt
import importlib.util
import json
import os
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parents[1] / "scripts" / "agt004_securityops_operations.py"


def load_module():
    spec = importlib.util.spec_from_file_location("agt004_securityops_operations", MODULE_PATH)
    module = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(module)
    return module


ops = load_module()
NOW = dt.datetime(2026, 10, 14, 12, 0, tzinfo=dt.timezone.utc)


def raw_fixture():
    return {
        'puestos': [
            {'_id': 'p1', 'name': 'ARA CHAPINERO', 'zone': 'Zona 1: Coordinador X', 'regional': 'BOGOTA', 'sap': '1001', 'esUnidadMonitoreo': False},
            {'_id': 'p2', 'name': 'ARA TULUA', 'zone': 'Zona 7', 'regional': 'VALLE', 'sap': '2002', 'esUnidadMonitoreo': False},
            {'_id': 'p3', 'name': 'Hitachi  la Estancia', 'zone': 'ZONA4', 'regional': 'BOGOTA', 'sap': '', 'esUnidadMonitoreo': False},
            {'_id': 'p4', 'name': 'CUENTA ALARMA', 'zone': 'Zona 9', 'regional': 'PEREIRA', 'cuenta': '777'},
            {'_id': 'p5', 'name': 'ARA VIEJA', 'zone': 'Zona 1', 'regional': 'BOGOTA', 'status': 'archivado'},
            {'_id': 'p6', 'name': 'PARADERO', 'zone': 'Zona 8', 'regional': 'CALDAS', 'esUnidadMonitoreo': False},
            {'_id': 'p7', 'name': 'CLINICA NORTE', 'zone': 'ZONA4', 'regional': 'BOGOTA', 'esUnidadMonitoreo': False},
        ],
        'marcas': [{'id': 'marca_clinica', 'nombre': 'Clínica Norte', 'activa': True, 'puestos': ['CLINICA NORTE'], 'zonas': []}],
        'puesto_visits': [
            {'puestoId': 'p1', 'arrivalAt': '2026-10-02T10:00:00Z', 'status': 'COMPLETED', 'tipoVisita': 'supervision'},
            {'puestoId': 'p1', 'arrivalAt': '2026-10-05T10:00:00Z', 'status': 'AUTO_CLOSED'},
            {'puestoId': 'p2', 'arrivalAt': '2026-10-06T10:00:00Z', 'status': 'ABANDONED'},
            {'puestoId': 'p2', 'arrivalAt': '2026-10-06T23:00:00Z', 'status': 'COMPLETED', 'tipoVisita': 'aprovisionamiento'},
            {'puestoId': 'p3', 'arrivalAt': '2026-09-20T10:00:00Z', 'status': 'COMPLETED'},
        ],
        'novedades': [
            {'puestoId': 'p1', 'createdAt': '2026-10-03T01:00:00Z', 'status': 'completado'},
            {'puestoId': 'p1', 'createdAt': '2026-10-03T02:00:00Z', 'status': 'borrador'},
            {'puestoId': '', 'createdAt': '2026-10-04T02:00:00Z', 'status': 'completado'},
        ],
        'reportes_fallas': [
            {'puestoId': '', 'sap': '2002', 'createdAt': '2026-10-01T00:00:00Z', 'estado': 'nuevo'},
            {'puestoId': 'p1', 'createdAt': '2026-10-12T00:00:00Z'},
            {'puestoId': 'p1', 'createdAt': '2026-08-01T00:00:00Z', 'estado': 'cerrado'},
            {'puestoId': 'p3', 'createdAt': '2026-07-01T00:00:00Z', 'estado': 'solucionado'},
            {'puestoId': 'p3', 'createdAt': '2026-07-01T00:00:00Z', 'estado': 'respondido', 'respondidoAt': '2026-07-02T00:00:00Z'},
        ],
        'visitas_tecnico': [
            {'puestoId': 'p2', 'fecha': '2026-10-07', 'status': 'COMPLETED'},
            {'puestoId': 'p2', 'fecha': '2026-10-08', 'status': 'ABANDONED'},
        ],
        'aprovisionamientos': [
            {'puestoId': 'p1', 'fecha': '2026-10-02', 'estado': 'descargado'},
            {'puestoId': None, 'sap': '2002', 'fecha': '2026-10-02', 'estado': 'camion_no_llego'},
            {'puestoId': None, 'sap': '9999', 'regional': 'Tolima', 'fecha': '2026-10-03', 'estado': 'puerta_abierta'},
            {'puestoId': 'p1', 'fecha': '2026-10-04', 'estado': 'programado', 'anulado': True},
            {'puestoId': 'p1', 'fecha': '2026-10-14', 'estado': 'programado'},  # hoy: el camión aún no llega
        ],
        'rondas': [{'puestoId': 'p3', 'iniciadaEn': '2026-10-01T03:00:00Z', 'status': 'COMPLETADA'}],
    }


def metric(rows, month, client, regional, name):
    for r in rows:
        if (r['period_month'], r['client_key'], r['regional'], r['metric']) == (month, client, regional, name):
            return r['value']
    return 0


class AggregateTest(unittest.TestCase):
    def setUp(self):
        self.rows, self.summary = ops.aggregate(raw_fixture(), NOW)

    def test_client_rule(self):
        client_of, labels = ops.make_client_of(ops.merge_brands([]))
        self.assertEqual(client_of({'zone': 'Zona 2: Alguien'}), 'ara')
        self.assertEqual(client_of({'zone': 'Zona 7', 'name': 'ARA TULUA'}), 'ara')
        self.assertEqual(client_of({'zone': 'Zona 8', 'name': 'PARADERO'}), 'otros')
        self.assertEqual(client_of({'zone': 'ZONA4', 'name': 'Suzuki 36'}), 'suzuki')
        self.assertEqual(client_of({'zone': 'ZONA4', 'name': 'HITACHI'}), 'otros')  # nombre exacto, como SecurityOps
        # marcaId del puesto gana a la zona; el nombre gana a la zona.
        self.assertEqual(client_of({'zone': 'Zona 1', 'marcaId': 'marca_cide'}), 'cide')
        self.assertEqual(client_of({'zone': 'Zona 1', 'name': 'PAPELES FUNZA'}), 'grandbay')
        self.assertEqual(labels['grandbay'], 'Grandbay · Papeles Nacionales')
        self.assertEqual(client_of({'name': 'REDES MÉDICAS'}), 'redes_medicas')

    def test_client_keys_fit_the_table_check(self):
        import re
        for r in self.rows:
            self.assertRegex(r['client_key'], r'^[a-z0-9_]{1,40}$')
        self.assertEqual(ops.brand_key('marca_Óptica-Ñ 2'), 'optica_n_2')
        self.assertEqual(ops.brand_key('marca_total'), 'marca_total')

    def test_firestore_brands_win_and_inactive_are_ignored(self):
        brands = ops.merge_brands([{'id': 'marca_suzuki', 'nombre': 'Suzuki Motor', 'puestos': ['SUZUKI 99'], 'zonas': []},
                                   {'id': 'marca_x', 'nombre': 'X', 'activa': False, 'puestos': ['PARADERO'], 'zonas': []}])
        client_of, labels = ops.make_client_of(brands)
        self.assertEqual(client_of({'name': 'SUZUKI 99'}), 'suzuki')
        self.assertEqual(client_of({'name': 'SUZUKI 36'}), 'otros')
        self.assertEqual(client_of({'name': 'PARADERO'}), 'otros')
        self.assertEqual(labels['suzuki'], 'Suzuki Motor')

    def test_named_clients_get_own_rows(self):
        oct_ = '2026-10-01'
        self.assertEqual(metric(self.rows, oct_, 'clinica', 'BOGOTA', 'puestos_activos'), 1)
        self.assertEqual(metric(self.rows, oct_, 'hitachi', 'BOGOTA', 'puestos_activos'), 1)
        labels = {r['client_key']: r['client_label'] for r in self.rows}
        self.assertEqual(labels['clinica'], 'Clínica Norte')
        self.assertEqual(labels['hitachi'], 'HITACHI')

    def test_puestos_activos_excludes_alarm_accounts_and_archived(self):
        oct_ = '2026-10-01'
        self.assertEqual(metric(self.rows, oct_, 'ara', 'TODAS', 'puestos_activos'), 2)
        self.assertEqual(metric(self.rows, oct_, 'otros', 'TODAS', 'puestos_activos'), 1)
        self.assertEqual(metric(self.rows, oct_, 'total', 'TODAS', 'puestos_activos'), 5)
        self.assertEqual(metric(self.rows, oct_, 'ara', 'VALLE', 'puestos_activos'), 1)

    def test_supervisor_visits_skip_abandoned_and_provisioning(self):
        oct_ = '2026-10-01'
        self.assertEqual(metric(self.rows, oct_, 'ara', 'TODAS', 'visitas_supervisor'), 2)
        self.assertEqual(metric(self.rows, oct_, 'ara', 'TODAS', 'puestos_visitados'), 1)
        self.assertEqual(metric(self.rows, '2026-09-01', 'hitachi', 'BOGOTA', 'visitas_supervisor'), 1)

    def test_novedades_skip_drafts_and_keep_unlinked(self):
        self.assertEqual(metric(self.rows, '2026-10-01', 'ara', 'TODAS', 'novedades'), 1)
        self.assertEqual(metric(self.rows, '2026-10-01', 'sin_identificar', 'TODAS', 'novedades'), 1)
        self.assertEqual(metric(self.rows, '2026-10-01', 'total', 'TODAS', 'novedades'), 2)

    def test_tickets_open_and_overdue_are_snapshot_of_current_month(self):
        oct_ = '2026-10-01'
        # p2 (por SAP) abierto 13 días; p1 abierto 2 días; p3 'solucionado' sin respuesta, 105 días.
        self.assertEqual(metric(self.rows, oct_, 'ara', 'TODAS', 'tickets_abiertos'), 2)
        self.assertEqual(metric(self.rows, oct_, 'ara', 'TODAS', 'tickets_vencidos_5d'), 1)
        self.assertEqual(metric(self.rows, oct_, 'hitachi', 'TODAS', 'tickets_vencidos_5d'), 1)
        self.assertEqual(metric(self.rows, '2026-08-01', 'ara', 'TODAS', 'tickets_creados'), 1)

    def test_provisioning(self):
        oct_ = '2026-10-01'
        self.assertEqual(metric(self.rows, oct_, 'ara', 'TODAS', 'aprovisionamientos_programados'), 3)
        self.assertEqual(metric(self.rows, oct_, 'ara', 'TODAS', 'aprovisionamientos_cumplidos'), 2)
        self.assertEqual(metric(self.rows, oct_, 'ara', 'TOLIMA', 'aprovisionamientos_programados'), 1)
        self.assertEqual(self.summary['sin_puesto_identificado']['aprovisionamientos'], 1)
        self.assertEqual(self.summary['aprovisionamientos_hasta'], '2026-10-14')

    def test_technician_visits_only_completed(self):
        self.assertEqual(metric(self.rows, '2026-10-01', 'ara', 'VALLE', 'visitas_tecnico'), 1)

    def test_no_personal_fields_requested(self):
        forbidden = {'supervisorName', 'supervisorId', 'guardaName', 'tecnicoName', 'placa', 'gpsLocation',
                     'descripcion', 'capturadoCedula', 'motorizadoNombre', 'images', 'historial', 'uid', 'address', 'position'}
        for collection, fields in ops.FIELDS.items():
            self.assertFalse(forbidden & set(fields), collection)

    def test_rows_never_carry_zone_names(self):
        blob = json.dumps(self.rows)
        self.assertNotIn('Coordinador', blob)
        self.assertNotIn('Zona', blob)


class SqlTest(unittest.TestCase):
    def test_load_sql_is_atomic_and_escaped(self):
        payload = {'run': {'extracted_at': '2026-10-14T12:00:00+00:00', 'extractor_version': 'v', 'client_rule': "regla con 'comilla'", 'summary': {'a': 1}},
                   'metrics': [{'period_month': '2026-10-01', 'client_key': 'ara', 'client_label': "ARA d'X", 'regional': 'TODAS', 'metric': 'novedades', 'value': 3}]}
        sql = ops.build_load_sql(payload)
        self.assertTrue(sql.startswith('BEGIN;'))
        self.assertIn('COMMIT;', sql)
        self.assertIn("'regla con ''comilla'''", sql)
        self.assertIn("'ARA d''X'", sql)
        self.assertIn("'SRC-OPS-SECURITYOPS'", sql)



class SemanaTest(unittest.TestCase):
    """«¿Qué falló?» de la pestaña Operación: los últimos 7 días completos de Bogotá (2026-11-17)."""

    def setUp(self):
        raw = raw_fixture()
        raw['novedades'] += [
            {'puestoId': 'p1', 'createdAt': '2026-10-10T15:00:00Z', 'status': 'completado', 'prioridad': 'critica'},
            {'puestoId': 'p1', 'createdAt': '2026-10-11T15:00:00Z', 'status': 'completado', 'prioridad': 'media'},
            {'puestoId': 'p1', 'createdAt': '2026-10-14T04:00:00Z', 'status': 'completado', 'prioridad': 'alta'},  # 13-oct en Bogotá
            {'puestoId': 'p1', 'createdAt': '2026-10-01T15:00:00Z', 'status': 'completado', 'prioridad': 'critica'},  # fuera de la semana
        ]
        raw['aprovisionamientos'] += [
            {'puestoId': 'p1', 'fecha': '2026-10-10', 'estado': 'camion_no_llego'},
            {'puestoId': 'p1', 'fecha': '2026-10-12', 'estado': 'descargado'},
        ]
        raw['revistas_noche'] = [
            {'puestoId': 'p1', 'asignadaAt': '2026-10-12T03:00:00Z', 'estado': 'hecha'},
            {'puestoId': 'p1', 'asignadaAt': '2026-10-12T04:00:00Z', 'estado': 'cancelada'},
        ]
        raw['jornadas_noche'] = [
            {'regional': 'BOGOTA', 'inicioAt': '2026-10-12T02:10:00Z', 'minutosTarde': 10},
            {'regional': 'BOGOTA', 'inicioAt': '2026-10-13T02:00:00Z', 'minutosTarde': 0},
        ]
        self.rows, _ = ops.aggregate(raw, NOW)

    def test_semana_cuenta_los_ultimos_siete_dias_completos(self):
        mes = '2026-10-01'
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'novedades_criticas_7d'), 2)
        self.assertEqual(metric(self.rows, mes, 'ara', 'TODAS', 'novedades_criticas_7d'), 2)
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'aprovisionamientos_7d'), 2)
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'aprovisionamientos_no_llego_7d'), 1)
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'revistas_7d'), 2)
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'revistas_canceladas_7d'), 1)
        self.assertEqual(metric(self.rows, mes, 'total', 'BOGOTA', 'jornadas_noche_7d'), 2)
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'jornadas_tarde_7d'), 1)

    def test_las_metricas_nuevas_estan_en_la_migracion(self):
        sql = open(os.path.join(os.path.dirname(__file__), '..', 'supabase', 'migrations', '243_securityops_tecnicos_y_rondas.sql'), encoding='utf-8').read()
        for r in self.rows:
            self.assertIn(f"'{r['metric']}'", sql)


class TecnicosYRondasTest(unittest.TestCase):
    """Técnicos, cotizaciones, calidad de rondas y actas de trabajador (2026-12-01)."""

    def setUp(self):
        raw = raw_fixture()
        raw['jornadas'] = [
            {'fecha': '2026-10-10', 'tardanza': True},
            {'fecha': '2026-10-11', 'tardanza': False},
            {'fecha': '2026-10-13', 'tardanza': True},
            {'fecha': '2026-10-14', 'tardanza': True},   # hoy: el día no ha terminado
            {'fecha': '2026-10-01', 'tardanza': True},   # fuera de la semana
        ]
        raw['tareas'] = [
            {'puestoId': 'p1', 'estado': 'pendiente', 'fechaLimite': '2026-10-10'},
            {'puestoId': 'p1', 'estado': 'en_progreso', 'fechaLimite': '2026-10-20'},
            {'puestoId': 'p2', 'estado': 'pendiente', 'fechaLimite': None},
            {'puestoId': 'p1', 'estado': 'completada', 'fechaLimite': '2026-10-01'},
        ]
        raw['aprobaciones_cotizacion'] = [
            {'sap': '1001', 'estado': 'pendiente', 'enviadaAt': '2026-10-09T12:00:00Z'},             # 5 días
            {'sap': '1001', 'estado': 'pendiente', 'enviadaAt': '2026-10-13T12:00:00Z'},             # 1 día
            {'sap': '2002', 'estado': 'aprobada', 'enviadaAt': '2026-10-01T12:00:00Z', 'enviadaClienteAt': '2026-10-02T12:00:00Z'},
            {'sap': '2002', 'estado': 'aprobada', 'enviadaAt': '2026-10-10T12:00:00Z', 'enviadaClienteAt': '2026-10-12T12:00:00Z'},
            {'sap': '2002', 'estado': 'aprobada', 'enviadaAt': '2026-10-01T12:00:00Z', 'enviadaClienteAt': '2026-10-02T12:00:00Z',
             'respuestaCliente': 'aprobada', 'respuestaClienteAt': '2026-10-03T12:00:00Z'},
            {'sap': '1001', 'estado': 'aprobada', 'enviadaAt': '2026-10-05T12:00:00Z'},             # aprobada, sin enviar al cliente
            {'sap': '1001', 'estado': 'rechazada', 'enviadaAt': '2026-09-05T12:00:00Z'},
            {'sap': '', 'puestoName': 'hitachi la estancia', 'estado': 'pendiente', 'enviadaAt': '2026-10-13T12:00:00Z'},  # sin SAP: por nombre
        ]
        raw['checkpoint_scans'] = [
            {'puestoId': 'p1', 'at': '2026-10-05T10:00:00Z', 'alerta': False},
            {'puestoId': 'p1', 'at': '2026-10-05T10:05:00Z', 'alerta': True, 'sinGps': True},
            {'puestoId': 'p1', 'at': '2026-10-01T03:00:00Z', 'fueraDeRango': True},  # 30-sep en Bogotá
        ]
        raw['reportes_novedad_empleado'] = [
            {'regional': 'BOGOTA', 'fecha': '2026-09-20', 'flujo': 'pendiente_coordinacion'},
            {'regional': 'BOGOTA', 'fecha': '2026-10-10', 'flujo': 'pendiente_coordinacion'},
            {'regional': 'BOGOTA', 'fecha': '2026-09-01', 'flujo': 'en_rrhh'},
        ]
        self.rows, _ = ops.aggregate(raw, NOW)

    def test_puntualidad_de_tecnicos_en_la_semana(self):
        self.assertEqual(metric(self.rows, '2026-10-01', 'total', 'TODAS', 'jornadas_tecnico_7d'), 3)
        self.assertEqual(metric(self.rows, '2026-10-01', 'total', 'TODAS', 'jornadas_tecnico_tarde_7d'), 2)

    def test_tareas_abiertas_y_vencidas_a_hoy(self):
        self.assertEqual(metric(self.rows, '2026-10-01', 'total', 'TODAS', 'tareas_abiertas'), 3)
        self.assertEqual(metric(self.rows, '2026-10-01', 'total', 'TODAS', 'tareas_vencidas'), 1)
        self.assertEqual(metric(self.rows, '2026-10-01', 'ara', 'BOGOTA', 'tareas_vencidas'), 1)

    def test_cotizaciones_quietas(self):
        mes = '2026-10-01'
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'cotizaciones_enviadas'), 7)
        self.assertEqual(metric(self.rows, mes, 'hitachi', 'BOGOTA', 'cotizaciones_por_aprobar'), 1)
        self.assertEqual(metric(self.rows, '2026-09-01', 'total', 'TODAS', 'cotizaciones_enviadas'), 1)
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'cotizaciones_por_aprobar'), 3)
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'cotizaciones_por_aprobar_3d'), 1)
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'cotizaciones_con_cliente'), 2)
        self.assertEqual(metric(self.rows, mes, 'total', 'TODAS', 'cotizaciones_cliente_7d'), 1)
        self.assertEqual(metric(self.rows, mes, 'ara', 'VALLE', 'cotizaciones_cliente_7d'), 1)

    def test_lecturas_de_ronda_dudosas_por_mes_de_bogota(self):
        self.assertEqual(metric(self.rows, '2026-10-01', 'ara', 'BOGOTA', 'lecturas_ronda'), 2)
        self.assertEqual(metric(self.rows, '2026-10-01', 'ara', 'BOGOTA', 'lecturas_ronda_dudosas'), 1)
        self.assertEqual(metric(self.rows, '2026-09-01', 'ara', 'BOGOTA', 'lecturas_ronda_dudosas'), 1)

    def test_actas_en_coordinacion(self):
        self.assertEqual(metric(self.rows, '2026-10-01', 'total', 'TODAS', 'actas_en_coordinacion'), 2)
        self.assertEqual(metric(self.rows, '2026-10-01', 'total', 'TODAS', 'actas_en_coordinacion_15d'), 1)
        self.assertEqual(metric(self.rows, '2026-10-01', 'total', 'BOGOTA', 'actas_en_coordinacion_15d'), 1)

    def test_todas_las_metricas_estan_en_la_migracion(self):
        sql = open(os.path.join(os.path.dirname(__file__), '..', 'supabase', 'migrations', '243_securityops_tecnicos_y_rondas.sql'), encoding='utf-8').read()
        for r in self.rows:
            self.assertIn(f"'{r['metric']}'", sql)


class DiariaTest(unittest.TestCase):
    def test_no_vuelve_a_extraer_antes_de_veinte_horas(self):
        import tempfile
        with tempfile.NamedTemporaryFile('w', delete=False) as fh:
            fh.write(dt.datetime.now(dt.timezone.utc).isoformat())
        llamado = []
        original = ops.extract
        ops.extract = lambda since: llamado.append(since) or {}
        try:
            self.assertEqual(ops.diaria('2026-08-01', fh.name), 0)
        finally:
            ops.extract = original
            os.unlink(fh.name)
        self.assertEqual(llamado, [], 'con una carga reciente no toca SecurityOps')


if __name__ == '__main__':
    unittest.main()
