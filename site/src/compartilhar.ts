import type { ElementoCalculadora } from "@bertoluchi/reforma-tributaria-componente";
import { copiar } from "./copiar";
import { gravarCalculoNoEndereco, lerCalculoDoEndereco, tirarCalculoDoEndereco } from "./endereco";
import { porId } from "./pagina";

export function ligarCompartilhamento(calculadora: ElementoCalculadora): void {
  const botao = porId<HTMLButtonElement>("copiar-link");
  const explicacao = porId("sem-link");

  const atualizar = (): void => {
    const estado = calculadora.estado();
    const cabe = calculadora.cabeNoLink();
    const temVenda = Boolean(estado.codigo || estado.valor);
    botao.hidden = !calculadora.ultimoCalculo().resumo.total || !cabe;
    explicacao.hidden = cabe;
    if (temVenda && cabe) gravarCalculoNoEndereco(estado);
    else tirarCalculoDoEndereco();
  };

  const mostrarResultado = (): void => {
    if (!calculadora.ultimoCalculo().resumo.total) return;
    calculadora.shadowRoot?.querySelector(".saida")?.scrollIntoView({ block: "start" });
  };

  const abrir = (): void => {
    const estado = lerCalculoDoEndereco();
    if (!estado) return;
    calculadora.definirEstado(estado);
    mostrarResultado();
  };

  calculadora.addEventListener("calculo", atualizar);
  calculadora.addEventListener("input", atualizar);
  calculadora.addEventListener("click", () => {
    const endereco = location.hash;
    setTimeout(() => location.hash === endereco && atualizar());
  });
  window.addEventListener("hashchange", abrir);
  botao.addEventListener("click", () => {
    atualizar();
    void copiar(botao, location.href);
  });
  abrir();
}
