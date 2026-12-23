import { exigirData } from "../consultas/datas.js";
import { CATALOGO } from "../gerado/catalogo.js";
import { prefixosDe, type Nomenclatura } from "../nucleo/anexos.js";
import { ordinal } from "../nucleo/ordem.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";

/** Código NCM ou NBS com a descrição e as descrições dos níveis acima dele. */
export interface ItemDeCatalogo {
  codigo: string;
  descricao: string;
  caminho: string[];
}

interface EntradaDoCatalogo extends ItemDeCatalogo {
  texto: string;
}

type Catalogo = Record<Nomenclatura, [string, string][]>;

const normalizar = (texto: string): string => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

let dados: Catalogo | undefined;
const indices = new Map<Nomenclatura, EntradaDoCatalogo[]>();

function montarIndice(linhas: Catalogo[Nomenclatura]): EntradaDoCatalogo[] {
  const descricoes = new Map(linhas);
  return linhas
    .map(([codigo, descricao]) => {
      const caminho = prefixosDe(codigo)
        .reverse()
        .flatMap((prefixo) => descricoes.get(prefixo) ?? []);
      return { codigo, descricao, caminho, texto: normalizar(caminho.join(" ")) };
    })
    .sort((primeiro, segundo) => ordinal(primeiro.codigo, segundo.codigo));
}

function indiceDe(tipo: Nomenclatura): EntradaDoCatalogo[] {
  let indice = indices.get(tipo);
  if (!indice) {
    indice = montarIndice((dados ??= JSON.parse(CATALOGO) as Catalogo)[tipo]);
    indices.set(tipo, indice);
  }
  return indice;
}

export function buscar(tabelas: TabelasDoMotor, tipo: Nomenclatura, consulta: string, data?: string): ItemDeCatalogo[] {
  if (data !== undefined) exigirData(data);
  const pedido = String(consulta).slice(0, 200).trim();
  const digitos = /^[\d.\s]+$/.test(pedido) ? pedido.replace(/[.\s]/g, "") : "";
  const termos = normalizar(pedido).split(/\s+/).filter(Boolean);
  if (!termos.length) return [];
  const corresponde = ({ codigo, texto }: EntradaDoCatalogo) =>
    digitos ? codigo.startsWith(digitos) : termos.every((termo) => texto.includes(termo));
  const vigenteNaData = ({ codigo }: EntradaDoCatalogo) =>
    data === undefined || tabelas.por(tipo, "codigo", codigo).some((linha) => vigente(linha, data));
  return indiceDe(tipo)
    .filter((entrada) => corresponde(entrada) && vigenteNaData(entrada))
    .map(({ codigo, descricao, caminho }) => ({ codigo, descricao, caminho: [...caminho] }));
}
