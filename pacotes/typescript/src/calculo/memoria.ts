import { vigente, type Base, type Linha } from "../nucleo/tabelas.js";

export function memoria(b: Base, cl: Linha, tratamento: Linha, data: string, valores: (norma: string) => Record<string, string>): string {
  const f = b.por("fundamentacoes", "classificacao", cl["id"]).find((l) => vigente(l, data));
  if (!f) throw b.erro("FundamentacaoClassificacaoNaoEncontrada", cl["id"], data);
  const texto = cl["memoriaCalculo"] as string | null;
  if (!texto || !texto.trim()) return "Texto de memória de cálculo não encontrado";
  const mapa: Record<string, string> = { tratamento: tratamento["descricao"] ?? "", ...valores(f["textoCurto"] ?? "") };
  return texto.replace(/\[([^\]]*)\]/g, (_, k: string) => (Object.hasOwn(mapa, k) ? mapa[k]! : ""));
}
