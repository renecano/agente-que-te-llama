import ical, { type VEvent } from "node-ical";
import type { Evento } from "./tipos";
import { fechaEn, horaEn, sumarDias } from "./tiempo";

/** Convierte un calendario iCal en compromisos de hoy y los próximos días. Omite los de todo el día. */
export function leerICS(ics: string, hoy: string, zona: string, dias = 7): Evento[] {
  const ultimo = sumarDias(hoy, dias);
  // Un día de margen por lado: el filtro final se hace con la fecha local.
  const from = new Date(`${sumarDias(hoy, -1)}T00:00:00Z`);
  const to = new Date(`${sumarDias(ultimo, 1)}T23:59:59Z`);
  const eventos: Evento[] = [];

  for (const c of Object.values(ical.sync.parseICS(ics))) {
    if (!c || c.type !== "VEVENT") continue;
    const base = c as VEvent;
    if (base.status === "CANCELLED") continue;
    for (const v of ical.expandRecurringEvent(base, { from, to })) {
      if (v.isFullDay) continue;
      const inicio = new Date(v.start);
      const fin = new Date(v.end);
      const fecha = fechaEn(zona, inicio);
      if (fecha < hoy || fecha > ultimo) continue;
      const lugar = valor(base.location);
      eventos.push({
        id: `cal-${base.uid}-${inicio.toISOString()}`.slice(0, 200),
        titulo: (valor(v.summary) || "compromiso sin título").slice(0, 200),
        fecha,
        inicio: horaEn(zona, inicio),
        fin: fechaEn(zona, fin) === fecha ? horaEn(zona, fin) : "23:59",
        ...(lugar ? { lugar: lugar.slice(0, 200) } : {}),
        origen: "calendario",
      });
    }
  }
  return eventos;
}

function valor(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (v && typeof v === "object" && "val" in v) return String(v.val).trim();
  return "";
}

export async function traerCalendario(hoy: string, zona: string): Promise<Evento[]> {
  const url = process.env.CALENDARIO_ICS_URL?.trim();
  if (!url) return [];
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`El calendario respondió ${r.status}`);
  return leerICS(await r.text(), hoy, zona);
}
