/** Voz del navegador: Web Speech API para escuchar y hablar. */

type Alternativa = { transcript: string };
type EventoResultado = { resultIndex: number; results: ArrayLike<ArrayLike<Alternativa> & { isFinal: boolean }> };
type Reconocedor = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: EventoResultado) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; abort(): void;
};
type ConVoz = Window & { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };

const constructor = () => (window as ConVoz).SpeechRecognition ?? (window as ConVoz).webkitSpeechRecognition;
export const puedeEscuchar = () => typeof window !== "undefined" && Boolean(constructor());
export const puedeHablar = () => typeof window !== "undefined" && "speechSynthesis" in window;

export type FinEscucha = { texto: string; empezo: number } | { error: "silencio" | "permiso" | "falla" };

/** Escucha una frase. Devuelve una función para cancelar. */
export function escuchar(parcial: (t: string) => void, fin: (r: FinEscucha) => void): () => void {
  const R = constructor();
  if (!R) { fin({ error: "falla" }); return () => {}; }
  const r = new R();
  r.lang = "es-MX";
  r.interimResults = true;
  r.continuous = false;
  let texto = "";
  let empezo = 0;
  let error: "permiso" | "falla" | undefined;
  let cancelado = false;
  r.onresult = (e) => {
    empezo ||= performance.now();
    texto = Array.from(e.results, (x) => x[0].transcript).join("").trim();
    parcial(texto);
  };
  r.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") error = "permiso";
    else if (e.error !== "no-speech" && e.error !== "aborted") error = "falla";
  };
  r.onend = () => {
    if (cancelado) return;
    fin(texto ? { texto, empezo } : { error: error ?? "silencio" });
  };
  try { r.start(); } catch { fin({ error: "falla" }); }
  return () => { cancelado = true; r.abort(); };
}

export function partirFrases(s: string): { listas: string[]; resto: string } {
  const listas: string[] = [];
  let resto = s;
  for (let m = /^[\s\S]*?[.!?…]+(?=\s)/.exec(resto); m; m = /^[\s\S]*?[.!?…]+(?=\s)/.exec(resto)) {
    if (m[0].trim()) listas.push(m[0].trim());
    resto = resto.slice(m[0].length);
  }
  return { listas, resto };
}

function vozEnEspanol(): SpeechSynthesisVoice | undefined {
  const voces = speechSynthesis.getVoices();
  const lang = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-");
  return voces.find((v) => lang(v) === "es-MX") ?? voces.find((v) => lang(v) === "es-US") ?? voces.find((v) => lang(v).startsWith("es"));
}

/** Va diciendo frases en orden, conforme llegan. Chrome corta los textos largos, por eso va por frases. */
export class Locutor {
  private pendientes = 0;
  private resto = "";
  private cerrado = false;
  private callado = false;
  constructor(private alTerminar: () => void, private muda = !puedeHablar()) {}

  agregar(trozo: string) {
    const { listas, resto } = partirFrases(this.resto + trozo);
    this.resto = resto;
    listas.forEach((f) => this.decir(f));
  }
  cerrar() {
    if (this.resto.trim()) this.decir(this.resto.trim());
    this.resto = "";
    this.cerrado = true;
    this.revisar();
  }
  callar() {
    this.callado = true;
    if (puedeHablar()) speechSynthesis.cancel();
  }
  private decir(frase: string) {
    if (this.muda || this.callado) return;
    const u = new SpeechSynthesisUtterance(frase);
    u.lang = "es-MX";
    const v = vozEnEspanol();
    if (v) u.voice = v;
    this.pendientes++;
    const listo = () => { this.pendientes--; this.revisar(); };
    u.onend = listo;
    u.onerror = listo;
    speechSynthesis.speak(u);
  }
  private revisar() {
    if (this.cerrado && this.pendientes === 0 && !this.callado) { this.callado = true; this.alTerminar(); }
  }
}

/** Timbre hecho con dos tonos. Devuelve una función para callarlo. */
export function timbrar(): () => void {
  let ctx: AudioContext;
  try { ctx = new AudioContext(); } catch { return () => {}; }
  const toque = () => {
    for (const [i, hz] of [659, 784, 659, 784].entries()) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t = ctx.currentTime + i * 0.16;
      o.frequency.value = hz;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.16);
    }
  };
  toque();
  const id = setInterval(toque, 2200);
  return () => { clearInterval(id); void ctx.close(); };
}
