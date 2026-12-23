import { recente, tiposDfeVigentes } from "./catalogo.js";
import type { ErrosDoItem } from "./erros-do-item.js";
import type { LinhaAtividade, LinhaReceita } from "./linhas.js";
import type { ContextoDoSimples } from "./preparo.js";
import { aparado, informado } from "./texto.js";
import type { MotivoNaoCalculo } from "./tipos.js";

export interface AtividadeDoItem {
  codigo: string | undefined;
  linha: LinhaAtividade | undefined;
  admissivel: boolean;
}

export const SEM_ATIVIDADE: AtividadeDoItem = { codigo: undefined, linha: undefined, admissivel: false };

export function codigoDeAtividade(contexto: ContextoDoSimples, texto: string | undefined): string | undefined {
  const lido = informado(texto);
  if (lido === undefined) return undefined;
  const codigo = aparado(lido);
  return contexto.vocabulario !== undefined && /^\d$/.test(codigo) ? `0${codigo}` : codigo;
}

function admiteNoDocumento(contexto: ContextoDoSimples, atividade: LinhaAtividade): boolean {
  const { tabelas, catalogo, data, tpDoc } = contexto;
  const tipos = tiposDfeVigentes(tabelas, tpDoc, data);
  return catalogo
    .vigentes("tiposDfeAtividades", data)
    .some((vinculo) => vinculo.atsnId === atividade.id && tipos.some((tipo) => tipo.id === vinculo.tpdfId));
}

export function avaliarAtividade(
  contexto: ContextoDoSimples,
  texto: string | undefined,
  receita: LinhaReceita | undefined,
  errosDoItem: ErrosDoItem,
): AtividadeDoItem {
  const codigo = codigoDeAtividade(contexto, texto);
  if (codigo === undefined) return SEM_ATIVIDADE;
  const atividades = contexto.catalogo.vigentes("atividades", contexto.data);
  const linha = recente(atividades.filter((atividade) => atividade.cativsn === codigo));
  const admissivel = !!linha && admiteNoDocumento(contexto, linha);
  if (admissivel && receita && linha.inNaoTributavel === true && receita.inVedadoNaoTributavel === true) {
    const detalhe = `O código de atividade '${codigo}' (Operações não Tributáveis) é incompatível com`;
    errosDoItem.incluirNoCampo("VSN-023", "cAtivSN", `${detalhe} cClassTrib de tpRBSN=${receita.cd}.`);
  }
  return { codigo, linha, admissivel };
}

export function motivoDeNaoCalculo(
  { catalogo, sigla, tpDoc }: ContextoDoSimples,
  { codigo, linha, admissivel }: AtividadeDoItem,
): MotivoNaoCalculo | undefined {
  if (codigo === undefined) return catalogo.motivo("CATIVSN_AUSENTE");
  if (!linha) return catalogo.motivo("CATIVSN_DESCONHECIDO", [codigo]);
  if (admissivel) return undefined;
  return catalogo.motivo("CATIVSN_INADMISSIVEL_NO_DOCUMENTO", [codigo, sigla || "informado", String(tpDoc)]);
}
