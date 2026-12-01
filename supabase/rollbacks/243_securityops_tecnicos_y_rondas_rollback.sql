-- Reversa de 243: borra las cifras nuevas (la extracción diaria las regenera si se vuelve a aplicar la 243) y deja la
-- lista de métricas como la dejó la 227.
begin;

delete from public.siio_operations_metrics where metric in (
  'jornadas_tecnico_7d', 'jornadas_tecnico_tarde_7d', 'tareas_abiertas', 'tareas_vencidas', 'cotizaciones_enviadas',
  'cotizaciones_por_aprobar', 'cotizaciones_por_aprobar_3d', 'cotizaciones_con_cliente', 'cotizaciones_cliente_7d',
  'lecturas_ronda', 'lecturas_ronda_dudosas', 'actas_en_coordinacion', 'actas_en_coordinacion_15d'
);

alter table public.siio_operations_metrics drop constraint if exists siio_operations_metrics_metric_check;
alter table public.siio_operations_metrics add constraint siio_operations_metrics_metric_check check (metric in (
  'puestos_activos', 'visitas_supervisor', 'puestos_visitados', 'novedades', 'tickets_creados', 'tickets_abiertos',
  'tickets_vencidos_5d', 'visitas_tecnico', 'aprovisionamientos_programados', 'aprovisionamientos_cumplidos', 'rondas',
  'novedades_criticas_7d', 'aprovisionamientos_7d', 'aprovisionamientos_no_llego_7d', 'revistas_7d',
  'revistas_canceladas_7d', 'jornadas_noche_7d', 'jornadas_tarde_7d'
));

commit;
