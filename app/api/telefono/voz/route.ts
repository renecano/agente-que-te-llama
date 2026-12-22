import { telefono } from "@/lib/config";
import { contestar, firmaValida, rutaVoz } from "@/lib/telefono";

export async function POST(req: Request) {
  const t = telefono();
  if (!t) return new Response("El teléfono no está configurado", { status: 503 });
  const tipo = new URL(req.url).searchParams.get("tipo") === "manana" ? "manana" : "entrante";
  const params = Object.fromEntries([...(await req.formData())].map(([k, v]) => [k, String(v)]));
  if (!firmaValida(t, req.headers.get("x-twilio-signature"), rutaVoz(tipo), params)) {
    return new Response("Firma inválida", { status: 403 });
  }
  return new Response(contestar(t, tipo, params), { headers: { "content-type": "text/xml; charset=utf-8" } });
}
