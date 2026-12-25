import type { Recibo } from "../avaliacao/recibo.js";
import { criar, marcarFoco } from "./dom.js";

const ROTULO_COPIAR = "Copiar resultado";
const ROTULO_DOS_ARQUIVOS = "Arquivos para o seu sistema (JSON)";
const TEMPO_DA_CONFIRMACAO = 2000;
const TEMPO_DO_DOWNLOAD = 1000;

function botaoCopiar(texto: string): HTMLButtonElement {
  const botao = marcarFoco("copiar", criar("button", { type: "button", class: "cheio" }, ROTULO_COPIAR));
  const restaurar = () => {
    botao.textContent = ROTULO_COPIAR;
    botao.style.flex = "";
  };
  const confirmar = () => {
    botao.style.flex = "0 0 " + botao.getBoundingClientRect().width + "px";
    botao.textContent = "Copiado";
    setTimeout(restaurar, TEMPO_DA_CONFIRMACAO);
  };
  const falhar = () => {
    botao.textContent = "Não deu para copiar";
    setTimeout(restaurar, TEMPO_DA_CONFIRMACAO);
  };
  botao.addEventListener("click", () => {
    if (navigator.clipboard) void navigator.clipboard.writeText(texto).then(confirmar, falhar);
    else falhar();
  });
  return botao;
}

function baixar(arquivo: string, dados: unknown): void {
  const json = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(json);
  criar("a", { href: url, download: arquivo }).click();
  setTimeout(() => URL.revokeObjectURL(url), TEMPO_DO_DOWNLOAD);
}

const botaoExportar = (rotulo: string, arquivo: string, dados: unknown): HTMLButtonElement =>
  marcarFoco(arquivo, criar("button", { type: "button", onclick: () => baixar(arquivo, dados) }, rotulo));

export const botoesDoRecibo = ({ textoParaCopiar }: Recibo): HTMLButtonElement[] =>
  textoParaCopiar === null ? [] : [botaoCopiar(textoParaCopiar)];

export interface ArquivosNaTela {
  aberto: boolean;
  alternar: (aberto: boolean) => void;
}

export function arquivosDoRecibo({ exportacao }: Recibo, { aberto, alternar }: ArquivosNaTela): HTMLElement | null {
  if (!exportacao) return null;
  const detalhes = criar(
    "details",
    { class: "arquivos", open: aberto },
    marcarFoco("arquivos", criar("summary", {}, ROTULO_DOS_ARQUIVOS)),
    criar(
      "div",
      {},
      botaoExportar("Exportar entrada (JSON)", "entrada.json", exportacao.entrada),
      botaoExportar("Exportar saída (JSON)", "saida.json", exportacao.saida),
    ),
  );
  detalhes.addEventListener("toggle", () => alternar(detalhes.open));
  return detalhes;
}
