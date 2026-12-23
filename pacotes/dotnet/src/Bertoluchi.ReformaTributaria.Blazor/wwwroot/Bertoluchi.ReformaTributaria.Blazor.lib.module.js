function registrar() {
  if (document.querySelector("calculadora-reforma-tributaria")) import("./componente/index.js");
}

export function afterWebStarted(blazor) {
  registrar();
  blazor.addEventListener("enhancedload", registrar);
}
