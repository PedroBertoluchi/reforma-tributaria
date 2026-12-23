import type { LinhaClassificacao, LinhaSituacao, LinhaTratamento } from "../nucleo/linhas.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";

export const TRIBUTO = { IS: 1, CBS: 2, IBSUF: 3, IBSMUN: 4 } as const;
export const NOME_DO_TRIBUTO = { cibs: "CBS e IBS", seletivo: "Imposto Seletivo" } as const;

const nomeDoTributo = (tributo: number): string =>
  tributo === TRIBUTO.IS ? NOME_DO_TRIBUTO.seletivo : NOME_DO_TRIBUTO.cibs;

function valeParaTributo(tabelas: TabelasDoMotor, idSituacao: number, tributo: number, data: string): boolean {
  return tabelas
    .por("tributosSituacoes", "situacao", idSituacao)
    .some((vinculo) => vinculo.tributo === tributo && vigente(vinculo, data));
}

export function validarCst(tabelas: TabelasDoMotor, cst: string, tributo: number, data: string): void {
  const existe = tabelas
    .por("situacoesTributarias", "cst", cst)
    .some((situacao) => vigente(situacao, data) && valeParaTributo(tabelas, situacao.id, tributo, data));
  if (!existe) throw tabelas.erro("SituacaoTributariaNaoEncontrada", cst, data, nomeDoTributo(tributo));
}

export function situacao(
  tabelas: TabelasDoMotor,
  cst: string,
  tributo: number,
  data: string,
): LinhaSituacao | undefined {
  return tabelas
    .por("situacoesTributarias", "cst", cst)
    .find((linha) => valeParaTributo(tabelas, linha.id, tributo, data));
}

export function buscarClassificacao(
  tabelas: TabelasDoMotor,
  codigo: string,
  tributo: number,
  data: string,
): LinhaClassificacao {
  const classificacao = tabelas
    .por("classificacoes", "codigo", codigo)
    .find((linha) => vigente(linha, data) && valeParaTributo(tabelas, linha.situacao, tributo, data));
  if (classificacao) return classificacao;
  const nome = nomeDoTributo(tributo);
  throw tabelas.erroCom("ClassificacaoTributariaNaoEncontrada", "MESSAGE1", codigo, data, nome);
}

export const cstDe = (tabelas: TabelasDoMotor, classificacao: LinhaClassificacao): string =>
  tabelas.um("situacoesTributarias", "id", classificacao.situacao)!.cst;

export function tratamentoDe(tabelas: TabelasDoMotor, idClassificacao: number, data: string): LinhaTratamento {
  const vinculo = tabelas.um("tratamentosClassificacoes", "classificacao", idClassificacao, data);
  if (!vinculo) throw tabelas.erro("TratamentoClassificacaoNaoEncontrado", idClassificacao, data);
  const tratamento = tabelas.um("tratamentos", "id", vinculo.tratamento);
  if (!tratamento) throw tabelas.erro("TratamentoTributarioNaoEncontrado", vinculo.tratamento);
  return tratamento;
}
