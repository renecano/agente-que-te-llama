import { z } from "zod";
import { esquemaEstado, esquemaTurno, type Salida } from "@/lib/tipos";
import { webConClaude } from "@/lib/config";
import { crearMotorClaude } from "@/lib/agente/claude";
import { motorDemo } from "@/lib/agente/demo";

export const maxDuration = 60;

function esZona(z: string): boolean {
  try { new Intl.DateTimeFormat("es", { timeZone: z }); return true; } catch { return false; }
}

const cuerpo = z.object({
  texto: z.string().trim().min(1).max(1000),
  estado: esquemaEstado,
  historial: z.array(esquemaTurno).max(60),
  /** La del navegador: "hoy" tiene que significar lo mismo en los dos lados. */
  zona: z.string().max(60).refine(esZona),
});

export async function POST(req: Request) {
  const leido = cuerpo.safeParse(await req.json().catch(() => null));
  if (!leido.success) return Response.json({ error: "Petición inválida" }, { status: 400 });

  const conClaude = webConClaude(req.headers.get("x-codigo"));
  const motor = conClaude ? crearMotorClaude() : motorDemo;
  const codificador = new TextEncoder();
  const flujo = new ReadableStream({
    async start(c) {
      const manda = (s: Salida) => c.enqueue(codificador.encode(`${JSON.stringify(s)}\n`));
      try {
        for await (const s of motor({ ...leido.data, ahora: new Date(), senal: req.signal })) manda(s);
      } catch (e) {
        if (!req.signal.aborted) {
          console.error("Falló el turno web:", e instanceof Error ? e.message : e);
          manda({ tipo: "texto", texto: "Perdón, tuve un problema para contestar. Inténtalo de nuevo." });
        }
      }
      if (!req.signal.aborted) c.close();
    },
  });
  return new Response(flujo, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-motor": conClaude ? "claude" : "demo" },
  });
}
