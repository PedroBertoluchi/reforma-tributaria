import type { ElementoCalculadora, EstadoCalculadora, DetalheCalculo } from "@bertoluchi/reforma-tributaria-componente";

import { PELE } from "./pele";
import { realcar } from "./realce";

const TAG = "calculadora-reforma-tributaria";
const PERCENTUAL = /^\d{1,3}(\.\d{1,4})?$/;
const CAMPOS: Record<keyof EstadoCalculadora, RegExp> = {
  codigo: /^\d{2,9}$/,
  tratamento: /^\d{6}$/,
  valor: /^\d{1,13}(\.\d{1,2})?$/,
  data: /^\d{4}-\d{2}-\d{2}$/,
  uf: /^[A-Z]{2}$/,
  municipio: /^\d{7}$/,
  seletivo: PERCENTUAL,
  quantidade: /^\d{1,13}(\.\d{1,4})?$/,
  cbs: PERCENTUAL,
  ibsEstadual: PERCENTUAL,
  ibsMunicipal: PERCENTUAL,
};
const DIGITADOS = ["seletivo", "quantidade", "cbs", "ibsEstadual", "ibsMunicipal"] as const;
const TEMAS = { auto: "automático", claro: "claro", escuro: "escuro" } as const;
type Tema = keyof typeof TEMAS;

const porId = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const calculadora = porId<ElementoCalculadora>("calculadora");
const previa = porId<ElementoCalculadora>("previa");
const barra = porId<HTMLButtonElement>("barra");
const compartilhar = porId("compartilhar");
const botaoLink = porId<HTMLButtonElement>("copiar-link");
const semLink = document.createElement("span");
semLink.textContent = "O link leva um produto, sem os ajustes do modo completo. Para o resto, copie o resultado.";
compartilhar.append(semLink);

function copiar(botao: HTMLButtonElement, texto: string): void {
  const rotulo = botao.dataset["rotulo"] ?? (botao.dataset["rotulo"] = botao.textContent ?? "");
  const avisar = (aviso: string) => {
    botao.textContent = aviso;
    setTimeout(() => (botao.textContent = rotulo), 2000);
  };
  if (!navigator.clipboard) avisar("Não deu para copiar");
  else navigator.clipboard.writeText(texto).then(() => avisar("Copiado"), () => avisar("Não deu para copiar"));
}

const botaoTema = porId<HTMLButtonElement>("tema");

function usarTema(tema: Tema): void {
  if (tema === "auto") delete document.documentElement.dataset["tema"];
  else document.documentElement.dataset["tema"] = tema;
  calculadora.setAttribute("tema", tema);
  botaoTema.dataset["tema"] = tema;
  botaoTema.setAttribute("aria-label", "Tema: " + TEMAS[tema]);
  botaoTema.title = "Tema: " + TEMAS[tema];
}

function temaGuardado(): Tema {
  const tema = document.documentElement.dataset["tema"];
  return tema === "claro" || tema === "escuro" ? tema : "auto";
}

usarTema(temaGuardado());
botaoTema.addEventListener("click", () => {
  const ordem = Object.keys(TEMAS) as Tema[];
  const tema = ordem[(ordem.indexOf(temaGuardado()) + 1) % ordem.length]!;
  usarTema(tema);
  try {
    localStorage.setItem("tema", tema);
  } catch {}
});

function lerFragmento(): Partial<EstadoCalculadora> | null {
  const partes = new URLSearchParams(location.hash.slice(1));
  if (!partes.has("codigo") && !partes.has("valor")) return null;
  const estado: Partial<EstadoCalculadora> = Object.fromEntries(DIGITADOS.map((campo) => [campo, ""]));
  for (const [campo, forma] of Object.entries(CAMPOS) as [keyof EstadoCalculadora, RegExp][]) {
    const texto = partes.get(campo);
    if (texto !== null && forma.test(texto)) estado[campo] = texto;
  }
  return estado;
}

function aplicarFragmento(): void {
  const estado = lerFragmento();
  if (estado) calculadora.definirEstado(estado);
}

function escreverFragmento(): void {
  const estado = calculadora.estado();
  const cabe = calculadora.cabeNoLink();
  const temCalculo = Boolean(estado.codigo || estado.valor || (!cabe && total));
  compartilhar.hidden = !temCalculo;
  botaoLink.hidden = !cabe;
  semLink.hidden = cabe;
  if (!temCalculo || !cabe) {
    if (lerFragmento()) history.replaceState(null, "", location.pathname + location.search);
    return;
  }
  const partes = new URLSearchParams();
  for (const campo of Object.keys(CAMPOS) as (keyof EstadoCalculadora)[]) {
    if (estado[campo]) partes.set(campo, estado[campo]);
  }
  history.replaceState(null, "", "#" + partes.toString());
}

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
let total = "";
let resultadoVisivel = true;

