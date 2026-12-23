import { Decimal } from "../nucleo/decimal.js";
import { dataExiste } from "../nucleo/entrada.js";
import { vigente, type Base, type Linha } from "../nucleo/tabelas.js";
import { coluna, recente, type Catalogo } from "./catalogo.js";
import type { Compra } from "./conta.js";
import type { Operacao } from "./entrada.js";
import { aparado, cru, informado, inteiro, numero, ouNulo } from "./texto.js";
import type { ErroSimples } from "./tipos.js";

export interface Regime {
  crt: number | undefined;
  tpRegime: number | undefined;
  opSimpNac: number | undefined;
  regApIbsCbs: number | undefined;
}

export function descreverRegime(i: Regime, vocabulario: string): string {
  if (vocabulario === "NFSE") return `opSimpNac=${ouNulo(i.opSimpNac)}, regApIBSCBSSN=${ouNulo(i.regApIbsCbs)}`;
  return i.tpRegime === undefined ? `CRT=${ouNulo(i.crt)}` : `CRT=${ouNulo(i.crt)}, tpRegimeIBSCBS=${i.tpRegime}`;
}

function documentoDeCalculo(nucleo: Base, catalogo: Catalogo, tpDoc: number, data: string): Linha | undefined {
  const tipos = nucleo.por("tiposDfe", "tipo", tpDoc).filter((t) => vigente(t, data));
  return recente(catalogo.vigentes("tiposDfeCalculo", data).filter((d) => tipos.some((t) => t["id"] === d["tpdfId"])));
}

export class Erros {
  readonly lista: ErroSimples[] = [];

  constructor(private readonly catalogo: Catalogo) {}

  incluir(codigo: string, campo: string, detalhe: string): void {
    this.lista.push(this.catalogo.global(codigo, campo, detalhe));
  }

  identificacao(o: Operacao): void {
    if (informado(o.id) === undefined) this.incluir("VSN-013", "id", "O identificador da operação (id) é obrigatório.");
    if (informado(o.versao) === undefined) this.incluir("VSN-013", "versao", "A versão do payload (versao) é obrigatória.");
  }

  data(o: Operacao): string | undefined {
    const texto = informado(o.data);
    if (texto === undefined) {
      this.incluir("VSN-012", "data", "A data do fato gerador é obrigatória.");
      return undefined;
    }
    const data = aparado(texto);
    if (/^\d{4}-\d{2}-\d{2}$/.test(data) && dataExiste(data)) return data;
    this.incluir("VSN-012", "data", `Data inválida, recebido: '${cru(o.data)}' (esperado YYYY-MM-DD).`);
    return undefined;
  }

  ente(o: Operacao): void {
    const texto = informado(o.tpEnteGov);
    if (texto === undefined) return;
    const v = inteiro(texto);
    if (v === undefined || v < 1 || v > 4) this.incluir("VSN-024", "tpEnteGov", `Tipo de ente governamental inválido, recebido: '${texto}' (esperado 1, 2, 3 ou 4).`);
  }

  itens(o: Operacao): void {
    if (!o.itens?.length) this.incluir("VSN-011", "itens", "A lista de itens é obrigatória e não pode estar vazia.");
  }

  private naoSuportado(o: Operacao): void {
    this.incluir("VSN-015", "tpDoc", `Tipo de documento não suportado pelo cálculo do Simples Nacional, recebido: '${cru(o.tpDoc)}'.`);
  }

  private semTratamento(nucleo: Base, tpDoc: number, data: string): boolean {
    const pendente = nucleo.por("tiposDfe", "tipo", tpDoc).some((t) => t["possuiTratamento"] !== true && vigente(t, data));
    if (pendente) this.incluir("VSN-015", "tpDoc", `Tipo de documento fiscal (tpDoc) de código ${tpDoc} ainda não possui tratamento implementado no cálculo do Simples Nacional.`);
    return pendente;
  }

  private crt(o: Operacao): number | undefined {
    const crt = numero(o.crt);
    if (crt !== undefined && crt >= 1 && crt <= 4) return crt;
    this.incluir("VSN-016", "CRT", `O Código de Regime Tributário (CRT) é obrigatório e deve ser 1, 2, 3 ou 4, recebido: '${cru(o.crt)}'.`);
    return undefined;
  }

  private tpRegime(o: Operacao): { tipo: number | undefined } | undefined {
    const texto = informado(o.tpRegime);
    if (texto === undefined) return { tipo: undefined };
    const tipo = inteiro(texto);
    if (tipo === 1 || tipo === 2) return { tipo };
    this.incluir("VSN-017", "tpRegimeIBSCBS", `Tipo de regime de apuração do IBS/CBS inválido, recebido: '${texto}' (esperado 1 ou 2).`);
    return undefined;
  }

  private incompativel(detalhe: string): void {
    this.incluir("VSN-018", "tpRegimeIBSCBS", detalhe);
  }

  private escopo(campo: string, motivo: string): void {
    this.incluir("VSN-019", campo, `Operação fora do escopo do cálculo do Simples Nacional: ${motivo}`);
  }

  regimeAssistido(o: Operacao): void {
    const crt = this.crt(o);
    if (crt === undefined) return;
    const lido = this.tpRegime(o);
    if (!lido) return;
    const { tipo } = lido;
    if (crt === 4 && tipo !== undefined) this.incompativel("CRT=4 (MEI) não admite tpRegimeIBSCBS algum (regra C21a-30 da NT 2026.005).");
    else if (crt < 3 && tipo === 2) this.incompativel(`CRT=${crt} não admite tpRegimeIBSCBS=2 (regra C21a-10 da NT 2026.005).`);
    else if (crt === 3 && tipo === 1) this.incompativel("CRT=3 não admite tpRegimeIBSCBS=1 (regra C21a-20 da NT 2026.005).");
    if (crt === 4) this.escopo("CRT", "MEI (CRT=4) está fora do Evento de Tributação do Simples Nacional.");
    if (tipo === 1) this.escopo("tpRegimeIBSCBS", "optante pelo regime regular do IBS/CBS (tpRegimeIBSCBS=1) tem a tributação calculada pelo regime regular, não por este endpoint.");
    if (crt === 3 && tipo === undefined) this.escopo("CRT", "CRT=3 sem tpRegimeIBSCBS=2 (regime normal puro) não é Simples Nacional.");
  }

