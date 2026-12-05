-- Rollback de la 244: vuelve a exigir radicado, fecha y enlace (función de la 234). Falla si ya hay presentadas sin
-- radicado o sin enlace: hay que completarlas antes (la tabla es append-only).
begin;

alter table public.psi_tender_offer_submissions drop constraint if exists psi_tender_offer_submissions_check;
alter table public.psi_tender_offer_submissions add constraint psi_tender_offer_submissions_check
  check (kind <> 'presentada' or (filing_reference is not null and submitted_at is not null and evidence_url is not null));

create or replace function public.psi_register_tender_offer_submission(p_opportunity_id uuid, p_actor_id uuid, p_payload jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_tender_id uuid; v_status text; v_kind text; v_readiness jsonb := '{}'::jsonb; v_incomplete boolean := false;
  v_row public.psi_tender_offer_submissions%rowtype; v_ref text; v_url text; v_at timestamptz; v_reason text;
begin
  perform public.psi_assert_tender_offer_record_actor(p_actor_id);
  if jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Faltan los datos del registro.' using errcode = '22023'; end if;
  v_kind := p_payload ->> 'kind';
  if v_kind not in ('presentada', 'no_presentada') then raise exception 'Indique si la oferta se presentó o no.' using errcode = '22023'; end if;
  v_ref := nullif(btrim(coalesce(p_payload ->> 'filing_reference', '')), '');
  v_url := nullif(btrim(coalesce(p_payload ->> 'evidence_url', '')), '');
  v_reason := nullif(btrim(coalesce(p_payload ->> 'reason', '')), '');
  begin v_at := nullif(p_payload ->> 'submitted_at', '')::timestamptz;
  exception when others then raise exception 'La fecha y hora de radicación no es válida.' using errcode = '22023'; end;
  if v_kind = 'presentada' then
    if v_ref is null then raise exception 'Falta el número de radicado o RPL.' using errcode = '22023'; end if;
    if v_at is null then raise exception 'Falta la fecha y hora de radicación.' using errcode = '22023'; end if;
    if v_at > now() + interval '1 hour' then raise exception 'La fecha de radicación no puede ser futura.' using errcode = '22023'; end if;
    if v_url is null or v_url !~* '^https://' then raise exception 'Falta el enlace (https) al PDF o a lo radicado.' using errcode = '22023'; end if;
  elsif v_reason is null then
    raise exception 'Diga por qué no se presentó.' using errcode = '22023';
  end if;

  v_tender_id := public.psi_lock_tender_offer_with_go(p_opportunity_id);
  if exists (select 1 from public.psi_tender_offer_submissions where opportunity_id = p_opportunity_id) then
    raise exception 'Esta licitación ya tiene registrado si se presentó.' using errcode = '23505';
  end if;
  select coalesce(tender_offer_status, 'pendiente_decision') into v_status from public.psi_sales_opportunities where id = p_opportunity_id;
  if v_status not in ('en_preparacion', 'lista_para_presentar') then
    raise exception 'La oferta está %, no se puede registrar como presentada.', v_status using errcode = '23514';
  end if;

  -- Lo que faltaba en el expediente, tal como lo dice la compuerta: se guarda, no se aprueba nada.
  if v_kind = 'presentada' and v_status = 'en_preparacion'
     and to_regprocedure('public.psi_evaluate_tender_dossier_readiness(uuid)') is not null then
    v_readiness := coalesce(public.psi_evaluate_tender_dossier_readiness(p_opportunity_id), '{}'::jsonb);
    v_incomplete := coalesce((v_readiness ->> 'ready')::boolean, false) is not true;
  end if;

  insert into public.psi_tender_offer_submissions (opportunity_id, tender_id, kind, filing_reference, submitted_at, evidence_url,
    reason, dossier_incomplete, missing_at_submission, actor_id)
  values (p_opportunity_id, v_tender_id, v_kind, v_ref, v_at, v_url, v_reason, v_incomplete,
    case when v_incomplete then v_readiness else '{}'::jsonb end, p_actor_id)
  returning * into v_row;

  -- Presentada o no, el estado de la oferta lo dice; «no presentada» cierra el proceso (234, Juan 2026-11-25).
  update public.psi_sales_opportunities set tender_offer_status = v_kind where id = p_opportunity_id;
  insert into public.psi_tender_offer_status_transitions (opportunity_id, tender_id, actor_id, from_status, to_status, note)
  values (p_opportunity_id, v_tender_id, p_actor_id, v_status, v_kind,
    left(case when v_kind = 'presentada'
      then 'Radicada: ' || v_ref || case when v_incomplete then ' (expediente incompleto en el CRM)' else '' end
      else 'No se presentó: ' || v_reason end, 2000));
  return to_jsonb(v_row);
end;
$function$;

commit;
