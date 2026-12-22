"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { esquemaEstado, type Estado, type Salida, type Turno } from "@/lib/tipos";
import { diaDeEjemplo } from "@/lib/ejemplo";
import { resumenDelDia, saludo } from "@/lib/resumen";
import { fechaEn, horaEn } from "@/lib/tiempo";
import { escuchar, Locutor, puedeEscuchar, timbrar } from "@/lib/voz";
import type { Canal, Medicion } from "@/lib/experimento";
import { Agenda } from "./Agenda";
import { Comparacion } from "./Comparacion";

type Fase = "reposo" | "espera" | "timbrando" | "hablando" | "escuchando" | "pausa" | "pensando";
type Guardado = { fecha: string; estado: Estado; mediciones: Medicion[] };

const CLAVE = "agente-que-te-llama";
const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
const SUGERENCIAS = ["¿Qué sigue?", "Mueve la comida con Luis a las tres", "Anota comprar café", "Ya pagué la luz"];

const ROTULO: Record<Fase, string> = {
  reposo: "Sin llamada",
  espera: "Te llamo en unos segundos",
  timbrando: "Te está llamando",
  hablando: "Hablando",
  escuchando: "Te escucho",
  pausa: "Micrófono en pausa",
  pensando: "Un momento",
};

export function Llamada() {
  const [fase, setFase] = useState<Fase>("reposo");
  const [estado, setEstado] = useState<Estado | null>(null);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [oyendo, setOyendo] = useState("");
  const [escrito, setEscrito] = useState("");
  const [aviso, setAviso] = useState("");
  const [mediciones, setMediciones] = useState<Medicion[]>([]);
  const [motor, setMotor] = useState<"claude" | "demo">("demo");
  const [reloj, setReloj] = useState("");
  const [hoy, setHoy] = useState("");

  // Los manejadores de voz viven más que un render, así que leen de aquí.
  const vivo = useRef({ estado: null as Estado | null, turnos: [] as Turno[], enLlamada: false, silencios: 0, conVoz: false });
  const cancelarEscucha = useRef<() => void>(() => {});
  const callarTimbre = useRef<() => void>(() => {});
  const locutor = useRef<Locutor | null>(null);
  const peticion = useRef<AbortController | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const empezoAEscribir = useRef(0);
  const codigo = useRef<string | null>(null);
  const finCharla = useRef<HTMLDivElement>(null);

  const ponerEstado = useCallback((e: Estado) => { vivo.current.estado = e; setEstado(e); }, []);
  const ponerTurnos = useCallback((t: Turno[]) => { vivo.current.turnos = t; setTurnos(t); }, []);

  useEffect(() => {
    const dia = fechaEn(zona, new Date());
    setHoy(dia);
    let inicial = diaDeEjemplo(dia);
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as Guardado | null;
      const leido = esquemaEstado.safeParse(g?.estado);
      // La agenda de ejemplo vive un día; al siguiente se empieza de nuevo.
      if (g?.fecha === dia && leido.success) inicial = leido.data;
      if (Array.isArray(g?.mediciones)) setMediciones(g.mediciones);
    } catch { /* almacenamiento dañado o bloqueado: se usa el ejemplo */ }
    ponerEstado(inicial);

    // El código va en el fragmento (#codigo=…) para que no llegue a los registros del servidor.
    codigo.current = new URLSearchParams(location.hash.slice(1)).get("codigo");
    fetch("/api/estado", { headers: codigo.current ? { "x-codigo": codigo.current } : {} })
      .then((r) => r.json())
      .then((r: { motor: "claude" | "demo" }) => setMotor(r.motor))
      .catch(() => {});

    const tic = () => setReloj(horaEn(zona, new Date()));
    tic();
    const id = setInterval(tic, 1000);
    return () => {
      clearInterval(id);
      clearTimeout(espera.current);
      vivo.current.enLlamada = false;
      cancelarEscucha.current();
      callarTimbre.current();
      locutor.current?.callar();
      peticion.current?.abort();
    };
  }, [ponerEstado]);

  useEffect(() => {
    if (!estado || !hoy) return;
    try { localStorage.setItem(CLAVE, JSON.stringify({ fecha: hoy, estado, mediciones } satisfies Guardado)); } catch { /* sin almacenamiento */ }
  }, [estado, mediciones, hoy]);

  useEffect(() => { finCharla.current?.scrollIntoView({ block: "nearest" }); }, [turnos, oyendo]);

  const colgar = useCallback(() => {
    vivo.current.enLlamada = false;
    clearTimeout(espera.current);
    callarTimbre.current();
    cancelarEscucha.current();
    locutor.current?.callar();
    peticion.current?.abort();
    setOyendo("");
    setFase("reposo");
  }, []);

  const oir = useCallback(() => {
    if (!vivo.current.enLlamada) return;
    if (!vivo.current.conVoz) { setFase("pausa"); return; }
    setFase("escuchando");
    setOyendo("");
    cancelarEscucha.current = escuchar(setOyendo, (r) => {
      setOyendo("");
      if ("texto" in r) { vivo.current.silencios = 0; void pedir(r.texto, "voz", r.empezo); return; }
      if (r.error === "silencio" && ++vivo.current.silencios < 3) { oir(); return; }
      if (r.error === "permiso") {
        vivo.current.conVoz = false;
        setAviso("El navegador no dio permiso para usar el micrófono. Puedes seguir por escrito.");
      } else if (r.error === "falla") {
        setAviso("El navegador no pudo transcribir tu voz. Puedes seguir por escrito o reintentar.");
      }
      vivo.current.silencios = 0;
      setFase("pausa");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pedir = useCallback(async (texto: string, canal: Canal, empezo: number) => {
    const antes = vivo.current.estado;
    if (!antes || !texto.trim()) return;
    cancelarEscucha.current();
    locutor.current?.callar();
    peticion.current?.abort();
    const control = (peticion.current = new AbortController());
    const historial = vivo.current.turnos.slice(-60);
    const base: Turno[] = [...vivo.current.turnos, { de: "persona", texto }];
    ponerTurnos(base);
    setFase("pensando");
    setAviso("");

    let dicho = "";
    let cuelga = false;
    const voz = new Locutor(() => {
      if (cuelga) colgar();
      else oir();
    });
    locutor.current = voz;
    const recibir = (s: Salida) => {
      if (s.tipo === "texto") {
        dicho += s.texto;
        if (dicho.trim()) { ponerTurnos([...base, { de: "agente", texto: dicho.trim() }]); setFase("hablando"); }
        voz.agregar(s.texto);
      } else if (s.tipo === "estado") ponerEstado(s.estado);
      else cuelga = true;
    };

    try {
      const r = await fetch("/api/agente", {
        method: "POST",
        headers: { "content-type": "application/json", ...(codigo.current ? { "x-codigo": codigo.current } : {}) },
        body: JSON.stringify({ texto: texto.slice(0, 1000), estado: antes, historial, zona }),
        signal: control.signal,
      });
      if (!r.ok || !r.body) throw new Error(`respondió ${r.status}`);
      const lector = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let bufer = "";
      for (;;) {
        const { value, done } = await lector.read();
        if (done) break;
        bufer += value;
        const lineas = bufer.split("\n");
        bufer = lineas.pop() ?? "";
        for (const l of lineas) if (l) recibir(JSON.parse(l) as Salida);
      }
      const ahora = vivo.current.estado;
      const cambio = ahora && (JSON.stringify(ahora.eventos) !== JSON.stringify(antes.eventos) || JSON.stringify(ahora.pendientes) !== JSON.stringify(antes.pendientes));
      if (cambio) setMediciones((m) => [...m, { canal, ms: Math.round(performance.now() - empezo) }].slice(-200));
    } catch {
      if (control.signal.aborted) return;
      setAviso("Se cortó la conexión con el agente. Vuelve a decirlo.");
    }
    voz.cerrar();
  }, [colgar, oir, ponerEstado, ponerTurnos]);

  function contestar(tipo: "agente" | "persona") {
    const e = vivo.current.estado;
    if (!e) return;
    callarTimbre.current();
    clearTimeout(espera.current);
    const ahora = new Date();
    const texto = tipo === "agente" ? resumenDelDia(e, fechaEn(zona, ahora), horaEn(zona, ahora)) : saludo(e);
    Object.assign(vivo.current, { enLlamada: true, silencios: 0, conVoz: puedeEscuchar() });
    setAviso(puedeEscuchar() ? "" : "Este navegador no transcribe voz. Te hablo y tú me escribes; con Chrome o Edge también puedes hablar.");
    ponerTurnos([{ de: "agente", texto }]);
    setFase("hablando");
    const voz = new Locutor(oir);
    locutor.current = voz;
    voz.agregar(texto);
    voz.cerrar();
  }

  function pedirLlamada() {
    setAviso("");
    ponerTurnos([]);
    setFase("espera");
    espera.current = setTimeout(() => {
      setFase("timbrando");
      callarTimbre.current = timbrar();
    }, 4000);
  }

  function interrumpir() {
    locutor.current?.callar();
    vivo.current.silencios = 0;
    setAviso("");
    oir();
  }

  function enviarEscrito(texto: string, empezo: number) {
    setEscrito("");
    empezoAEscribir.current = 0;
    void pedir(texto.trim(), "texto", empezo);
  }

  const enLlamada = ["hablando", "escuchando", "pausa", "pensando"].includes(fase);

  return (
    <main>
      <section className="telefono" data-fase={fase} aria-label="Teléfono">
        <div className="cielo" aria-hidden="true"><i className="sol" /></div>
        <header>
          <p className="hora">{reloj || "--:--"}</p>
          <p className="rotulo" role="status">{ROTULO[fase]}</p>
        </header>

        {!enLlamada && (
          <div className="portada">
            <h1>El agente que te llama</h1>
            <p>Te marca con el resumen de tu día. Tú le contestas hablando y él mueve la agenda.</p>
          </div>
        )}

        {enLlamada && (
          <div className="charla" aria-live="polite" tabIndex={0} aria-label="Conversación">
            {turnos.map((t, i) => <p key={i} className={t.de}>{t.texto}</p>)}
            {oyendo && <p className="persona parcial">{oyendo}</p>}
            <div ref={finCharla} />
          </div>
        )}

        {aviso && <p className="aviso">{aviso}</p>}

        {fase === "reposo" && (
          <div className="botones">
            <button className="principal" onClick={pedirLlamada} disabled={!estado}>Que me llame</button>
            <button onClick={() => contestar("persona")} disabled={!estado}>Marcarle yo</button>
          </div>
        )}
        {fase === "espera" && <div className="botones"><button onClick={colgar}>Cancelar</button></div>}
        {fase === "timbrando" && (
          <div className="botones">
            <button className="colgar" onClick={colgar}>Rechazar</button>
            <button className="contestar" onClick={() => contestar("agente")}>Contestar</button>
          </div>
        )}
        {enLlamada && (
          <>
            <form onSubmit={(e) => { e.preventDefault(); if (escrito.trim()) enviarEscrito(escrito, empezoAEscribir.current || performance.now()); }}>
              <label className="oculto" htmlFor="escrito">Escribe lo que necesitas</label>
              <input
                id="escrito" value={escrito} maxLength={1000} autoComplete="off" placeholder="O escríbelo aquí"
                onChange={(e) => {
                  if (!empezoAEscribir.current) { empezoAEscribir.current = performance.now(); cancelarEscucha.current(); locutor.current?.callar(); setFase("pausa"); }
                  setEscrito(e.target.value);
                }}
              />
              <button type="submit" disabled={!escrito.trim()}>Enviar</button>
            </form>
            <div className="botones">
              {fase === "hablando" && <button onClick={interrumpir}>Interrumpir</button>}
              {fase === "pausa" && vivo.current.conVoz && <button onClick={interrumpir}>Hablar</button>}
              <button className="colgar" onClick={colgar}>Colgar</button>
            </div>
          </>
        )}
      </section>

      <div className="lado">
        {estado && hoy && <Agenda estado={estado} hoy={hoy} reiniciar={() => { ponerEstado(diaDeEjemplo(hoy)); }} />}
        <section>
          <h2>Prueba a decirle</h2>
          <ul className="frases">{SUGERENCIAS.map((s) => <li key={s}>{s}</li>)}</ul>
        </section>
        <Comparacion mediciones={mediciones} borrar={() => setMediciones([])} />
        <footer>
          <p>
            {motor === "claude"
              ? "Contesta Claude."
              : "Esta demo contesta con reglas escritas a mano, no con un modelo de lenguaje, así que solo entiende encargos como los de arriba."}{" "}
            La agenda es inventada y se guarda en tu navegador. La voz la transcribe tu navegador; Chrome manda el audio a Google para hacerlo.
          </p>
        </footer>
      </div>
    </main>
  );
}