function desenharBarra(): void {
  const digitando = calculadora.shadowRoot?.activeElement instanceof HTMLInputElement;
  barra.hidden = !total || resultadoVisivel || digitando;
  if (total) barra.textContent = "Imposto: " + total;
}

void customElements.whenDefined(TAG).then(() => {
  const pele = new CSSStyleSheet();
  pele.replaceSync(PELE);
  calculadora.shadowRoot?.adoptedStyleSheets.push(pele);
  const resultado = calculadora.shadowRoot?.querySelector(".saida");
  if (resultado) {
    new IntersectionObserver(([entrada]) => {
      resultadoVisivel = Boolean(entrada?.isIntersecting);
      desenharBarra();
    }).observe(resultado);
    barra.addEventListener("click", () => resultado.scrollIntoView({ block: "start" }));
    calculadora.shadowRoot?.addEventListener("focusin", desenharBarra);
    calculadora.shadowRoot?.addEventListener("focusout", () => setTimeout(desenharBarra));
  }
  calculadora.addEventListener("calculo", (evento) => {
    const { resumo } = (evento as CustomEvent<DetalheCalculo>).detail;
    total = resumo.total ? moeda.format(resumo.total as Intl.StringNumericLiteral) : "";
    escreverFragmento();
    desenharBarra();
  });
  calculadora.addEventListener("input", escreverFragmento);
  calculadora.addEventListener("click", () => setTimeout(escreverFragmento));
  aplicarFragmento();
  window.addEventListener("hashchange", aplicarFragmento);
});

botaoLink.addEventListener("click", (evento) => {
  escreverFragmento();
  copiar(evento.currentTarget as HTMLButtonElement, location.href);
});

const abas = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];

function escolherAba(aba: HTMLButtonElement): void {
  for (const outra of abas) {
    const marcada = outra === aba;
    outra.setAttribute("aria-selected", String(marcada));
    outra.tabIndex = marcada ? 0 : -1;
    porId(outra.getAttribute("aria-controls")!).hidden = !marcada;
  }
}

for (const [indice, aba] of abas.entries()) {
  aba.addEventListener("click", () => escolherAba(aba));
  aba.addEventListener("keydown", (evento) => {
    const destino = { ArrowRight: indice + 1, ArrowLeft: indice - 1, Home: 0, End: abas.length - 1 }[evento.key];
    if (destino === undefined) return;
    evento.preventDefault();
    const proxima = abas[(destino + abas.length) % abas.length]!;
    escolherAba(proxima);
    proxima.focus();
  });
}

for (const botao of document.querySelectorAll<HTMLButtonElement>("button[data-copiar]")) {
  botao.addEventListener("click", () => copiar(botao, porId(botao.dataset["copiar"]!).textContent ?? ""));
}

const escolhas = { tema: porId<HTMLSelectElement>("previa-tema"), modo: porId<HTMLSelectElement>("previa-modo"), codigo: porId<HTMLSelectElement>("previa-codigo") };

const caixas = [...document.querySelectorAll<HTMLPreElement>(".bloco pre")];

function marcarRolagem(): void {
  for (const caixa of caixas) caixa.closest(".bloco")!.classList.toggle("rola", caixa.scrollWidth > caixa.clientWidth + 1);
}

const observadorDeCaixas = new ResizeObserver(marcarRolagem);
for (const caixa of caixas) observadorDeCaixas.observe(caixa);

const larga = window.matchMedia("(min-width: 900px)");

function ajustarPerguntas(): void {
  for (const pergunta of document.querySelectorAll<HTMLDetailsElement>("details.pergunta")) {
    pergunta.open = larga.matches;
    pergunta.querySelector("summary")!.tabIndex = larga.matches ? -1 : 0;
  }
}

larga.addEventListener("change", ajustarPerguntas);
ajustarPerguntas();

function atualizarPrevia(): void {
  const tema = escolhas.tema.value;
  const modo = escolhas.modo.value;
  const codigo = escolhas.codigo.value;
  previa.setAttribute("tema", tema);
  previa.setAttribute("modo", modo);
  previa.setAttribute("codigo", codigo);
  porId("quadro-previa").dataset["tema"] = tema;
  const atributos = [["tema", tema], ["modo", modo === "simples" ? "" : modo], ["codigo", codigo]] as const;
  for (const bloco of document.querySelectorAll<HTMLElement>("code[data-modelo]")) {
    const maiuscula = bloco.dataset["estilo"] === "pascal";
    const texto = atributos
      .filter(([, v]) => v)
      .map(([nome, v]) => `${maiuscula ? nome[0]!.toUpperCase() + nome.slice(1) : nome}="${v}"`)
      .join(" ");
    const codigoNovo = bloco.dataset["modelo"]!.replace(maiuscula ? 'Tema="auto"' : 'tema="auto"', () => texto);
    bloco.innerHTML = realcar(codigoNovo, bloco.dataset["linguagem"]!);
  }
  marcarRolagem();
}

for (const escolha of Object.values(escolhas)) escolha.addEventListener("change", atualizarPrevia);
atualizarPrevia();
