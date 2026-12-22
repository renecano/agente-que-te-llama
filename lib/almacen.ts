import { Redis } from "@upstash/redis";
import { esquemaEstado, type Estado } from "./tipos";
import { credencialesRedis, zona } from "./config";
import { traerCalendario } from "./calendario";
import { fechaEn, sumarDias } from "./tiempo";

/** Agenda de la persona dueña del teléfono. La demo web no pasa por aquí: guarda todo en el navegador. */

const CLAVE = "agente:estado";

function redis(): Redis {
  const c = credencialesRedis();
  if (!c) throw new Error("Falta configurar Redis");
  return new Redis(c);
}

export type EstadoCargado = { estado: Estado; avisos: string[] };

export async function cargarEstado(ahora = new Date()): Promise<EstadoCargado> {
  const hoy = fechaEn(zona(), ahora);
  const guardado = esquemaEstado.safeParse(await redis().get(CLAVE));
  const propio: Estado = guardado.success ? guardado.data : { nombre: "", eventos: [], pendientes: [] };
  const avisos: string[] = [];
  const calendario = await traerCalendario(hoy, zona()).catch((e: unknown) => {
    console.error("No se pudo leer el calendario:", e instanceof Error ? e.message : e);
    avisos.push("No pude leer tu calendario, así que puede faltar algo.");
    return [];
  });
  return {
    estado: {
      nombre: process.env.MI_NOMBRE?.trim() || propio.nombre,
      eventos: [...propio.eventos.filter((e) => e.fecha >= sumarDias(hoy, -1)), ...calendario],
      pendientes: propio.pendientes,
    },
    avisos,
  };
}

/** Los eventos del calendario se vuelven a leer cada vez, así que no se guardan. */
export async function guardarEstado(e: Estado): Promise<void> {
  await redis().set(CLAVE, {
    nombre: e.nombre,
    eventos: e.eventos.filter((x) => x.origen !== "calendario"),
    pendientes: e.pendientes.filter((p) => !p.hecho),
  });
}

/** Devuelve true solo la primera vez en el día: Vercel puede disparar dos veces el mismo cron. */
export async function apartarLlamada(fecha: string): Promise<boolean> {
  return (await redis().set(`agente:llamada:${fecha}`, "1", { nx: true, ex: 172_800 })) === "OK";
}

export async function soltarLlamada(fecha: string): Promise<void> {
  await redis().del(`agente:llamada:${fecha}`);
}
