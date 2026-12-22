import twilio from "twilio";
import type { Telefono } from "./config";

export type TipoLlamada = "manana" | "entrante";

export const rutaVoz = (tipo: TipoLlamada) => `/api/telefono/voz?tipo=${tipo}`;
const RUTA_WS = "/api/telefono/ws";
const urlWs = (t: Telefono) => t.url.replace(/^http/, "ws") + RUTA_WS;

export function firmaValida(t: Telefono, firma: string | null, ruta: string, params: Record<string, string>): boolean {
  return Boolean(firma) && twilio.validateRequest(t.token, firma!, t.url + ruta, params);
}

/** Para el WebSocket, Twilio firma la dirección wss:// tal como aparece en el TwiML. */
export function firmaWsValida(t: Telefono, firma: string | null): boolean {
  return Boolean(firma) && twilio.validateRequest(t.token, firma!, urlWs(t), {});
}

/** Decide qué hacer con una llamada. Solo la persona dueña llega al agente. */
export function contestar(t: Telefono, tipo: TipoLlamada, params: Record<string, string>): string {
  const r = new twilio.twiml.VoiceResponse();
  const otra = tipo === "manana" ? params.To : params.From;
  if (otra !== t.mio) {
    r.reject();
    return r.toString();
  }
  // Si contesta el buzón, colgar: la agenda no debe quedar grabada ahí.
  if (params.AnsweredBy && params.AnsweredBy !== "human" && params.AnsweredBy !== "unknown") {
    r.hangup();
    return r.toString();
  }
  const relay = r.connect().conversationRelay({
    url: urlWs(t),
    language: t.idioma,
    ...(t.voz ? { voice: t.voz } : {}),
    dtmfDetection: true,
    interruptible: "any",
  });
  relay.parameter({ name: "tipo", value: tipo });
  return r.toString();
}

export async function marcar(t: Telefono): Promise<string> {
  const llamada = await twilio(t.sid, t.token).calls.create({
    to: t.mio,
    from: t.numero,
    url: t.url + rutaVoz("manana"),
    method: "POST",
    machineDetection: "Enable",
    timeout: 25,
    timeLimit: 600,
  });
  return llamada.sid;
}
