import { expect, it, vi } from "vitest";
import { crearMotorClaude, type Cliente } from "@/lib/agente/claude";
import { diaDeEjemplo } from "@/lib/ejemplo";
import type { Salida } from "@/lib/tipos";

type Bloque = { type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input: unknown };

/** Un cliente falso que devuelve respuestas preparadas y guarda lo que se le pidió. */
function falso(respuestas: { stop_reason: string; content: Bloque[] }[]) {
  const pedidos: { messages: { role: string; content: unknown }[] }[] = [];
  const stream = vi.fn((p: { messages: { role: string; content: unknown }[] }) => {
    pedidos.push(structuredClone(p));
    const r = respuestas.shift()!;
    return {
      async *[Symbol.asyncIterator]() {
        for (const b of r.content) if (b.type === "text") yield { type: "content_block_delta", delta: { type: "text_delta", text: b.text } };
      },
      finalMessage: async () => r,
    };
  });
  return { cliente: { beta: { messages: { stream } } } as unknown as Cliente, pedidos };
}

async function correr(cliente: Cliente, historial: { de: "persona" | "agente"; texto: string }[] = []) {
  const s: Salida[] = [];
  for await (const x of crearMotorClaude(cliente)({
    texto: "mueve el dentista a las cinco", estado: diaDeEjemplo("2026-12-22"), historial,
    ahora: new Date("2026-12-22T17:00:00Z"), zona: "America/Mexico_City",
  })) s.push(x);
  return s;
}

it("ejecuta la herramienta, devuelve el resultado y sigue", async () => {
  const { cliente, pedidos } = falso([
    { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "mover_evento", input: { id: "e2", inicio: "17:00" } }] },
    { stop_reason: "end_turn", content: [{ type: "text", text: "Listo." }] },
  ]);
  const s = await correr(cliente, [{ de: "agente", texto: "Buenos días." }]);
  const e = s.find((x) => x.tipo === "estado");
  expect(e?.tipo === "estado" && e.estado.eventos.find((x) => x.id === "e2")?.inicio).toBe("17:00");
  expect(s.at(-1)).toEqual({ tipo: "texto", texto: "Listo." });
  expect(pedidos[0].messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
  expect(pedidos[1].messages.at(-1)?.content).toEqual([expect.objectContaining({ type: "tool_result", tool_use_id: "t1", is_error: false })]);
});

it("rechaza datos inválidos del modelo sin tocar la agenda", async () => {
  const { cliente, pedidos } = falso([
    { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "mover_evento", input: { id: "e2", inicio: "5pm" } }] },
    { stop_reason: "end_turn", content: [{ type: "text", text: "¿A qué hora?" }] },
  ]);
  const s = await correr(cliente);
  expect(s.some((x) => x.tipo === "estado")).toBe(false);
  expect(pedidos[1].messages.at(-1)?.content).toEqual([expect.objectContaining({ is_error: true })]);
});

it("no ejecuta herramientas si la respuesta se cortó", async () => {
  const { cliente } = falso([
    { stop_reason: "max_tokens", content: [{ type: "tool_use", id: "t1", name: "cancelar_evento", input: { id: "e2" } }] },
  ]);
  const s = await correr(cliente);
  expect(s.some((x) => x.tipo === "estado")).toBe(false);
  expect(s.at(-1)).toMatchObject({ tipo: "texto", texto: expect.stringContaining("Perdón") });
});

it("no se queda dando vueltas para siempre", async () => {
  const { cliente, pedidos } = falso(Array.from({ length: 20 }, () => ({
    stop_reason: "tool_use", content: [{ type: "tool_use" as const, id: "t", name: "ver_dia", input: { fecha: "2026-12-22" } }],
  })));
  await correr(cliente);
  expect(pedidos).toHaveLength(6);
});
