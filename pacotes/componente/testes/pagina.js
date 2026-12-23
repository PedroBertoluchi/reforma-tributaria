import "../dist/index.js";

const parametros = new URLSearchParams(location.search);
const tag = document.querySelector("calculadora-reforma-tributaria");
for (const nome of ["tema", "modo", "codigo", "valor", "data", "cor-destaque"])
  if (parametros.has(nome)) tag.setAttribute(nome, parametros.get(nome));
if (parametros.has("tema")) document.body.className = parametros.get("tema");
window.eventos = [];
tag.addEventListener("calculo", (e) => window.eventos.push(e.detail));
