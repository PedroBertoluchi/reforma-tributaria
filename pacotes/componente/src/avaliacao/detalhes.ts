import type { Classificacao } from "@bertoluchi/reforma-tributaria";
import type { Opcional } from "../estado.js";
import { dataCalculavel } from "../datas.js";
import { normalizar, type Opcao } from "../textos.js";
import type { Cena } from "./cena.js";
import { cstMonofasico, type Resolucao } from "./tratamento.js";
import { CAMPOS_OPCIONAIS } from "./validacao.js";

export type CampoDigitavel = (typeof CAMPOS_OPCIONAIS)[number] | "unidade";

export interface QuadroDetalhes {
  codigoDoItem: string;
  csts: Opcao[];
  cst: string;
  classes: Opcao[];
  classe: string;
  descricaoDaClasse: string;
  regulares: Opcao[];
  regular: string;
  classesDoSeletivo: Opcao[];
  classeDoSeletivo: string;
  digitados: Record<CampoDigitavel, string>;
  monofasico: boolean;
}

const LETRAS_DA_DESCRICAO = 70;
const BASE_E_O_VALOR = "A base de cálculo é o valor da venda.";
const SEM_CODIGO = "Sem código: escolha um produto ou serviço na busca. ";

const comoOpcao = ({ codigo, descricao }: Classificacao): Opcao => ({
  valor: codigo,
  rotulo: codigo + " " + (descricao ?? "").slice(0, LETRAS_DA_DESCRICAO),
});

function filtradas(todas: Classificacao[], filtro: string, cst: string): Classificacao[] {
  const procurado = normalizar(filtro);
  return todas.filter(({ codigo, descricao, cst: daClasse }) => {
    if (!procurado) return !cst || daClasse === cst;
    return normalizar(codigo + " " + (descricao ?? "")).includes(procurado);
  });
}

function valoresDigitados(opcionais: Partial<Record<Opcional, string>>): Record<CampoDigitavel, string> {
  const campos: CampoDigitavel[] = [...CAMPOS_OPCIONAIS, "unidade"];
  return Object.fromEntries(campos.map((campo) => [campo, opcionais[campo] ?? ""])) as Record<CampoDigitavel, string>;
}

export function detalhar(cena: Cena, resolucao: Resolucao | null): QuadroDetalhes | null {
  const { venda, motor, hoje, data } = cena;
  const { opcionais } = venda;
  if (!venda.completo) return null;
  const dia = dataCalculavel(data) ? data : hoje;
  const { cbs, seletivo } = motor.separadas(dia);
  const atual = resolucao?.cClassTrib ?? opcionais.classe ?? "";
  const filtradoPorCst = opcionais.cst && !venda.item?.tratamento ? opcionais.cst : "";
  const cst = filtradoPorCst || (atual ? motor.cst(atual, dia) : "");
  const visiveis = filtradas(cbs, venda.filtro, cst);
  const csts = [...new Set(cbs.map((classificacao) => classificacao.cst))].sort();
  return {
    codigoDoItem: (resolucao?.codigo ? "" : SEM_CODIGO) + BASE_E_O_VALOR,
    csts: [{ valor: "", rotulo: "Todas" }, ...csts.map((valor) => ({ valor, rotulo: valor }))],
    cst,
    classes: [{ valor: "", rotulo: "Escolha" }, ...visiveis.map(comoOpcao)],
    classe: visiveis.some((classificacao) => classificacao.codigo === atual) ? atual : "",
    descricaoDaClasse: atual ? motor.descricao(atual, dia) : "",
    regulares: [{ valor: "", rotulo: "Não se aplica" }, ...cbs.map(comoOpcao)],
    regular: opcionais.regular ?? "",
    classesDoSeletivo: [{ valor: "", rotulo: "Automática" }, ...seletivo.map(comoOpcao)],
    classeDoSeletivo: opcionais.seletivoClasse ?? "",
    digitados: valoresDigitados(opcionais),
    monofasico: cstMonofasico(motor, cst, dia),
  };
}
