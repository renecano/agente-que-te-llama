import { upgradeWebSocket } from "@vercel/functions";
import { telefono, zona } from "@/lib/config";
import { firmaWsValida } from "@/lib/telefono";
import { cargarEstado, guardarEstado } from "@/lib/almacen";
import { crearMotorClaude } from "@/lib/agente/claude";
import { crearSesion } from "@/lib/relay";

/** La conexión se cierra al llegar a este límite, así que también es la duración máxima de una llamada. */
export const maxDuration = 300;

export async function GET(req: Request) {
  const t = telefono();
  if (!t) return new Response("El teléfono no está configurado", { status: 503 });
  if (!firmaWsValida(t, req.headers.get("x-twilio-signature"))) return new Response("Firma inválida", { status: 403 });

  return upgradeWebSocket((ws) => {
    const sesion = crearSesion(
      { enviar: (d) => { if (ws.readyState === ws.OPEN) ws.send(d); } },
      { motor: crearMotorClaude(), cargar: cargarEstado, guardar: guardarEstado, zona: zona(), pin: t.pin },
    );
    ws.on("message", (d) => sesion.recibir(d.toString()));
    ws.on("close", () => sesion.terminar());
    ws.on("error", () => sesion.terminar());
  });
}
