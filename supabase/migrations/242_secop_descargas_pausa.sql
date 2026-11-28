-- 242: pausa compartida de las descargas de SECOP por origen de red.
--
-- El 28-nov-2026 el firewall de SECOP (community.secop.gov.co) respondió 403 a la IP del servidor de tareas tras una
-- ráfaga de descargas, y cada corrida del CRM siguió insistiendo. verticales/licitaciones/secop-descargas-control.js
-- pone las descargas en fila y, ante un 403/429, guarda aquí hasta cuándo no se vuelve a pedir nada desde ese origen.
-- Los trabajos del servidor corren como servicios distintos (usuarios y /tmp separados); la base es lo que comparten.
-- Solo la usa el backend con la llave de servicio: sin políticas y sin permisos para anon/authenticated.

create table if not exists public.psi_secop_download_gate (
  origin text primary key check (length(origin) between 1 and 200),
  paused_until timestamptz,
  last_status integer,
  last_blocked_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.psi_secop_download_gate enable row level security;
revoke all on table public.psi_secop_download_gate from anon, authenticated;

comment on table public.psi_secop_download_gate is
  'Pausa de descargas de documentos SECOP por origen de red (IP del servidor o servicio Cloud Run) tras un 403/429. La escribe y la lee el backend; nunca se esquiva el bloqueo.';
