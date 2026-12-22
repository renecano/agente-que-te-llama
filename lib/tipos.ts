import { z } from "zod";

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const esquemaEvento = z.object({
  id: z.string().max(200),
  titulo: z.string().min(1).max(200),
  fecha,
  inicio: hora,
  fin: hora,
  lugar: z.string().max(200).optional(),
  /** Los eventos de "calendario" vienen de un enlace iCal y son de solo lectura. */
  origen: z.enum(["agente", "calendario"]).default("agente"),
});

export const esquemaPendiente = z.object({
  id: z.string().max(200),
  texto: z.string().min(1).max(200),
  hecho: z.boolean(),
  hora: hora.optional(),
});

export const esquemaEstado = z.object({
  nombre: z.string().max(60),
  eventos: z.array(esquemaEvento).max(200),
  pendientes: z.array(esquemaPendiente).max(200),
  /** Evento cuya cancelación espera un "sí" (solo la usa el motor de demostración). */
  porConfirmar: z.string().max(200).optional(),
});

export const esquemaTurno = z.object({
  de: z.enum(["persona", "agente"]),
  texto: z.string().min(1).max(4000),
});

export type Evento = z.infer<typeof esquemaEvento>;
export type Pendiente = z.infer<typeof esquemaPendiente>;
export type Estado = z.infer<typeof esquemaEstado>;
export type Turno = z.infer<typeof esquemaTurno>;

export type Salida =
  | { tipo: "texto"; texto: string }
  | { tipo: "estado"; estado: Estado }
  | { tipo: "colgar" };

export type Peticion = {
  texto: string;
  estado: Estado;
  historial: Turno[];
  ahora: Date;
  zona: string;
  senal?: AbortSignal;
};

export type Motor = (p: Peticion) => AsyncGenerator<Salida>;
