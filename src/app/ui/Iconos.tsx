/**
 * Los dibujos de la barra. Van en SVG y no como letras (↶, ☰, ✎) porque cada
 * sistema las pinta con otra fuente: las flechas de deshacer salian como dos
 * rayas casi invisibles. No dicen nada solos: el nombre lo pone el boton.
 */
function Icono({ d, grosor = 1.6, lado = 18 }: { d: string; grosor?: number; lado?: number }) {
  return (
    <svg
      className="icono"
      width={lado}
      height={lado}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={grosor}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}

export const IconoIndice = () => <Icono d="M3 5.5h14M3 10h14M3 14.5h14" lado={20} />
export const IconoCerrar = () => <Icono d="M5 5l10 10M15 5L5 15" lado={20} />
export const IconoLapiz = () => <Icono d="M4 16l1-4 8.5-8.5 3 3L8 15z" lado={14} />
export const IconoDeshacer = () => <Icono d="M7 4L3.5 7.5 7 11M4 7.5h7.5a4.5 4.5 0 010 9H8" />
export const IconoRehacer = () => <Icono d="M13 4l3.5 3.5L13 11M16 7.5H8.5a4.5 4.5 0 000 9H12" />
export const IconoListo = () => <Icono d="M4 10.5l4 4 8-9" grosor={2} lado={20} />
/** Lo que sale de Pubteca, en la presentacion del inicio: un lector, un libro abierto y una ventana. */
export const IconoEpub = () => <Icono d="M5 2.5h10v15H5zM7.5 6h5M7.5 8.5h5M7.5 11h3" grosor={1} lado={32} />
export const IconoImpreso = () => (
  <Icono d="M3 4.5c2.5-1 5-.7 7 .8 2-1.5 4.5-1.8 7-.8v11c-2.5-1-5-.7-7 .8-2-1.5-4.5-1.8-7-.8zM10 5.3v11" grosor={1} lado={32} />
)
export const IconoWeb = () => <Icono d="M2 4h16v12H2zM2 7.5h16M5 10.5h10M5 13h6" grosor={1} lado={32} />
export const IconoMas = () => <Icono d="M4 10h.01M10 10h.01M16 10h.01" grosor={2.6} />
