import { describe, expect, it } from "vitest";
import { responder } from "@/lib/agente/demo";
import { diaDeEjemplo } from "@/lib/ejemplo";
import { choques, resumenDelDia } from "@/lib/resumen";
import type { Estado, Salida } from "@/lib/tipos";

const HOY = "2026-12-22";
const ahora = new Date("2026-12-22T17:00:00Z"); // 11:00 en México
const decir = (s: string, e: Estado = diaDeEjemplo(HOY)) => {
  const salidas = responder(s, e, ahora, "America/Mexico_City");
  const con = <T extends Salida["tipo"]>(t: T) => salidas.filter((x): x is Extract<Salida, { tipo: T }> => x.tipo === t);
  return { texto: con("texto").map((x) => x.texto).join(" "), estado: con("estado").at(-1)?.estado, cuelga: con("colgar").length > 0 };
};

describe("motor de demostración", () => {
  it("mueve un compromiso y conserva la duración", () => {
    const r = decir("Mueve la comida con Luis a las cuatro y media");
    expect(r.estado?.eventos.find((e) => e.id === "e3")).toMatchObject({ inicio: "16:30", fin: "18:00", fecha: HOY });
    expect(r.texto).toBe("Listo, comida con Luis queda a las cuatro y media de la tarde.");
  });
  it("mueve de día sin tocar la hora", () => {
    expect(decir("pasa el dentista para mañana").estado?.eventos.find((e) => e.id === "e2")).toMatchObject({ fecha: "2026-12-23", inicio: "13:00" });
  });
  it("entiende 'la junta' si solo hay una", () => {
    expect(decir("cambia la junta a las 11").estado?.eventos.find((e) => e.id === "e1")?.inicio).toBe("11:00");
  });
  it.each([
    ["Anota comprar café", "comprar café", undefined],
    ["agrega un pendiente: llamar a mamá", "llamar a mamá", undefined],
    ["Recuérdame llamar al banco a las 5", "llamar al banco", "17:00"],
    ["por favor apunta que tengo que mandar la factura", "mandar la factura", undefined],
    ["¿Me puedes ayudar?", undefined, undefined],
  ])("%s", (dicho, texto, hora) => {
    const p = decir(dicho).estado?.pendientes.at(-1);
    expect(p?.texto).toBe(texto);
    expect(p?.hora).toBe(hora);
  });
  it("tacha pendientes", () => {
    expect(decir("ya pagué la luz").estado?.pendientes[0].hecho).toBe(true);
    expect(decir("ya pagué el agua").estado).toBeUndefined();
  });
  it("agenda con título, día y hora", () => {
    expect(decir("Agenda café con Ana mañana a las 10 de la mañana").estado?.eventos.at(-1)).toMatchObject({
      titulo: "café con Ana", fecha: "2026-12-23", inicio: "10:00", fin: "11:00",
    });
    expect(decir("agenda café con Ana").estado).toBeUndefined();
  });
  it("pide confirmación antes de cancelar", () => {
    const uno = decir("cancela el dentista");
    expect(uno.texto).toContain("¿Seguro");
    expect(uno.estado?.eventos).toHaveLength(5);
    expect(decir("sí", uno.estado).estado?.eventos).toHaveLength(4);
    const no = decir("no, mejor no", uno.estado);
    expect(no.estado?.eventos).toHaveLength(5);
    expect(no.estado?.porConfirmar).toBeUndefined();
  });
  it("contesta preguntas sin cambiar nada", () => {
    expect(decir("¿Qué sigue?").texto).toBe("Sigue dentista, a la una de la tarde, en Metepec.");
    expect(decir("¿qué tengo mañana?").texto).toContain("entrega del proyecto");
    expect(decir("¿cuáles son mis pendientes?").texto).toBe("Te quedan 2 pendientes: pagar la luz y recoger el traje.");
  });
  it("reconoce cuando no entiende", () => {
    const r = decir("cuéntame un chiste");
    expect(r.texto).toContain("no lo entendí");
    expect(r.estado).toBeUndefined();
  });
  it("cuelga al despedirse", () => {
    expect(decir("gracias, eso es todo").cuelga).toBe(true);
    expect(decir("gracias").cuelga).toBe(true);
  });
});

it("el resumen avisa si dos compromisos se enciman", () => {
  const e = diaDeEjemplo(HOY);
  expect(choques(e, HOY).map((p) => p.map((x) => x.id))).toEqual([["e2", "e3"]]);
  expect(resumenDelDia(e, HOY, "07:00")).toMatch(/^Buenos días\. Hoy es martes 22 de diciembre\. Tienes 4 compromisos hoy\..*dentista se encima con comida con Luis/);
});
