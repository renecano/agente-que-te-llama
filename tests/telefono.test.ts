import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import twilio from "twilio";
import { WebSocket, WebSocketServer } from "ws";
import type { AddressInfo } from "node:net";
import { contestar, firmaValida, firmaWsValida } from "@/lib/telefono";
import { crearSesion } from "@/lib/relay";
import { motorDemo } from "@/lib/agente/demo";
import { diaDeEjemplo } from "@/lib/ejemplo";
import type { Telefono } from "@/lib/config";
import type { Estado, Motor } from "@/lib/tipos";

const T: Telefono = { sid: "ACx", token: "secreto", numero: "+525500000001", mio: "+525500000002", url: "https://ejemplo.test", idioma: "es-MX" };

describe("seguridad de las llamadas", () => {
  it("valida la firma de Twilio con la ruta y los datos", () => {
    const ruta = "/api/telefono/voz?tipo=manana";
    const firma = twilio.getExpectedTwilioSignature(T.token, T.url + ruta, { To: T.mio });
    expect(firmaValida(T, firma, ruta, { To: T.mio })).toBe(true);
    expect(firmaValida(T, firma, ruta, { To: "+1" })).toBe(false);
    expect(firmaValida(T, null, ruta, { To: T.mio })).toBe(false);
  });
  it("valida la firma del WebSocket sobre la dirección wss", () => {
    const firma = twilio.getExpectedTwilioSignature(T.token, "wss://ejemplo.test/api/telefono/ws", {});
    expect(firmaWsValida(T, firma)).toBe(true);
    expect(firmaWsValida(T, "otra")).toBe(false);
  });
  it("solo atiende a la persona dueña", () => {
    expect(contestar(T, "entrante", { From: "+1999" })).toContain("<Reject/>");
    expect(contestar(T, "entrante", { From: T.mio })).toContain('url="wss://ejemplo.test/api/telefono/ws"');
  });
  it("no le lee la agenda a un buzón", () => {
    expect(contestar(T, "manana", { To: T.mio, AnsweredBy: "machine_start" })).toContain("<Hangup/>");
    expect(contestar(T, "manana", { To: T.mio, AnsweredBy: "human" })).toContain("<ConversationRelay");
  });
});

function montar(op: { pin?: string; motor?: Motor } = {}) {
  const dichos: { type: string; token?: string; last?: boolean }[] = [];
  const guardados: Estado[] = [];
  const s = crearSesion({ enviar: (d) => dichos.push(JSON.parse(d)) }, {
    motor: op.motor ?? motorDemo, pin: op.pin, zona: "America/Mexico_City", ahora: () => new Date("2026-12-22T13:00:00Z"),
    cargar: async () => ({ estado: diaDeEjemplo("2026-12-22"), avisos: [] }),
    guardar: async (e) => { guardados.push(e); },
  });
  const manda = async (m: object) => { s.recibir(JSON.stringify(m)); await s.quieta(); };
  return { s, manda, dichos, guardados, texto: () => dichos.map((d) => d.token ?? "").join(" ") };
}
const setup = (tipo: string) => ({ type: "setup", customParameters: { tipo } });

