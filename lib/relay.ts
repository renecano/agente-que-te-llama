import { z } from "zod";
import type { Estado, Motor, Turno } from "./tipos";
import type { EstadoCargado } from "./almacen";
import { iguales } from "./config";
import { resumenDelDia, saludo } from "./resumen";
import { fechaEn, horaEn } from "./tiempo";

/**
 * Una llamada por Twilio ConversationRelay. Twilio convierte la voz en texto y
 * el texto en voz; aquí solo se intercambian mensajes JSON.
 */

const mensaje = z.discriminatedUnion("type", [
  z.object({ type: z.literal("setup"), customParameters: z.record(z.string(), z.string()).optional() }),
  z.object({ type: z.literal("prompt"), voicePrompt: z.string(), last: z.boolean().default(true) }),
  z.object({ type: z.literal("interrupt"), utteranceUntilInterrupt: z.string().default("") }),
  z.object({ type: z.literal("dtmf"), digit: z.string() }),
  z.object({ type: z.literal("error"), description: z.string().default("") }),
]);

export type Conexion = { enviar(datos: string): void };
export type Dependencias = {
  motor: Motor;
  cargar(): Promise<EstadoCargado>;
  guardar(e: Estado): Promise<void>;
  zona: string;
  pin?: string;
  ahora?: () => Date;
};

const MAX_INTENTOS = 3;

export function crearSesion(con: Conexion, dep: Dependencias) {
  const ahora = dep.ahora ?? (() => new Date());
  let estado: Estado | undefined;
  let historial: Turno[] = [];
  let turno: AbortController | undefined;
  let cola: Promise<void> = Promise.resolve();
  let bloqueada = false;
  let digitos = "";
  let intentos = 0;

  const enviar = (m: object) => con.enviar(JSON.stringify(m));
  const decir = (token: string, last = true) => enviar({ type: "text", token, last });
  const anotar = (de: Turno["de"], texto: string) => { if (texto.trim()) historial.push({ de, texto: texto.trim() }); };

  async function empezar(tipo: string) {
    const { estado: e, avisos } = await dep.cargar();
    estado = e;
    const d = ahora();
    const inicio = tipo === "manana" ? resumenDelDia(e, fechaEn(dep.zona, d), horaEn(dep.zona, d)) : saludo(e);
    const texto = [...avisos, inicio].join(" ");
    anotar("agente", texto);
    decir(texto);
  }

  async function atender(texto: string, control: AbortController) {
    if (!estado || control.signal.aborted) return;
    let dicho = "";
    let cuelga = false;
    const previo = historial;
    historial = [...previo, { de: "persona", texto }];
    try {
      for await (const s of dep.motor({ texto, estado, historial: previo, ahora: ahora(), zona: dep.zona, senal: control.signal })) {
        // Un cambio ya hecho se guarda aunque la persona haya interrumpido.
        if (s.tipo === "estado") { estado = s.estado; await dep.guardar(estado); }
        if (control.signal.aborted) break;
        if (s.tipo === "texto") { dicho += s.texto; decir(s.texto, false); }
        if (s.tipo === "colgar") cuelga = true;
      }
    } catch (e) {
      if (!control.signal.aborted) {
        console.error("Falló el turno:", e instanceof Error ? e.message : e);
        const perdon = " Perdón, tuve un problema. ¿Me lo repites?";
        dicho += perdon;
        decir(perdon, false);
      }
    }
    anotar("agente", dicho);
    if (control.signal.aborted) return;
    decir("", true);
    if (cuelga) enviar({ type: "end" });
  }

  function tecla(d: string) {
    if (!bloqueada || !dep.pin) return;
    if (d !== "#") digitos += d;
    if (d !== "#" && digitos.length < dep.pin.length) return;
    const bien = iguales(digitos, dep.pin);
    digitos = "";
    if (bien) {
      bloqueada = false;
      encolar(() => empezar("entrante"));
    } else if (++intentos >= MAX_INTENTOS) {
      decir("Demasiados intentos. Hasta luego.");
      enviar({ type: "end" });
    } else {
      decir("Ese no es. Inténtalo otra vez.");
    }
  }

  function encolar(f: () => Promise<void>) {
    cola = cola.then(f).catch((e: unknown) => {
      console.error("Falló la llamada:", e instanceof Error ? e.message : e);
      decir("Perdón, no pude abrir tu agenda. Intenta más tarde.");
      enviar({ type: "end" });
    });
  }

  return {
    recibir(crudo: string) {
      let json: unknown;
      try { json = JSON.parse(crudo); } catch { return; }
      const leido = mensaje.safeParse(json);
      if (!leido.success) return;
      const m = leido.data;
      switch (m.type) {
        case "setup": {
          const tipo = m.customParameters?.tipo ?? "entrante";
          // El identificador de llamadas se puede falsificar, por eso quien marca teclea su PIN.
          if (tipo !== "manana" && dep.pin) {
            bloqueada = true;
            decir("Hola. Teclea tu PIN.");
          } else encolar(() => empezar(tipo));
          break;
        }
        case "prompt": {
          if (!m.last || bloqueada || !m.voicePrompt.trim()) break;
          turno?.abort();
          const control = (turno = new AbortController());
          encolar(() => atender(m.voicePrompt.trim(), control));
          break;
        }
        case "interrupt": {
          turno?.abort();
          const ultimo = historial.at(-1);
          if (ultimo?.de === "agente" && m.utteranceUntilInterrupt.trim()) {
            historial = [...historial.slice(0, -1), { de: "agente", texto: `${m.utteranceUntilInterrupt.trim()}…` }];
          }
          break;
        }
        case "dtmf": tecla(m.digit); break;
        case "error": console.error("Twilio reportó:", m.description); break;
      }
    },
    terminar() { turno?.abort(); },
    /** Espera a que se vacíe la cola. Lo usan las pruebas. */
    quieta: () => cola,
  };
}
