"use client";

import { createElement, useEffect, useRef, useState, type ReactElement } from "react";
import type { CalculoRealizado, PropriedadesDaCalculadora } from "./tipos.js";

/** A calculadora como componente React; a tag só é registrada no navegador e a falha ao carregá-la é relançada. */
export function Calculadora({
  tema,
  modo,
  codigo,
  valor,
  data,
  corDestaque,
  exemplos,
  aoCalcular,
  className,
  style,
}: PropriedadesDaCalculadora): ReactElement {
  const elemento = useRef<HTMLElement>(null);
  const ouvinte = useRef(aoCalcular);
  const atributos: Record<string, string | true | undefined> = {
    tema,
    modo,
    codigo,
    valor,
    data,
    "cor-destaque": corDestaque,
    exemplos: exemplos || undefined,
  };
  const [iniciais] = useState(atributos);
  const aplicados = useRef<typeof atributos>({});
  const [, relancar] = useState<null>(null);

  useEffect(() => {
    ouvinte.current = aoCalcular;
    const tag = elemento.current;
    for (const [nome, informado] of Object.entries(atributos)) {
      if (informado === aplicados.current[nome]) continue;
      const texto = informado === true ? "" : informado;
      if (texto == null) tag?.removeAttribute(nome);
      else if (tag?.getAttribute(nome) !== texto) tag?.setAttribute(nome, texto);
    }
    aplicados.current = atributos;
  });

  useEffect(() => {
    const tag = elemento.current;
    const receber = (evento: Event) => ouvinte.current?.((evento as CustomEvent<CalculoRealizado>).detail);
    tag?.addEventListener("calculo", receber);
    const atual = (tag as (HTMLElement & { ultimoCalculo?(): CalculoRealizado }) | null)?.ultimoCalculo?.();
    if (atual?.saida || atual?.resumo.percentual) ouvinte.current?.(atual);
    import("@bertoluchi/reforma-tributaria-componente").catch((falha: unknown) =>
      relancar(() => {
        throw falha;
      }),
    );
    return () => tag?.removeEventListener("calculo", receber);
  }, []);

  return createElement("calculadora-reforma-tributaria", {
    ref: elemento,
    ...iniciais,
    class: className,
    style,
  });
}
