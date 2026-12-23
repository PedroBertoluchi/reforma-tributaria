import { Calculadora } from "@bertoluchi/reforma-tributaria-react";

export default function Pagina() {
  return (
    <Calculadora
      tema="auto"
      aoCalcular={({ resumo }) => console.log(resumo.total)}
    />
  );
}
