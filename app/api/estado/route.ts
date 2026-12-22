import { faltantesDeTelefono, llamadasActivas, webConClaude } from "@/lib/config";

/** Dice qué está encendido, sin revelar valores ni nombres de variables. */
export function GET(req: Request) {
  const listo = faltantesDeTelefono().length === 0;
  return Response.json(
    { motor: webConClaude(req.headers.get("x-codigo")) ? "claude" : "demo", telefono: listo, llamadas: listo && llamadasActivas() },
    { headers: { "cache-control": "no-store" } },
  );
}
