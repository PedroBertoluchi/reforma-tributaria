import type { ElementoCalculadora } from "@bertoluchi/reforma-tributaria-componente";
import { ligarAbas } from "./abas";
import { ligarCompartilhamento } from "./compartilhar";
import { copiar } from "./copiar";
import { porId } from "./pagina";
import { ligarPrevia, mostrarPreviaDe } from "./previa";
import { ligarTema } from "./tema";

const calculadora = porId<ElementoCalculadora>("calculadora");

ligarTema(calculadora);
ligarAbas(mostrarPreviaDe);
ligarPrevia();

for (const botao of document.querySelectorAll<HTMLButtonElement>("button[data-copiar]")) {
  const codigo = porId(botao.dataset["copiar"] ?? "");
  botao.addEventListener("click", () => void copiar(botao, codigo.textContent ?? ""));
}

await customElements.whenDefined(calculadora.localName);
ligarCompartilhamento(calculadora);
