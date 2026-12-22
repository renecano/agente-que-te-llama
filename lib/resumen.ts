import type { Estado, Evento } from "./tipos";
import { diaHablado, fechaHablada, horaHablada } from "./tiempo";

export function eventosDe(estado: Estado, fecha: string): Evento[] {
  return estado.eventos.filter((e) => e.fecha === fecha).sort((a, b) => a.inicio.localeCompare(b.inicio));
}

export function unir(partes: string[]): string {
  if (partes.length < 2) return partes.join("");
  const ultima = partes[partes.length - 1];
  const y = /^h?i(?![ea])/i.test(ultima) ? "e" : "y";
  return `${partes.slice(0, -1).join(", ")} ${y} ${ultima}`;
}

const decirEvento = (e: Evento) => `A ${horaHablada(e.inicio)}, ${e.titulo}${e.lugar ? `, en ${e.lugar}` : ""}.`;

export function decirDia(estado: Estado, fecha: string, hoy: string): string {
  const eventos = eventosDe(estado, fecha);
  const dia = diaHablado(fecha, hoy);
  if (!eventos.length) return `No tienes nada agendado ${dia}.`;
  const cuantos = eventos.length === 1 ? "un compromiso" : `${eventos.length} compromisos`;
  return [`Tienes ${cuantos} ${dia}.`, ...eventos.map(decirEvento)].join(" ");
}

export function decirPendientes(estado: Estado): string {
  const abiertos = estado.pendientes.filter((p) => !p.hecho);
  if (!abiertos.length) return "No tienes pendientes.";
  const lista = unir(abiertos.map((p) => (p.hora ? `${p.texto}, a ${horaHablada(p.hora)}` : p.texto)));
  return abiertos.length === 1 ? `Te queda un pendiente: ${lista}.` : `Te quedan ${abiertos.length} pendientes: ${lista}.`;
}

/** Eventos de la misma fecha que se enciman. */
export function choques(estado: Estado, fecha: string): [Evento, Evento][] {
  const es = eventosDe(estado, fecha);
  return es.flatMap((a, i) => es.slice(i + 1).filter((b) => b.inicio < a.fin).map((b): [Evento, Evento] => [a, b]));
}

export function resumenDelDia(estado: Estado, hoy: string, hora: string): string {
  const buenas = hora < "12:00" ? "Buenos días" : hora < "19:00" ? "Buenas tardes" : "Buenas noches";
  const encimados = choques(estado, hoy).map(([a, b]) => `Ojo: ${a.titulo} se encima con ${b.titulo}.`);
  return [
    `${buenas}${estado.nombre ? `, ${estado.nombre}` : ""}. Hoy es ${fechaHablada(hoy)}.`,
    decirDia(estado, hoy, hoy),
    ...encimados,
    decirPendientes(estado),
    "¿Quieres mover o anotar algo?",
  ].join(" ");
}

export function saludo(estado: Estado): string {
  return `Hola${estado.nombre ? `, ${estado.nombre}` : ""}. ¿Qué necesitas?`;
}
