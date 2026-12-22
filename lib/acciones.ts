import { z } from "zod";
import type { Estado } from "./tipos";
import { aMinutos, deMinutos, diaHablado, horaHablada } from "./tiempo";
import { decirDia, decirPendientes } from "./resumen";

/** Todo lo que el agente puede hacer. Lo comparten Claude y el motor de demostración. */

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Fecha AAAA-MM-DD");
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe("Hora de 24 horas HH:MM");

export const acciones = {
  ver_dia: {
    descripcion: "Lee los compromisos de una fecha y los pendientes abiertos.",
    entrada: z.object({ fecha }),
  },
  agregar_pendiente: {
    descripcion: "Anota un pendiente. La hora es solo una nota: no programa ninguna llamada.",
    entrada: z.object({ texto: z.string().min(1).max(200), hora: hora.optional() }),
  },
  completar_pendiente: {
    descripcion: "Marca un pendiente como hecho.",
    entrada: z.object({ id: z.string() }),
  },
  agendar_evento: {
    descripcion: "Crea un compromiso. Si no se da la hora de fin, dura una hora.",
    entrada: z.object({
      titulo: z.string().min(1).max(200), fecha, inicio: hora, fin: hora.optional(), lugar: z.string().max(200).optional(),
    }),
  },
  mover_evento: {
    descripcion: "Cambia un compromiso de hora o de día y conserva su duración.",
    entrada: z.object({ id: z.string(), inicio: hora, fecha: fecha.optional() }),
  },
  cancelar_evento: {
    descripcion: "Borra un compromiso. Úsala solo cuando la persona ya confirmó de viva voz que quiere cancelarlo.",
    entrada: z.object({ id: z.string() }),
  },
  colgar: {
    descripcion: "Termina la llamada. Úsala después de despedirte, cuando la persona ya no necesita nada.",
    entrada: z.object({}),
  },
} as const;

export type NombreAccion = keyof typeof acciones;
export type Resultado = { ok: boolean; estado: Estado; mensaje: string; cuelga?: boolean };

const SOLO_LECTURA = "Ese compromiso viene de tu calendario y desde aquí solo puedo leerlo.";

export function ejecutar(estado: Estado, nombre: string, args: unknown, hoy: string, nuevoId = () => crypto.randomUUID()): Resultado {
  const falla = (mensaje: string): Resultado => ({ ok: false, estado, mensaje });
  if (!Object.hasOwn(acciones, nombre)) return falla(`No existe la acción ${nombre}.`);
  const accion = nombre as NombreAccion;
  const leido = acciones[accion].entrada.safeParse(args);
  if (!leido.success) return falla(`Datos inválidos: ${leido.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);

  switch (accion) {
    case "ver_dia": {
      const d = leido.data as z.infer<typeof acciones.ver_dia.entrada>;
      return { ok: true, estado, mensaje: `${decirDia(estado, d.fecha, hoy)} ${decirPendientes(estado)}` };
    }
    case "agregar_pendiente": {
      const d = leido.data as z.infer<typeof acciones.agregar_pendiente.entrada>;
      return {
        ok: true,
        estado: { ...estado, pendientes: [...estado.pendientes, { id: nuevoId(), hecho: false, ...d }] },
        mensaje: `Anoté ${d.texto}${d.hora ? ` para ${horaHablada(d.hora)}` : ""}.`,
      };
    }
    case "completar_pendiente": {
      const d = leido.data as z.infer<typeof acciones.completar_pendiente.entrada>;
      const p = estado.pendientes.find((x) => x.id === d.id);
      if (!p) return falla("No encontré ese pendiente.");
      return {
        ok: true,
        estado: { ...estado, pendientes: estado.pendientes.map((x) => (x.id === p.id ? { ...x, hecho: true } : x)) },
        mensaje: `Listo, taché ${p.texto}.`,
      };
    }
    case "agendar_evento": {
      const d = leido.data as z.infer<typeof acciones.agendar_evento.entrada>;
      const fin = d.fin ?? deMinutos(aMinutos(d.inicio) + 60);
      if (fin <= d.inicio) return falla("La hora de fin tiene que ser después de la de inicio.");
      return {
        ok: true,
        estado: { ...estado, eventos: [...estado.eventos, { ...d, id: nuevoId(), fin, origen: "agente" }] },
        mensaje: `Agendé ${d.titulo} ${diaHablado(d.fecha, hoy)} a ${horaHablada(d.inicio)}.`,
      };
    }
    case "mover_evento": {
      const d = leido.data as z.infer<typeof acciones.mover_evento.entrada>;
      const e = estado.eventos.find((x) => x.id === d.id);
      if (!e) return falla("No encontré ese compromiso.");
      if (e.origen === "calendario") return falla(SOLO_LECTURA);
      const fin = deMinutos(aMinutos(d.inicio) + aMinutos(e.fin) - aMinutos(e.inicio));
      const movido = { ...e, fecha: d.fecha ?? e.fecha, inicio: d.inicio, fin };
      return {
        ok: true,
        estado: { ...estado, eventos: estado.eventos.map((x) => (x.id === e.id ? movido : x)) },
        mensaje: `Listo, ${e.titulo} queda ${movido.fecha === hoy ? "" : `${diaHablado(movido.fecha, hoy)} `}a ${horaHablada(d.inicio)}.`,
      };
    }
    case "cancelar_evento": {
      const d = leido.data as z.infer<typeof acciones.cancelar_evento.entrada>;
      const e = estado.eventos.find((x) => x.id === d.id);
      if (!e) return falla("No encontré ese compromiso.");
      if (e.origen === "calendario") return falla(SOLO_LECTURA);
      return {
        ok: true,
        estado: { ...estado, eventos: estado.eventos.filter((x) => x.id !== e.id) },
        mensaje: `Cancelé ${e.titulo}.`,
      };
    }
    case "colgar":
      return { ok: true, estado, mensaje: "La llamada termina cuando acabes de hablar.", cuelga: true };
  }
}
