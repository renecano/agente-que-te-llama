import type { Estado, Motor, Salida } from "../tipos";
import { ejecutar, type NombreAccion } from "../acciones";
import { decirDia, decirPendientes, eventosDe } from "../resumen";
import { fechaEn, horaEn, horaHablada, leerDia, leerHora, plano } from "../tiempo";

/**
 * Motor de demostración: reglas escritas a mano, sin modelo de lenguaje.
 * Entiende un puñado de encargos y lo dice cuando algo se le escapa.
 */

const VACIAS = new Set("a al ante con de del el en es esa ese esta este hoy la las lo los manana me mi mis para por que se su tu un una y ya cita junta compromiso evento pendiente pendientes".split(" "));

const palabras = (s: string) => plano(s).split(/[^a-z0-9]+/).filter((p) => p.length > 1);
const utiles = (s: string) => palabras(s).filter((p) => !VACIAS.has(p));

/** Busca el elemento que comparte más palabras con lo dicho. */
function buscar<T>(lista: T[], texto: (x: T) => string, dicho: string): T | undefined {
  const d = new Set(utiles(dicho));
  let mejor: T | undefined;
  let puntos = 0;
  for (const x of lista) {
    const n = utiles(texto(x)).filter((p) => d.has(p)).length;
    if (n > puntos) { mejor = x; puntos = n; }
  }
  if (mejor) return mejor;
  // "la junta" o "la cita" bastan si solo hay una así.
  const genericas = palabras(dicho).filter((p) => p === "junta" || p === "cita");
  const iguales = lista.filter((x) => genericas.some((g) => palabras(texto(x)).includes(g)));
  return iguales.length === 1 ? iguales[0] : undefined;
}

/** Quita los tramos ya leídos (hora, día) y limpia lo que queda. */
function resto(texto: string, tramos: ({ desde: number; hasta: number } | null)[]): string {
  let r = texto.normalize("NFC");
  for (const t of tramos.filter((x) => x !== null).sort((a, b) => b.desde - a.desde)) {
    r = `${r.slice(0, t.desde)} ${r.slice(t.hasta)}`;
  }
  return r.replace(/\s+/g, " ").replace(/^[\s,.:;]+|[\s,.:;?!]+$/g, "").replace(/\s+(?:a|para|el|de)$/i, "").trim();
}

const PREFIJO_PENDIENTE = /^(?:(?:por favor|oye|tambien|bueno|y|ok)[, ]+)*(?:agregame|agrega|anotame|anota|apuntame|apunta|recuerdame|ponme|pon|anade|necesito)\s+(?:(?:un|otro|el)\s+pendiente\s*(?:de|para|que|:)?\s*)?(?:que\s+(?:tengo que|debo|hay que)\s+)?(?:que\s+)?/;
const PREFIJO_EVENTO = /^(?:(?:por favor|oye|tambien|bueno|y|ok)[, ]+)*(?:agendame|agenda|programame|programa)\s+(?:(?:un|una|el|la)\s+)?/;

