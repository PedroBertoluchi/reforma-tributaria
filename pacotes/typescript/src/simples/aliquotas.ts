import { Decimal } from "../nucleo/decimal.js";
import type { Linha } from "../nucleo/tabelas.js";
import { coluna, type Catalogo } from "./catalogo.js";
import { ANEXOS, type Efetivas, type Par } from "./entrada.js";
import { aparado, informado } from "./texto.js";
import type { ErroSimples, MotivoResolucao, RegraAliquota, TipoAliquota } from "./tipos.js";

export const DESCRICAO_ALIQUOTA = "até 3 dígitos inteiros e até 34 casas decimais, sem notação científica (ex.: 1.6839)";

export interface Aliquota {
  pCbs: Decimal | undefined;
  pIbs: Decimal | undefined;
}

interface Anexo {
  par: Aliquota;
  semRedistribuicao: Aliquota | undefined;
}

export interface Linhas {
  fatorR: boolean | undefined;
  impedimento: boolean;
  anexos: Map<string, Anexo>;
}

export type Fatos = Map<string, number>;

export interface Escolha {
  anexo?: string;
  tipo?: TipoAliquota;
  regra?: RegraAliquota;
  par?: Aliquota | undefined;
  semAusente?: boolean;
  caminho?: string;
  motivo: MotivoResolucao;
}

export function converter(valor: string, inteiros: number, casas: number, descricao: string): Decimal | string {
  const formato = new RegExp(`^\\d{1,${inteiros}}(\\.\\d{1,${casas}})?$`);
  const texto = aparado(valor);
  if (formato.test(texto)) return Decimal.de(texto);
  return texto.startsWith("-") && formato.test(texto.slice(1))
    ? `O valor não pode ser negativo, recebido: '${valor}'.`
    : `O valor não é um número decimal válido, recebido: '${valor}'. Informe ${descricao}.`;
}

export function lerLinhas(catalogo: Catalogo, efetivas: Efetivas): Linhas | ErroSimples[] {
  const erros: ErroSimples[] = [];
  const anexos = new Map<string, Anexo>();
  ANEXOS.forEach((sigla, i) => {
    const anexo = efetivas.anexos[i];
    if (!anexo) return;
    const par = (p: Par, caminho: string): Aliquota => {
      const ler = (texto: string | undefined, campo: string, codigo: string): Decimal | undefined => {
        const valor = informado(texto);
        if (valor === undefined) return undefined;
        const lido = converter(valor, 3, 34, DESCRICAO_ALIQUOTA);
        if (typeof lido !== "string") return lido;
        erros.push(catalogo.global(codigo, `aliquotasEfetivas/anexo${sigla}${caminho}/${campo}`, lido));
        return undefined;
      };
      return { pCbs: ler(p.pCbs, "pCBSSN", "VSN-005"), pIbs: ler(p.pIbs, "pIBSSN", "VSN-007") };
    };
    const principal = par(anexo.par, "");
    const sem = anexo.semRedistribuicao;
    const temSem = sem && (informado(sem.pCbs) !== undefined || informado(sem.pIbs) !== undefined);
    anexos.set(sigla, { par: principal, semRedistribuicao: temSem ? par(sem, "/semRedistribuicaoISS") : undefined });
  });
  return erros.length ? erros : { fatorR: efetivas.fatorR, impedimento: efetivas.impedimento, anexos };
}

type Situacao = { regra: RegraAliquota; tipo: TipoAliquota };

function situacao(catalogo: Catalogo, data: string, regra: string, fatos: Fatos): Situacao | undefined {
  const ordem = (s: Linha): number => Number(coluna(s, "ordem"));
  const [primeira] = catalogo
    .vigentes("situacoesIssParAliquota", data)
    .filter((s) => coluna(s, "regra") === regra && String(fatos.get(coluna(s, "campo"))) === coluna(s, "valor"))
    .sort((a, b) => ordem(a) - ordem(b) || Number(coluna(a, "id")) - Number(coluna(b, "id")));
  return primeira && { regra: coluna(primeira, "regra") as RegraAliquota, tipo: coluna(primeira, "tipoAliquota") as TipoAliquota };
}

export function escolher(catalogo: Catalogo, data: string, atividade: Linha, admissivel: boolean, linha: Linhas, fatos: Fatos): Escolha {
  if (!admissivel) return { regra: "DOCUMENTO", motivo: "ATIVIDADE_INADMISSIVEL_NO_DOCUMENTO" };
  const comFator = coluna(atividade, "anexoComFatorR");
  const semFator = coluna(atividade, "anexoSemFatorR");
  if (!comFator && !semFator) {
    const par = { pCbs: Decimal.ZERO, pIbs: Decimal.ZERO };
    return { tipo: "SEM_ALIQUOTA", regra: "ATIVIDADE_NAO_TRIBUTADA", par, motivo: "ATIVIDADE_SEM_ANEXO" };
  }
  if (comFator && linha.fatorR === undefined) return { motivo: "FATOR_R_AUSENTE" };
  const anexo = comFator && linha.fatorR ? comFator : semFator;
  const doAnexo = linha.anexos.get(anexo);
  const caminho = `anexo${anexo}`;
  const escolhido = ({ tipo, regra }: Situacao, par: Aliquota | undefined, semAusente: boolean, onde: string): Escolha => ({
    anexo,
    tipo,
    regra,
    par,
    semAusente,
    caminho: onde,
    motivo: par?.pCbs ? "RESOLVIDA" : "ANEXO_SEM_ALIQUOTA",
  });
  if (anexo !== "III" && anexo !== "IV" && anexo !== "V") return escolhido({ tipo: "PAR_UNICO", regra: "ANEXO_SEM_ISS" }, doAnexo?.par, false, caminho);
  const fixa = (regra: RegraAliquota): Situacao => ({ regra, tipo: "SEM_REDISTRIBUICAO" });
  const doItem = (): Situacao => {
    for (const regra of ["ISS_NAO_INCIDE", "ISENCAO_MUNICIPAL", "ISS_RETIDO"]) {
      const s = situacao(catalogo, data, regra, fatos);
      if (s) return s;
    }
    return { regra: "PADRAO", tipo: "COM_REDISTRIBUICAO" };
  };
  const eleita = linha.impedimento
    ? fixa("ISS_FORA_DO_SIMPLES")
    : (situacao(catalogo, data, "ISS_FORA_DO_SIMPLES", fatos) ?? (atividade["inIssNoSimples"] === true ? doItem() : fixa("ATIVIDADE_SEM_ISS")));
  if (eleita.tipo !== "SEM_REDISTRIBUICAO") return escolhido(eleita, doAnexo?.par, false, caminho);
  const sem = doAnexo?.semRedistribuicao;
  return sem ? escolhido(eleita, sem, false, `${caminho}/semRedistribuicaoISS`) : escolhido(eleita, doAnexo?.par, true, caminho);
}
