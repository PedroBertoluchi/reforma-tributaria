import { TRIBUTO } from "../calculo/situacoes.js";
import type { LinhaClassificacao } from "../nucleo/linhas.js";
import { vigente } from "../nucleo/tabelas.js";
import { recente, tiposDfeVigentes } from "./catalogo.js";
import type { ErrosDoItem } from "./erros-do-item.js";
import type { LinhaReceita } from "./linhas.js";
import type { ContextoDoSimples } from "./preparo.js";
import { aparado, informado } from "./texto.js";

export interface ItemClassificado {
  classificacao: LinhaClassificacao;
  receita: LinhaReceita | undefined;
}

const tributaCbs = ({ tabelas }: ContextoDoSimples, classificacao: LinhaClassificacao): boolean =>
  tabelas
    .por("tributosSituacoes", "tributo", TRIBUTO.CBS)
    .some((vinculo) => vinculo.situacao === classificacao.situacao);

export function semTratamentoImplementado(contexto: ContextoDoSimples, codigo: string): boolean {
  const { tabelas, data } = contexto;
  const exigeAjuste = (id: number): boolean =>
    tabelas.por("tratamentos", "id", id).some((linha) => linha.possuiAjuste === true && vigente(linha, data));
  return tabelas
    .por("classificacoes", "codigo", codigo)
    .filter((classificacao) => vigente(classificacao, data) && tributaCbs(contexto, classificacao))
    .some((classificacao) =>
      tabelas
        .por("tratamentosClassificacoes", "classificacao", classificacao.id)
        .filter((vinculo) => vigente(vinculo, data))
        .some((vinculo) => exigeAjuste(vinculo.tratamento)),
    );
}

function tipoDeReceita({ catalogo, data, vocabulario }: ContextoDoSimples, codigo: string): LinhaReceita | undefined {
  const precedencia = (linha: LinhaReceita): string => `${linha.vocabularioRegime ? 1 : 0}${linha.inicio}`;
  return catalogo
    .vigentes("tiposReceitaBruta", data)
    .filter((linha) => String(linha.cd) === codigo)
    .filter((linha) => !linha.vocabularioRegime || linha.vocabularioRegime === vocabulario)
    .reduce<LinhaReceita | undefined>(
      (melhor, linha) => (melhor && precedencia(linha) <= precedencia(melhor) ? melhor : linha),
      undefined,
    );
}

function admissivelNoDocumento(contexto: ContextoDoSimples, classificacoes: LinhaClassificacao[]): boolean {
  const { tabelas, data, tpDoc } = contexto;
  const tipos = tiposDfeVigentes(tabelas, tpDoc, data);
  return classificacoes.some((classificacao) =>
    tabelas
      .por("tiposDfeClassificacoes", "classificacao", classificacao.id)
      .some((vinculo) => vigente(vinculo, data) && tipos.some((tipo) => tipo.id === vinculo.tipoDfe)),
  );
}

export function classificarItem(
  contexto: ContextoDoSimples,
  texto: string | undefined,
  errosDoItem: ErrosDoItem,
): ItemClassificado | undefined {
  const recusar = (codigo: string, detalhe: string): void => errosDoItem.incluirNoCampo(codigo, "cClassTrib", detalhe);
  const lido = informado(texto);
  if (lido === undefined) {
    recusar("VSN-020", "O código de classificação tributária (cClassTrib) é obrigatório e não foi informado.");
    return undefined;
  }
  const codigo = aparado(lido);
  const { tabelas, data, tpDoc } = contexto;
  const comCbs = tabelas.por("classificacoes", "codigo", codigo).filter((linha) => tributaCbs(contexto, linha));
  const classificacao = recente(comCbs.filter((linha) => vigente(linha, data)));
  if (!classificacao) {
    const motivo = `O cClassTrib '${codigo}' não existe ou não está vigente na data '${data}'`;
    recusar("VSN-021", `${motivo}: o tpRBSN não pôde ser determinado.`);
    return undefined;
  }
  if (!admissivelNoDocumento(contexto, comCbs)) {
    recusar("VSN-022", `O cClassTrib '${codigo}' não é admissível para o tipo de documento fiscal ${tpDoc}.`);
    return undefined;
  }
  const { tpRBSN } = classificacao;
  const receita = tipoDeReceita(contexto, tpRBSN);
  if (!receita) {
    const motivo = `Não há parametrização de efeito vigente para o tipo de receita bruta tpRBSN=${tpRBSN}`;
    recusar("VSN-026", `${motivo} na data '${data}'.`);
  }
  return { classificacao, receita };
}
