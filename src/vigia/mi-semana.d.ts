export type PlazoLicitacion = { key: string; opportunity_id: string | null; proceso: string; tipo: 'accion' | 'entidad'; actividad: string | null; texto: string; value: string; day: string; tiene_hora: boolean; por_confirmar: boolean; hecho: boolean };
export type CitaOutlook = { id: string; titulo: string; inicio: string; fin: string; todoElDia?: boolean; detalle?: string };
export type EventoSemana = { id: string; tipo: 'gestion' | 'contrato' | 'outlook' | 'licitacion' | 'entidad'; titulo: string; detalle: string; href: string | null; inicio: number | null; fin: number | null; vencida: boolean; hecho?: boolean; col?: number; cols?: number };
export type DiaSemana = { dia: string; esHoy: boolean; pasado: boolean; eventos: EventoSemana[]; todoElDia: EventoSemana[] };
export type Semana = { lunes: string; domingo: string; hoy: string; dias: DiaSemana[]; desde: number; hasta: number; vencidasAntes: number; total: number; plazos: number };
export const HORA_INICIO: number;
export const HORA_FIN: number;
export function bogotaMinutes(value: Date | string): number | null;
export function lunesDe(day: string): string;
export function armarSemana(
  oportunidades: { id: string; company_name: string; stage_name?: string | null; next_action_at: string | null }[],
  opciones?: { now?: Date; lunes?: string; contratos?: { id: string; cliente: string; fecha_fin: string; href?: string }[]; outlook?: CitaOutlook[]; licitaciones?: PlazoLicitacion[] },
): Semana;
