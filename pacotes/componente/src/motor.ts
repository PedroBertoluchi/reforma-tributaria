import { Calculadora, type Classificacao } from "@bertoluchi/reforma-tributaria";
import linguagem from "../../../dados/linguagem.json";
import { aliquotaDoSeletivo, cobranca } from "../../typescript/dist/consultas/seletivo.js";
import { base as NOME_BASE, dataBase as DATA_BASE } from "../../../dados/versao.json";

export { NOME_BASE, DATA_BASE, linguagem, aliquotaDoSeletivo };
export const COBRANCA = cobranca();

export type Tipo = "ncm" | "nbs";
export type TratamentoNomeado = (typeof linguagem.tratamentos)[number] & { direto?: string[]; soCompleto?: boolean };
export type Popular = { nome: string; termos: string[]; tipo: string; codigo?: string; aviso?: string; opcoes?: { rotulo: string; codigo: string; cClassTrib?: string }[] };

export const POPULARES = linguagem.populares as Popular[];

export interface Seletivo {
  cst: string;
  cClassTrib: string;
  adValorem?: string;
  adRem?: string;
  base?: string;
  quantidade?: string;
  unidade?: string;
  impostoInformado?: string;
}

export interface Pedido {
  tipo: Tipo | null;
  codigo: string;
  cClassTrib: string;
  cst?: string;
  valor: string;
  quantidade?: string;
  unidade?: string;
  regular?: string;
  seletivo?: Seletivo;
}

export interface Nominais {
  cbs: string;
  ibsEstadual: string;
  ibsMunicipal: string;
}

export interface Contexto {
  data: string;
  hora?: string;
  uf: string;
  municipio: number;
  nominais?: Nominais;
  compra?: { tpEnteGov: number; tpOperGov?: number };
}

export type Resultado = { ok: true; entrada: object; saida: any } | { ok: false; entrada: object; tipo: string; detalhe: string };

export class Motor extends Calculadora {
  private readonly localPadrao = new Map<string, number>();

  private readonly porData = new Map<string, { cbs: Classificacao[]; seletivo: Classificacao[] }>();

  separadas(data: string): { cbs: Classificacao[]; seletivo: Classificacao[] } {
    let r = this.porData.get(data);
    if (!r) {
      const impostoSeletivo = new Set(this.base.linhas("tributosSituacoes").filter((s) => s["tributo"] === 1).map((s) => s["situacao"]));
      const linhas = this.base
        .linhas("classificacoes")
        .filter((l) => l["inicio"] <= data && (l["fim"] === null || data <= l["fim"]))
        .sort((a, b) => (a["codigo"] < b["codigo"] ? -1 : a["codigo"] > b["codigo"] ? 1 : 0));
      r = { cbs: [], seletivo: [] };
      for (const [i, c] of this.classificacoes(data).entries()) r[impostoSeletivo.has(linhas[i]!["situacao"]) ? "seletivo" : "cbs"].push(c);
      this.porData.set(data, r);
    }
    return r;
  }

  cst(cClassTrib: string, data: string): string {
    return this.separadas(data).cbs.find((c) => c.codigo === cClassTrib)?.cst ?? cClassTrib.slice(0, 3);
  }

  cstSeletivo(cClassTrib: string, data: string): string {
    return this.separadas(data).seletivo.find((c) => c.codigo === cClassTrib)?.cst ?? "000";
  }

  descricao(cClassTrib: string, data: string): string {
    return this.separadas(data).cbs.find((c) => c.codigo === cClassTrib)?.descricao ?? cClassTrib;
  }

  nomeado(cClassTrib: string): TratamentoNomeado | undefined {
    return (linguagem.tratamentos as TratamentoNomeado[]).find((t) => t.cClassTrib === cClassTrib);
  }

  nomeDoTratamento(cClassTrib: string, data: string): string {
    return this.nomeado(cClassTrib)?.nome ?? this.descricao(cClassTrib, data);
  }

