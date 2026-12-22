import type { Estado, Evento } from "@/lib/tipos";
import { choques, eventosDe } from "@/lib/resumen";
import { fechaHablada, sumarDias } from "@/lib/tiempo";

function Lista({ eventos, encimados }: { eventos: Evento[]; encimados: Set<string> }) {
  return (
    <ol className="eventos">
      {eventos.map((e) => (
        // La clave incluye la hora para que un evento movido se vuelva a animar.
        <li key={`${e.id}-${e.fecha}-${e.inicio}`}>
          <time>{e.inicio}</time>
          <div>
            <b>{e.titulo}</b>
            {e.lugar && <span>{e.lugar}</span>}
            {encimados.has(e.id) && <span className="choque">Se encima con otro compromiso</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Agenda({ estado, hoy, reiniciar }: { estado: Estado; hoy: string; reiniciar: () => void }) {
  const deHoy = eventosDe(estado, hoy);
  const manana = sumarDias(hoy, 1);
  const despues = estado.eventos.filter((e) => e.fecha > hoy).sort((a, b) => (a.fecha + a.inicio).localeCompare(b.fecha + b.inicio));
  const encimados = new Set(choques(estado, hoy).flat().map((e) => e.id));
  return (
    <section aria-label="Agenda">
      <div className="titulo">
        <h2>{fechaHablada(hoy)}</h2>
        <button className="enlace" onClick={reiniciar}>Volver al ejemplo</button>
      </div>
      {deHoy.length ? <Lista eventos={deHoy} encimados={encimados} /> : <p className="vacio">Nada agendado hoy.</p>}
      {despues.length > 0 && (
        <>
          <h3>{despues.every((e) => e.fecha === manana) ? "Mañana" : "Después"}</h3>
          <Lista eventos={despues} encimados={new Set()} />
        </>
      )}
      <h3>Pendientes</h3>
      {estado.pendientes.length ? (
        <ul className="pendientes">
          {estado.pendientes.map((p) => (
            <li key={p.id} data-hecho={p.hecho}>
              {p.texto}{p.hora && <time> {p.hora}</time>}{p.hecho && <span className="oculto"> (hecho)</span>}
            </li>
          ))}
        </ul>
      ) : <p className="vacio">Sin pendientes.</p>}
    </section>
  );
}
