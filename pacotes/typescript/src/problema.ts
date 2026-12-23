import { ERRO_NAO_PREVISTO, ErroDeCalculo, MENSAGEM_INESPERADA, type Problema } from "./nucleo/erros.js";
import { ErroDeCorpoAusente, ErroDeLeitura } from "./nucleo/json.js";
import { instancia, type Resposta } from "./nucleo/rota.js";
import type { TabelasDoMotor } from "./nucleo/tabelas.js";
import { ErroDeItens } from "./observabilidade/erros.js";

const URL_DE_PROBLEMA = "http://localhost/errors/";

export const mensagemDe = (erro: unknown): string => (erro instanceof Error ? erro.message : MENSAGEM_INESPERADA);

export const detalheDaLeitura = (erro: ErroDeLeitura): string =>
  erro instanceof ErroDeCorpoAusente ? erro.message : `JSON parse error: ${erro.message}`;

export function respostaDeProblema(
  rota: string,
  status: number,
  { titulo, caminho }: Problema,
  detalhe: string,
): Resposta {
  const corpo = {
    ...(detalhe && { detail: detalhe }),
    instance: instancia(rota),
    status,
    title: titulo,
    type: URL_DE_PROBLEMA + caminho,
  };
  return { status, corpo };
}

export function respostaDeFalha(tabelas: TabelasDoMotor, rota: string, erro: unknown): Resposta {
  if (erro instanceof ErroDeLeitura) {
    return respostaDeProblema(rota, 400, ERRO_NAO_PREVISTO, detalheDaLeitura(erro));
  }
  if (erro instanceof ErroDeItens) {
    const corpo = {
      detail: erro.message,
      instance: instancia(rota),
      status: erro.status,
      title: "Erros no processamento do cálculo",
      type: "about:blank",
      errors: erro.erros,
    };
    return { status: erro.status, corpo };
  }
  if (erro instanceof ErroDeCalculo) {
    if (erro.codigo === "CamposInvalidos") {
      const invalidos = { titulo: "Campos inválidos.", caminho: ERRO_NAO_PREVISTO.caminho };
      return respostaDeProblema(rota, 400, invalidos, erro.message);
    }
    return respostaDeProblema(rota, erro.status, tabelas.problema(erro.codigo), erro.message);
  }
  return respostaDeProblema(rota, 500, ERRO_NAO_PREVISTO, mensagemDe(erro));
}

export function noFormatoDoSimples(resposta: Resposta, leitura: boolean): Resposta {
  const { detail, instance, status, title, type } = resposta.corpo as Record<string, unknown>;
  return {
    status: resposta.status,
    corpo: {
      type: leitura ? `${URL_DE_PROBLEMA}mensagem-incompreensivel` : type,
      title: leitura ? "Mensagem incompreensível" : title,
      status,
      detail,
      instance,
    },
  };
}
