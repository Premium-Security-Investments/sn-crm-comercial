-- 243 — Operación de la Torre: técnicos, cotizaciones, calidad de las rondas y actas de trabajador desde SecurityOps
-- (Juan, 2026-12-01: «avancemos en lo que usted propone traer a la Torre desde operaciones»).
--
-- Solo amplía la lista de métricas que acepta siio_operations_metrics. Las cifras las carga la extracción diaria de
-- AGT-004 (scripts/agt004_securityops_operations.py, v4). La pantalla tolera que esta migración no haya corrido: sin
-- estas filas, los recuadros nuevos no aparecen.

begin;

alter table public.siio_operations_metrics drop constraint if exists siio_operations_metrics_metric_check;
alter table public.siio_operations_metrics add constraint siio_operations_metrics_metric_check check (metric in (
  'puestos_activos',
  'visitas_supervisor',
  'puestos_visitados',
  'novedades',
  'tickets_creados',
  'tickets_abiertos',
  'tickets_vencidos_5d',
  'visitas_tecnico',
  'aprovisionamientos_programados',
  'aprovisionamientos_cumplidos',
  'rondas',
  'novedades_criticas_7d',
  'aprovisionamientos_7d',
  'aprovisionamientos_no_llego_7d',
  'revistas_7d',
  'revistas_canceladas_7d',
  'jornadas_noche_7d',
  'jornadas_tarde_7d',
  -- 243
  'jornadas_tecnico_7d',
  'jornadas_tecnico_tarde_7d',
  'tareas_abiertas',
  'tareas_vencidas',
  'cotizaciones_enviadas',
  'cotizaciones_por_aprobar',
  'cotizaciones_por_aprobar_3d',
  'cotizaciones_con_cliente',
  'cotizaciones_cliente_7d',
  'lecturas_ronda',
  'lecturas_ronda_dudosas',
  'actas_en_coordinacion',
  'actas_en_coordinacion_15d'
));

commit;
