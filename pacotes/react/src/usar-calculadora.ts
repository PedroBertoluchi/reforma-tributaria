"use client";

import { useEffect, useState } from "react";
import type { Calculadora } from "@bertoluchi/reforma-tributaria";

/**
 * Carrega o motor sob demanda; devolve `null` enquanto carrega e relança na renderização a falha do carregamento.
 */
export function useCalculadora(): Calculadora | null {
  const [calculadora, definir] = useState<Calculadora | null>(null);

  useEffect(() => {
    let montado = true;
    import("@bertoluchi/reforma-tributaria").then(
      (motor) => {
        if (montado) definir(new motor.Calculadora());
      },
      (falha: unknown) => {
        if (montado)
          definir(() => {
            throw falha;
          });
      },
    );
    return () => {
      montado = false;
    };
  }, []);

  return calculadora;
}
