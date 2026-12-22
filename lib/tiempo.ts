/** Fechas y horas en español, siempre en la zona horaria de la persona. */

export const ZONA_POR_DEFECTO = "America/Mexico_City";

export function fechaEn(zona: string, d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(d);
}

export function horaEn(zona: string, d: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zona, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(d);
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export const aMinutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));

export function deMinutos(m: number): string {
  const t = Math.max(0, Math.min(m, 23 * 60 + 59));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function fechaHablada(fecha: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long",
  }).format(new Date(`${fecha}T12:00:00Z`)).replace(",", "");
}

export function diaHablado(fecha: string, hoy: string): string {
  if (fecha === hoy) return "hoy";
  if (fecha === sumarDias(hoy, 1)) return "mañana";
  return `el ${fechaHablada(fecha)}`;
}

const NUMEROS = ["", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"];

/** "17:30" se dice "las cinco y media de la tarde". */
export function horaHablada(h: string): string {
  const total = aMinutos(h);
  const h24 = Math.floor(total / 60);
  const min = total % 60;
  const h12 = h24 % 12 || 12;
  const minutos =
    min === 0 ? "" : min === 15 ? " y cuarto" : min === 30 ? " y media" : min < 30 ? ` y ${min}` : ` ${min}`;
  const parte =
    h24 < 6 ? "de la madrugada" : h24 < 12 ? "de la mañana" : h24 === 12 ? "del día" : h24 < 19 ? "de la tarde" : "de la noche";
  return `${h12 === 1 ? "la" : "las"} ${NUMEROS[h12]}${minutos} ${parte}`;
}

/** Quita acentos y mayúsculas sin cambiar el largo, para que los índices sigan sirviendo. */
export function plano(s: string): string {
  return s.normalize("NFC").replace(/[\u00c0-\u024f]/g, (c) => c.normalize("NFD")[0]).toLowerCase();
}

const PALABRA_HORA = NUMEROS.slice(1).join("|");
const PARTE = String.raw`(?:\s*(a\.?\s?m\b\.?|p\.?\s?m\b\.?|de la manana|de la tarde|de la noche|de la madrugada|del dia|del mediodia))`;
const CON_ARTICULO = new RegExp(
  String.raw`(?:\b(?:a|para|como a|desde)\s+)?\blas?\s+(\d{1,2}|${PALABRA_HORA})\b(?::(\d{2}))?(?:\s+(y media|y cuarto|menos cuarto|y \d{1,2}|treinta|quince|cuarenta y cinco))?${PARTE}?`,
);
const RELOJ = new RegExp(String.raw`(?:\ba\s+)?\b(\d{1,2}):(\d{2})\b${PARTE}?`);
const SUELTA = new RegExp(String.raw`\b(\d{1,2})${PARTE}`);

export type HoraLeida = { hora: string; desde: number; hasta: number };

export function leerHora(texto: string): HoraLeida | null {
  const t = plano(texto);
  const medio = /\b(?:al|a)\s+(?:mediodia|medio dia)\b/.exec(t);
  if (medio) return { hora: "12:00", desde: medio.index, hasta: medio.index + medio[0].length };

  const m = CON_ARTICULO.exec(t);
  const r = m ? null : RELOJ.exec(t);
  const s = m || r ? null : SUELTA.exec(t);
  const hit = m ?? r ?? s;
  if (!hit) return null;

  let h = /^\d/.test(hit[1]) ? Number(hit[1]) : NUMEROS.indexOf(hit[1]);
  let min = s ? 0 : Number(hit[2] ?? 0);
  const extra = m?.[3];
  if (extra) {
    if (extra === "y media" || extra === "treinta") min = 30;
    else if (extra === "y cuarto" || extra === "quince") min = 15;
    else if (extra === "cuarenta y cinco") min = 45;
    else if (extra === "menos cuarto") { h -= 1; min = 45; }
    else min = Number(extra.slice(2));
  }
  const parte = (m ? m[4] : r ? r[3] : s?.[2])?.replace(/[.\s]/g, "");
  if (parte) {
    const tarde = parte === "pm" || /tarde|noche|dia/.test(parte);
    if (parte === "delanoche" && h === 12) h = 0;
    else if (tarde && h < 12) h += 12;
    if (!tarde && h === 12) h = 0;
  } else if (h >= 1 && h <= 7) {
    // Nadie agenda "a las cinco" pensando en la madrugada.
    h += 12;
  }
  if (h < 0 || h > 23 || min > 59) return null;
  return { hora: deMinutos(h * 60 + min), desde: hit.index, hasta: hit.index + hit[0].length };
}

export type DiaLeido = { fecha: string; desde: number; hasta: number };

export function leerDia(texto: string, hoy: string): DiaLeido | null {
  // "de la mañana" es una parte del día; se tapa con espacios para no leerla como "mañana".
  const t = plano(texto).replace(/\b(?:de|en|por) la manana\b/g, (x) => " ".repeat(x.length));
  const m = /\b(?:para\s+)?(pasado manana|manana|hoy)\b/.exec(t);
  if (m) {
    const n = m[1] === "hoy" ? 0 : m[1] === "manana" ? 1 : 2;
    return { fecha: sumarDias(hoy, n), desde: m.index, hasta: m.index + m[0].length };
  }
  const dias = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
  const d = new RegExp(String.raw`\b(?:(?:para\s+)?el\s+)?(${dias.join("|")})\b`).exec(t);
  if (!d) return null;
  const actual = new Date(`${hoy}T12:00:00Z`).getUTCDay();
  const salto = (dias.indexOf(d[1]) - actual + 7) % 7 || 7;
  return { fecha: sumarDias(hoy, salto), desde: d.index, hasta: d.index + d[0].length };
}
