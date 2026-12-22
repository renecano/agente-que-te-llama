/** La pregunta del experimento: ¿hablar es más rápido que escribir para estos encargos? */
export type Canal = "voz" | "texto";
export type Medicion = { canal: Canal; ms: number };

export function mediana(ns: number[]): number | null {
  if (!ns.length) return null;
  const o = [...ns].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

export function comparar(ms: Medicion[]) {
  const de = (c: Canal) => ms.filter((m) => m.canal === c).map((m) => m.ms);
  return {
    voz: { n: de("voz").length, mediana: mediana(de("voz")) },
    texto: { n: de("texto").length, mediana: mediana(de("texto")) },
  };
}
