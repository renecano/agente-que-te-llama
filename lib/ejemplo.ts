import type { Estado } from "./tipos";
import { sumarDias } from "./tiempo";

/** Un día inventado para la demo. Dos compromisos se enciman a propósito. */
export function diaDeEjemplo(hoy: string): Estado {
  const manana = sumarDias(hoy, 1);
  return {
    nombre: "",
    eventos: [
      { id: "e1", titulo: "junta de avances con Mariana", fecha: hoy, inicio: "09:30", fin: "10:30", origen: "agente" },
      { id: "e2", titulo: "dentista", fecha: hoy, inicio: "13:00", fin: "14:00", lugar: "Metepec", origen: "agente" },
      { id: "e3", titulo: "comida con Luis", fecha: hoy, inicio: "13:30", fin: "15:00", origen: "agente" },
      { id: "e4", titulo: "entrenamiento", fecha: hoy, inicio: "19:00", fin: "20:00", origen: "agente" },
      { id: "e5", titulo: "entrega del proyecto", fecha: manana, inicio: "11:00", fin: "12:00", origen: "agente" },
    ],
    pendientes: [
      { id: "p1", texto: "pagar la luz", hecho: false },
      { id: "p2", texto: "recoger el traje", hecho: false },
    ],
  };
}