  ligados(tipo: Tipo, codigo: string, data: string): { cClassTrib: string; prefixo: string }[] {
    const achados = [];
    for (const t of this.tratamentosDoItem(codigo, data)) {
      if (t.nomenclatura !== tipo) continue;
      for (let n = codigo.length; n > 0; n--) {
        const prefixo = codigo.slice(0, n);
        const deCbs = this.base.por(tipo + "Aplicavel", tipo, prefixo).some((l) => {
          const c = this.base.um("classificacoes", "id", l["classificacao"], data);
          return c?.["codigo"] === t.cClassTrib && !this.base.por("tributosSituacoes", "situacao", c["situacao"]).some((s) => s["tributo"] === 1);
        });
        if (deCbs) {
          achados.push({ cClassTrib: t.cClassTrib, prefixo });
          break;
        }
      }
    }
    return achados;
  }

  local(uf: string): number {
    let m = this.localPadrao.get(uf);
    if (m === undefined) this.localPadrao.set(uf, (m = this.municipios(uf)[0]!.codigo));
    return m;
  }

  aliquotas(data: string, uf: string, municipio: number) {
    return this.aliquotasVigentes(data, uf, municipio);
  }

  montar(contexto: Contexto, pedidos: Pedido[]): object {
    return {
      id: "calculo",
      versao: "1.0.0",
      dhFatoGerador: contexto.data + "T" + (contexto.hora || "12:00") + ":00-03:00",
      municipio: contexto.municipio,
      uf: contexto.uf,
      ...(contexto.compra ? { gCompraGov: contexto.compra } : {}),
      itens: pedidos.map((p, i) => {
        const s = p.seletivo;
        const taxas = s && (s.adValorem !== undefined || s.adRem !== undefined) ? { impostoSeletivo: limpo({ adValorem: s.adValorem, adRem: s.adRem }) } : {};
        return limpo({
          numero: i + 1,
          ncm: p.tipo === "ncm" ? p.codigo : undefined,
          nbs: p.tipo === "nbs" ? p.codigo : undefined,
          cst: p.cst || this.cst(p.cClassTrib, contexto.data),
          cClassTrib: p.cClassTrib,
          baseCalculo: s ? undefined : p.valor,
          quantidade: p.quantidade || (s ? "1" : undefined),
          unidade: p.unidade || (s ? "UN" : undefined),
          tributacaoRegular: p.regular ? { cst: this.cst(p.regular, contexto.data), cClassTrib: p.regular } : undefined,
          impostoSeletivo: s ? limpo({ cst: s.cst, cClassTrib: s.cClassTrib, baseCalculo: s.base || p.valor, quantidade: s.quantidade || p.quantidade || "1", unidade: s.unidade || p.unidade || "UN", impostoInformado: s.impostoInformado }) : undefined,
          aliquotasNominais: contexto.nominais ? { ...contexto.nominais, ...taxas } : undefined,
        });
      }),
    };
  }

  rodar(contexto: Contexto, pedidos: Pedido[]): Resultado {
    const entrada = this.montar(contexto, pedidos);
    const r = this.executar("regime-geral", JSON.stringify(entrada));
    if (r.status === 200) return { ok: true, entrada, saida: r.corpo };
    const corpo = r.corpo as { type: string; detail: string };
    return { ok: false, entrada, tipo: corpo.type, detalhe: corpo.detail };
  }

  oficialDoSeletivo(contexto: Contexto, pedido: Pedido): { adValorem: string; adRem: string } | null {
    if (!pedido.seletivo) return null;
    const { adValorem, adRem, ...seletivo } = pedido.seletivo;
    const r = this.rodar({ ...contexto, nominais: { cbs: "1", ibsEstadual: "1", ibsMunicipal: "1" } }, [{ ...pedido, seletivo }]);
    const is = r.ok ? r.saida.objetos.at(-1)?.tribCalc?.IS : undefined;
    return is?.pIS !== undefined ? { adValorem: String(is.pIS), adRem: is.pISEspec === undefined ? "" : String(is.pISEspec) } : null;
  }

  pagaSeletivo(contexto: Contexto, pedido: Pedido): boolean {
    if (!pedido.tipo || contexto.data < "2027-01-01") return false;
    const { seletivo, ...sem } = pedido;
    const r = this.rodar({ ...contexto, nominais: contexto.nominais ?? { cbs: "1", ibsEstadual: "1", ibsMunicipal: "1" } }, [{ ...sem, cClassTrib: "000001", cst: "000" }]);
    return !r.ok && /imposto-seletivo/.test(r.tipo);
  }
}

function limpo<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "")) as T;
}
