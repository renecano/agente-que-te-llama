import { expect, it } from "vitest";
import { leerICS } from "@/lib/calendario";
import { ejecutar } from "@/lib/acciones";
import { comparar } from "@/lib/experimento";
import { partirFrases } from "@/lib/voz";
import { diaDeEjemplo } from "@/lib/ejemplo";

const ics = [
  "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//prueba//ES",
  "BEGIN:VEVENT", "UID:unico", "DTSTAMP:20261201T000000Z", "DTSTART:20261222T153000Z", "DTEND:20261222T163000Z", "SUMMARY:Junta\\, equipo", "LOCATION:Sala 2", "END:VEVENT",
  "BEGIN:VEVENT", "UID:semanal", "DTSTAMP:20261201T000000Z", "DTSTART:20261201T010000Z", "DTEND:20261201T020000Z", "RRULE:FREQ=WEEKLY", "SUMMARY:Yoga", "END:VEVENT",
  "BEGIN:VEVENT", "UID:cumple", "DTSTAMP:20261201T000000Z", "DTSTART;VALUE=DATE:20261222", "DTEND;VALUE=DATE:20261223", "SUMMARY:Cumpleaños", "END:VEVENT",
  "BEGIN:VEVENT", "UID:cancelado", "DTSTAMP:20261201T000000Z", "DTSTART:20261222T180000Z", "DTEND:20261222T190000Z", "STATUS:CANCELLED", "SUMMARY:No va", "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

it("lee el calendario en hora local, con repeticiones", () => {
  const e = leerICS(ics, "2026-12-22", "America/Mexico_City").sort((a, b) => a.fecha.localeCompare(b.fecha));
  expect(e.map((x) => [x.titulo, x.fecha, x.inicio, x.lugar])).toEqual([
    ["Junta, equipo", "2026-12-22", "09:30", "Sala 2"],
    ["Yoga", "2026-12-28", "19:00", undefined],
  ]);
  const r = ejecutar({ nombre: "", eventos: e, pendientes: [] }, "mover_evento", { id: e[0].id, inicio: "12:00" }, "2026-12-22");
  expect(r.ok).toBe(false);
  expect(r.mensaje).toContain("solo puedo leerlo");
});

it("no acepta acciones desconocidas", () => {
  expect(ejecutar(diaDeEjemplo("2026-12-22"), "toString", {}, "2026-12-22").ok).toBe(false);
});

it("calcula medianas por canal", () => {
  expect(comparar([{ canal: "voz", ms: 10 }, { canal: "voz", ms: 30 }, { canal: "texto", ms: 5 }])).toEqual({
    voz: { n: 2, mediana: 20 }, texto: { n: 1, mediana: 5 },
  });
});

it("parte frases solo cuando ya terminaron", () => {
  expect(partirFrases("Hola. ¿Qué tal? Bien")).toEqual({ listas: ["Hola.", "¿Qué tal?"], resto: " Bien" });
  expect(partirFrases("Son las 5.")).toEqual({ listas: [], resto: "Son las 5." });
});
