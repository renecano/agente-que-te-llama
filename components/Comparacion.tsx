import { comparar, type Medicion } from "@/lib/experimento";

const seg = (ms: number | null) => (ms === null ? "sin datos" : `${(ms / 1000).toFixed(1)} s`);

export function Comparacion({ mediciones, borrar }: { mediciones: Medicion[]; borrar: () => void }) {
  const r = comparar(mediciones);
  return (
    <section aria-label="Voz contra texto">
      <div className="titulo">
        <h2>¿Voz o texto?</h2>
        {mediciones.length > 0 && <button className="enlace" onClick={borrar}>Borrar datos</button>}
      </div>
      <p>Tiempo desde que empiezas a pedir algo hasta que queda hecho. Pide lo mismo hablando y escribiendo.</p>
      <table>
        <thead><tr><th scope="col">Canal</th><th scope="col">Encargos</th><th scope="col">Mediana</th></tr></thead>
        <tbody>
          <tr><th scope="row">Hablando</th><td>{r.voz.n}</td><td>{seg(r.voz.mediana)}</td></tr>
          <tr><th scope="row">Escribiendo</th><td>{r.texto.n}</td><td>{seg(r.texto.mediana)}</td></tr>
        </tbody>
      </table>
    </section>
  );
}