export function responder(dicho: string, estado: Estado, ahora: Date, zona: string): Salida[] {
  const texto = dicho.normalize("NFC").trim();
  const t = plano(texto).replace(/[¿¡]/g, " ").trim();
  const hoy = fechaEn(zona, ahora);
  const di = (s: string): Salida => ({ tipo: "texto", texto: s });
  const hacer = (accion: NombreAccion, args: unknown): Salida[] => {
    const r = ejecutar(estado, accion, args, hoy);
    return r.ok ? [{ tipo: "estado", estado: r.estado }, di(r.mensaje)] : [di(r.mensaje)];
  };

  if (estado.porConfirmar) {
    const id = estado.porConfirmar;
    estado = { ...estado, porConfirmar: undefined };
    if (/^(si|claro|dale|confirmo|cancelala|cancelalo|adelante|por favor|correcto)\b/.test(t)) return hacer("cancelar_evento", { id });
    if (/^(no|mejor no|dejalo|dejala)\b/.test(t)) return [{ tipo: "estado", estado }, di("De acuerdo, lo dejo como está.")];
  }

  if (/\b(adios|hasta luego|nos vemos|eso es todo|es todo|seria todo|ya puedes colgar|cuelga|nada mas)\b/.test(t) || /^(no,? )?(muchas )?gracias\W*$/.test(t)) {
    return [{ tipo: "estado", estado }, di("Que tengas buen día. Hasta luego."), { tipo: "colgar" }];
  }

  const hora = leerHora(texto);
  const dia = leerDia(texto, hoy);

  if (/\b(mueve|muevela|muevelo|pasa|pasame|cambia|recorre|reagenda)\b/.test(t)) {
    const e = buscar(estado.eventos, (x) => x.titulo, resto(texto, [hora, dia]));
    if (!e) return [di("No encontré ese compromiso. ¿Cómo se llama?")];
    if (!hora && !dia) return [di(`¿A qué hora muevo ${e.titulo}?`)];
    return hacer("mover_evento", { id: e.id, inicio: hora?.hora ?? e.inicio, ...(dia ? { fecha: dia.fecha } : {}) });
  }

  if (/\b(cancela|cancelame|quita|borra|elimina)\b/.test(t)) {
    const e = buscar(estado.eventos, (x) => x.titulo, texto);
    if (!e) return [di("No encontré ese compromiso. ¿Cómo se llama?")];
    return [{ tipo: "estado", estado: { ...estado, porConfirmar: e.id } }, di(`¿Seguro que cancelo ${e.titulo}, a ${horaHablada(e.inicio)}?`)];
  }

  if (/\b(tacha|marca|completa|termine|ya (?:hice|pague|compre|mande|envie|llame|recogi|quedo|esta))\b/.test(t)) {
    const p = buscar(estado.pendientes.filter((x) => !x.hecho), (x) => x.texto, texto);
    return p ? hacer("completar_pendiente", { id: p.id }) : [di("No encontré ese pendiente en tu lista.")];
  }

  const evento = PREFIJO_EVENTO.exec(t);
  if (evento) {
    if (!hora) return [di("¿A qué hora lo agendo? Dímelo completo, por ejemplo: agenda comida con Ana a las dos.")];
    const inicio = plano(texto).indexOf(t.slice(0, 5));
    const corte = { desde: 0, hasta: Math.max(0, inicio) + evento[0].length };
    const titulo = resto(texto, [corte, hora, dia]);
    if (!titulo) return [di("¿Qué quieres que agende?")];
    return hacer("agendar_evento", { titulo, fecha: dia?.fecha ?? hoy, inicio: hora.hora });
  }

  const pendiente = PREFIJO_PENDIENTE.exec(t);
  if (pendiente) {
    const inicio = plano(texto).indexOf(t.slice(0, 5));
    const corte = { desde: 0, hasta: Math.max(0, inicio) + pendiente[0].length };
    // El día se queda en el texto: los pendientes no tienen fecha propia.
    const que = resto(texto, [corte, hora]);
    if (!que) return [di("¿Qué quieres que anote?")];
    return hacer("agregar_pendiente", { texto: que, ...(hora ? { hora: hora.hora } : {}) });
  }

  if (/\b(pendientes?|tareas?)\b/.test(t)) return [di(decirPendientes(estado))];

  if (/\b(sigue|siguiente|proxim[oa])\b/.test(t)) {
    const e = eventosDe(estado, hoy).find((x) => x.inicio > horaEn(zona, ahora));
    return [di(e ? `Sigue ${e.titulo}, a ${horaHablada(e.inicio)}${e.lugar ? `, en ${e.lugar}` : ""}.` : "Ya no tienes más compromisos hoy.")];
  }

  if (dia || /\b(que tengo|agenda|resumen|mi dia|repite|repiteme|compromisos|citas|juntas)\b/.test(t)) {
    return [di(decirDia(estado, dia?.fecha ?? hoy, hoy))];
  }

  return [di("Eso no lo entendí. Puedo leerte tu agenda, anotar o tachar pendientes, y agendar, mover o cancelar compromisos.")];
}

export const motorDemo: Motor = async function* (p) {
  yield* responder(p.texto, p.estado, p.ahora, p.zona);
};
