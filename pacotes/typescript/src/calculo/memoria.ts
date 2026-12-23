import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";
import type { Enquadramento } from "./classificar.js";

export function memoria(
  tabelas: TabelasDoMotor,
  { classificacao, tratamento }: Enquadramento,
  data: string,
  valores: (norma: string) => Record<string, string>,
): string {
  const fundamentacao = tabelas
    .por("fundamentacoes", "classificacao", classificacao.id)
    .find((linha) => vigente(linha, data));
  if (!fundamentacao) throw tabelas.erro("FundamentacaoClassificacaoNaoEncontrada", classificacao.id, data);
  const texto = classificacao.memoriaCalculo;
  if (!texto || !texto.trim()) return "Texto de memória de cálculo não encontrado";
  const mapa: Record<string, string> = {
    tratamento: tratamento.descricao ?? "",
    ...valores(fundamentacao.textoCurto ?? ""),
  };
  return texto.replace(/\[([^\]]*)\]/g, (_, marcador: string) =>
    Object.hasOwn(mapa, marcador) ? mapa[marcador]! : "",
  );
}
