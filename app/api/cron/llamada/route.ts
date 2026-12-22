import { iguales, llamadasActivas, telefono, zona } from "@/lib/config";
import { marcar } from "@/lib/telefono";
import { apartarLlamada, soltarLlamada } from "@/lib/almacen";
import { fechaEn } from "@/lib/tiempo";

export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET?.trim();
  if (!iguales(req.headers.get("authorization"), secreto && `Bearer ${secreto}`)) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  const t = telefono();
  if (!t || !llamadasActivas()) return Response.json({ llamada: false, motivo: "Las llamadas están apagadas" });

  const hoy = fechaEn(zona(), new Date());
  if (!(await apartarLlamada(hoy))) return Response.json({ llamada: false, motivo: "Ya se llamó hoy" });
  try {
    await marcar(t);
    return Response.json({ llamada: true });
  } catch (e) {
    await soltarLlamada(hoy);
    console.error("No se pudo marcar:", e instanceof Error ? e.message : e);
    return Response.json({ error: "Twilio rechazó la llamada" }, { status: 502 });
  }
}
