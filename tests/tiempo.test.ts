import { describe, expect, it } from "vitest";
import { diaHablado, fechaEn, horaEn, horaHablada, leerDia, leerHora } from "@/lib/tiempo";

describe("leerHora", () => {
  it.each([
    ["mueve la junta a las cinco y media de la tarde", "17:30"],
    ["ponla a las 5", "17:00"],
    ["a las 9", "09:00"],
    ["a las 7 de la mañana", "07:00"],
    ["a la una", "13:00"],
    ["a las 11:45", "11:45"],
    ["a las 17:30", "17:30"],
    ["a las 8 p.m.", "20:00"],
    ["8 pm", "20:00"],
    ["al mediodía", "12:00"],
    ["a las cuatro menos cuarto de la tarde", "15:45"],
    ["a las 12 de la noche", "00:00"],
    ["a las 10 y 20", "10:20"],
    ["compra 3 cafés", null],
    ["a las 25", null],
  ])("%s", (dicho, hora) => {
    expect(leerHora(dicho)?.hora ?? null).toBe(hora);
  });
});

describe("leerDia", () => {
  const martes = "2026-12-22";
  it.each([
    ["qué tengo mañana", "2026-12-23"],
    ["pasado mañana", "2026-12-24"],
    ["a las 8 de la mañana", null],
    ["mañana a las 8 de la mañana", "2026-12-23"],
    ["el viernes", "2026-12-25"],
    ["el martes", "2026-12-29"],
    ["hoy", martes],
  ])("%s", (dicho, fecha) => {
    expect(leerDia(dicho, martes)?.fecha ?? null).toBe(fecha);
  });
});

it("dice las horas como se hablan", () => {
  expect(horaHablada("17:30")).toBe("las cinco y media de la tarde");
  expect(horaHablada("13:00")).toBe("la una de la tarde");
  expect(horaHablada("12:15")).toBe("las doce y cuarto del día");
  expect(horaHablada("08:40")).toBe("las ocho 40 de la mañana");
});

it("usa la fecha de la zona y no la UTC", () => {
  const d = new Date("2026-12-22T03:00:00Z");
  expect(fechaEn("America/Mexico_City", d)).toBe("2026-12-21");
  expect(horaEn("America/Mexico_City", d)).toBe("21:00");
  expect(diaHablado("2026-12-25", "2026-12-22")).toBe("el viernes 25 de diciembre");
});
