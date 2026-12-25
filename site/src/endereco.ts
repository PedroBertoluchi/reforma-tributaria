import type { EstadoCalculadora } from "@bertoluchi/reforma-tributaria-componente";

const PERCENTUAL = /^\d{1,3}(\.\d{1,4})?$/;

const FORMATOS: Record<keyof EstadoCalculadora, RegExp> = {
  codigo: /^\d{2,9}$/,
  tratamento: /^\d{6}$/,
  valor: /^\d{1,13}(\.\d{1,2})?$/,
  data: /^\d{4}-\d{2}-\d{2}$/,
  uf: /^[A-Z]{2}$/,
  municipio: /^\d{7}$/,
  seletivo: PERCENTUAL,
  quantidade: /^\d{1,13}(\.\d{1,4})?$/,
  cbs: PERCENTUAL,
  ibsEstadual: PERCENTUAL,
  ibsMunicipal: PERCENTUAL,
  produto: /^.{2,60}$/u,
};
const CAMPOS = Object.keys(FORMATOS) as (keyof EstadoCalculadora)[];
const PADROES_DO_LINK = {
  produto: "",
  codigo: "",
  valor: "",
  uf: "",
  seletivo: "",
  quantidade: "",
  cbs: "",
  ibsEstadual: "",
  ibsMunicipal: "",
};

export function lerCalculoDoEndereco(): Partial<EstadoCalculadora> | null {
  const partes = new URLSearchParams(location.hash.slice(1));
  if (!partes.has("codigo") && !partes.has("valor")) return null;
  const estado: Partial<EstadoCalculadora> = { ...PADROES_DO_LINK };
  for (const campo of CAMPOS) {
    const texto = partes.get(campo);
    if (texto !== null && FORMATOS[campo].test(texto)) estado[campo] = texto;
  }
  return estado;
}

export function gravarCalculoNoEndereco(estado: EstadoCalculadora): void {
  const partes = new URLSearchParams(CAMPOS.filter((campo) => estado[campo]).map((campo) => [campo, estado[campo]]));
  history.replaceState(null, "", "#" + partes.toString());
}

export function tirarCalculoDoEndereco(): void {
  if (lerCalculoDoEndereco()) history.replaceState(null, "", location.pathname + location.search);
}