describe("sesión de una llamada", () => {
  it("lee el resumen, cambia la agenda, la guarda y cuelga", async () => {
    const c = montar();
    await c.manda(setup("manana"));
    expect(c.texto()).toContain("Buenos días. Hoy es martes 22 de diciembre.");
    await c.manda({ type: "prompt", voicePrompt: "mueve la comida a las cuatro", last: true });
    expect(c.guardados.at(-1)?.eventos.find((e) => e.id === "e3")?.inicio).toBe("16:00");
    await c.manda({ type: "prompt", voicePrompt: "eso es todo, gracias", last: true });
    expect(c.dichos.at(-1)).toEqual({ type: "end" });
  });
  it("ignora transcripciones parciales y mensajes dañados", async () => {
    const c = montar();
    await c.manda(setup("manana"));
    const n = c.dichos.length;
    await c.manda({ type: "prompt", voicePrompt: "mueve la", last: false });
    c.s.recibir("{no es json");
    expect(c.dichos).toHaveLength(n);
  });
  it("pide el PIN a quien marca y no revela nada antes", async () => {
    const c = montar({ pin: "4821" });
    await c.manda(setup("entrante"));
    await c.manda({ type: "prompt", voicePrompt: "qué tengo hoy", last: true });
    expect(c.texto()).toBe("Hola. Teclea tu PIN.");
    for (const digit of "4821") await c.manda({ type: "dtmf", digit });
    expect(c.texto()).toContain("¿Qué necesitas?");
  });
  it("cuelga después de tres PIN equivocados", async () => {
    const c = montar({ pin: "4821" });
    await c.manda(setup("entrante"));
    for (const digit of "111122223333") await c.manda({ type: "dtmf", digit });
    expect(c.dichos.at(-1)).toEqual({ type: "end" });
  });
  it("deja de hablar si la interrumpen, y recuerda hasta dónde se oyó", async () => {
    const historiales: string[][] = [];
    let seguir = () => {};
    const motor: Motor = async function* (p) {
      historiales.push(p.historial.map((t) => t.texto));
      yield { tipo: "texto", texto: "Uno." };
      if (historiales.length === 1) await new Promise<void>((r) => { seguir = r; });
      yield { tipo: "texto", texto: "Dos." };
    };
    const c = montar({ motor });
    await c.manda(setup("manana"));
    c.s.recibir(JSON.stringify({ type: "interrupt", utteranceUntilInterrupt: "Buenos días. Hoy es" }));
    c.s.recibir(JSON.stringify({ type: "prompt", voicePrompt: "hola", last: true }));
    await vi.waitFor(() => expect(historiales).toHaveLength(1));
    c.s.recibir(JSON.stringify({ type: "prompt", voicePrompt: "espera", last: true }));
    seguir();
    await c.s.quieta();
    expect(historiales[0]).toEqual(["Buenos días. Hoy es…"]);
    expect(historiales[1]).toEqual(["Buenos días. Hoy es…", "hola", "Uno."]);
    expect(c.dichos.filter((d) => d.token === "Dos.")).toHaveLength(1);
  });
  it("funciona por un WebSocket de verdad", async () => {
    const wss = new WebSocketServer({ port: 0 });
    wss.on("connection", (ws) => {
      const s = crearSesion({ enviar: (d) => ws.send(d) }, {
        motor: motorDemo, zona: "America/Mexico_City",
        cargar: async () => ({ estado: diaDeEjemplo("2026-12-22"), avisos: [] }), guardar: async () => {},
      });
      ws.on("message", (d) => s.recibir(d.toString()));
    });
    const ws = new WebSocket(`ws://127.0.0.1:${(wss.address() as AddressInfo).port}`);
    const primero = new Promise<string>((r) => ws.once("message", (d) => r(d.toString())));
    ws.once("open", () => ws.send(JSON.stringify(setup("entrante"))));
    expect(JSON.parse(await primero)).toEqual({ type: "text", token: "Hola. ¿Qué necesitas?", last: true });
    ws.close();
    wss.close();
  });
});

describe("rutas", () => {
  beforeEach(() => { vi.unstubAllEnvs(); });
  afterEach(() => { vi.unstubAllEnvs(); });
  const pedir = (auth?: string) => new Request("https://x.test/api/cron/llamada", { headers: auth ? { authorization: auth } : {} });

  it("el cron exige su secreto y no marca si está apagado", async () => {
    const { GET } = await import("@/app/api/cron/llamada/route");
    vi.stubEnv("CRON_SECRET", "");
    expect((await GET(pedir("Bearer "))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "abc");
    expect((await GET(pedir("Bearer mal"))).status).toBe(401);
    const r = await GET(pedir("Bearer abc"));
    expect(await r.json()).toMatchObject({ llamada: false });
  });
  it("la web usa Claude solo con el código correcto", async () => {
    const { webConClaude } = await import("@/lib/config");
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    expect(webConClaude(null)).toBe(false);
    vi.stubEnv("CODIGO_ACCESO", "llave");
    expect(webConClaude("otra")).toBe(false);
    expect(webConClaude("llave")).toBe(true);
  });
  it("rechaza peticiones mal formadas", async () => {
    const { POST } = await import("@/app/api/agente/route");
    const pide = (b: object) => POST(new Request("https://x.test/api/agente", { method: "POST", body: JSON.stringify(b) }));
    const bien = { texto: "¿qué sigue?", estado: diaDeEjemplo("2026-12-22"), historial: [], zona: "Europe/Madrid" };
    expect((await pide({})).status).toBe(400);
    expect((await pide({ ...bien, zona: "Marte/Norte" })).status).toBe(400);
    expect((await pide(bien)).status).toBe(200);
  });
});