  regimeCrt(o: Operacao): void {
    const crt = this.crt(o);
    if (crt === undefined) return;
    const tipo = this.tpRegime(o)?.tipo;
    if (tipo === undefined) return;
    if (crt === 4) this.incompativel(`CRT=4 (MEI) não admite tpRegimeIBSCBS algum (${tipo === 2 ? "regras C21a-10 e C21a-30" : "regra C21a-30"} da NT 2026.005).`);
    else if (crt < 3 && tipo === 2) this.incompativel(`CRT=${crt} não admite tpRegimeIBSCBS=2 (regra C21a-10 da NT 2026.005).`);
    else if (crt === 3 && tipo === 1) this.incompativel("CRT=3 não admite tpRegimeIBSCBS=1 (regra C21a-20 da NT 2026.005).");
  }

  proibido(valor: string | undefined, campo: string, documento: string): void {
    const v = informado(valor);
    if (v !== undefined) this.incluir("VSN-033", campo, `O campo ${campo} não pertence ao vocabulário de regime do ${documento}, recebido: '${v}'.`);
  }

  regimeNfse(o: Operacao): void {
    const op = numero(o.opSimpNac);
    if (op === undefined || op < 1 || op > 4) {
      this.incluir("VSN-030", "opSimpNac", `A situação perante o Simples Nacional (opSimpNac) é obrigatória na NFS-e e deve ser 1, 2, 3 ou 4, recebido: '${cru(o.opSimpNac)}'.`);
      return;
    }
    const optante = op === 3 || op === 4;
    for (const [valor, campo, codigo, regra] of [
      [o.regApIbsCbs, "regApIBSCBSSN", "VSN-031", "regra 313 da NFS-e"],
      [o.regApTrib, "regApTribSN", "VSN-032", "regra E0166 da NFS-e, estendida pela NT 009"],
    ] as const) {
      const v = informado(valor);
      if (v === undefined) {
        if (optante) this.incluir(codigo, campo, `O ${campo} é obrigatório com opSimpNac=${op} (${regra}).`);
        continue;
      }
      const n = inteiro(v);
      if (n === undefined || n < 1 || n > 3) this.incluir(codigo, campo, `O ${campo} deve ser 1, 2 ou 3, recebido: '${v}'.`);
      else if (!optante) {
        const nota = campo === "regApTribSN" ? " (regra E0162 da NFS-e)" : "";
        this.incluir(codigo, campo, `O ${campo} não pode ser informado com opSimpNac=${op} (não optante ou MEI)${nota}.`);
      }
    }
  }

  documento(nucleo: Base, o: Operacao, data: string | undefined): { tpDoc: number; linha: Linha } | undefined {
    const texto = informado(o.tpDoc);
    if (texto === undefined) {
      this.incluir("VSN-014", "tpDoc", "O tipo de documento fiscal (tpDoc) é obrigatório e não foi informado.");
      return undefined;
    }
    const tpDoc = inteiro(texto);
    if (tpDoc === undefined) {
      this.naoSuportado(o);
      return undefined;
    }
    if (data === undefined || this.semTratamento(nucleo, tpDoc, data)) return undefined;
    const linha = documentoDeCalculo(nucleo, this.catalogo, tpDoc, data);
    if (!linha) this.naoSuportado(o);
    return linha && { tpDoc, linha };
  }

  foraDoEscopo(vocabulario: string, i: Regime, data: string): void {
    if (vocabulario === "NFSE") {
      const motivo =
        i.opSimpNac === 1
          ? "prestador não optante pelo Simples Nacional (opSimpNac=1)."
          : i.opSimpNac === 2
            ? "MEI (opSimpNac=2) está fora do cálculo do IBS e da CBS pelo Simples Nacional."
            : `não há enquadramento vigente na data '${data}' para opSimpNac=${ouNulo(i.opSimpNac)} e regApIBSCBSSN=${ouNulo(i.regApIbsCbs)}.`;
      this.escopo("opSimpNac", motivo);
      return;
    }
    const motivo =
      i.crt === 4
        ? "MEI (CRT=4) está fora do Evento de Tributação do Simples Nacional."
        : i.crt === 3 && i.tpRegime === undefined
          ? "CRT=3 sem tpRegimeIBSCBS=2 (regime normal puro) não é Simples Nacional."
          : `não há enquadramento vigente na data '${data}' para ${descreverRegime(i, vocabulario)}.`;
    this.escopo("CRT", motivo);
  }

  compra(o: Operacao, data: string): { compra: Compra | undefined } | undefined {
    const ente = numero(o.tpEnteGov);
    if (ente === undefined) return { compra: undefined };
    if (ente === 1) return { compra: { ente, fator: Decimal.ZERO } };
    const transicao = recente(this.catalogo.vigentes("transicoesAliquotaCompraGov", data));
    const fator = transicao && coluna(transicao, "fator");
    if (fator) return { compra: { ente, fator: Decimal.de(fator) } };
    this.incluir("VSN-025", "tpEnteGov", `Não há parametrização de transição de compra governamental vigente para a data '${data}'.`);
    return undefined;
  }
}
