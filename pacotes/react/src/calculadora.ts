"use client";

import { createElement, useEffect, useRef, useState, type ReactElement } from "react";
import type { CalculoRealizado, PropriedadesDaCalculadora } from "./tipos.js";

export function Calculadora({ tema, modo, codigo, valor, data, corDestaque, exemplos, aoCalcular, className, style }: PropriedadesDaCalculadora): ReactElement {
  const elemento = useRef<HTMLElement>(null);
  const ouvinte = useRef(aoCalcular);
  const atributos: Record<string, string | true | undefined> = {
    tema: tema ?? undefined,
    modo: modo ?? undefined,
    codigo: codigo ?? undefined,
    valor: valor ?? undefined,
    data: data ?? undefined,
    "cor-destaque": corDestaque ?? undefined,
    exemplos: exemplos || undefined,
  };
  const [iniciais] = useState(atributos);
  const aplicados = useRef<typeof atributos>({});

  useEffect(() => {
    ouvinte.current = aoCalcular;
    const no = elemento.current;
    for (const [nome, informado] of Object.entries(atributos)) {
      if (informado === aplicados.current[nome]) continue;
      const texto = informado === true ? "" : informado;
      if (texto === undefined) no?.removeAttribute(nome);
      else if (no?.getAttribute(nome) !== texto) no?.setAttribute(nome, texto);
    }
    aplicados.current = atributos;
  });

  useEffect(() => {
    const no = elemento.current;
    const receber = (evento: Event) => ouvinte.current?.((evento as CustomEvent<CalculoRealizado>).detail);
    no?.addEventListener("calculo", receber);
    const atual = (no as (HTMLElement & { ultimoCalculo?(): CalculoRealizado }) | null)?.ultimoCalculo?.();
    if (atual?.saida || atual?.resumo.percentual) ouvinte.current?.(atual);
    void import("@bertoluchi/reforma-tributaria-componente");
    return () => no?.removeEventListener("calculo", receber);
  }, []);

  return createElement("calculadora-reforma-tributaria", {
    ref: elemento,
    ...iniciais,
    class: className,
    style,
  });
}
