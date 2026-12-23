import { exigirData } from "../consultas/datas.js";
import type { Nomenclatura } from "../consultas/tratamentos.js";
import { CATALOGO } from "../gerado/catalogo.js";
import { vigente, type Base } from "../nucleo/tabelas.js";

export interface ItemDeCatalogo {
  codigo: string;
  descricao: string;
  caminho: string[];
}

interface Entrada extends ItemDeCatalogo {
  texto: string;
}

type Catalogo = Record<Nomenclatura, [string, string][]>;

const normalizar = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

let dados: Catalogo | undefined;
const indices = new Map<Nomenclatura, Entrada[]>();

function indice(tipo: Nomenclatura): Entrada[] {
  let r = indices.get(tipo);
  if (!r) {
    const linhas = (dados ??= JSON.parse(CATALOGO) as Catalogo)[tipo];
    const descricoes = new Map(linhas);
    r = linhas
      .map(([codigo, descricao]) => {
        const caminho: string[] = [];
        for (let n = 1; n <= codigo.length; n++) {
          const d = descricoes.get(codigo.slice(0, n));
          if (d !== undefined) caminho.push(d);
        }
        return { codigo, descricao, caminho, texto: normalizar(caminho.join(" ")) };
      })
      .sort((a, b) => (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0));
    indices.set(tipo, r);
  }
  return r;
}

export function buscar(b: Base, tipo: Nomenclatura, consulta: string, data?: string): ItemDeCatalogo[] {
  if (data !== undefined) exigirData(data);
  const pedido = String(consulta).slice(0, 200).trim();
  const digitos = /^[\d.\s]+$/.test(pedido) ? pedido.replace(/[.\s]/g, "") : "";
  const termos = normalizar(pedido).split(/\s+/).filter(Boolean);
  if (!termos.length) return [];
  const casa = digitos ? (e: Entrada) => e.codigo.startsWith(digitos) : (e: Entrada) => termos.every((t) => e.texto.includes(t));
  return indice(tipo)
    .filter((e) => casa(e) && (data === undefined || b.por(tipo, "codigo", e.codigo).some((l) => vigente(l, data))))
    .map(({ codigo, descricao, caminho }) => ({ codigo, descricao, caminho: [...caminho] }));
}
