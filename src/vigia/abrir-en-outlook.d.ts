export const EVENTO_CORREO_ENVIADO: string;
export const OUTLOOK_WEB: string;
export const TOPE_WEB: number;
export const TOPE_MAILTO: number;
export function correoDestino(texto: string | null | undefined): string | null;
export function enlaceCorreo(args: { para: string | null | undefined; asunto: string | null | undefined; cuerpo: string; movil?: boolean }): { url: string; destino: string | null; completo: boolean };
export function notaDeCorreoEnviado(args: { asunto: string | null | undefined; cuerpo: string; destino: string | null }): string;
