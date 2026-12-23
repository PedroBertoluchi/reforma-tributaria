import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { Calculadora, useCalculadora } from "../dist/index.js";

test("renderiza a tag no servidor sem registrar nada", () => {
  const html = renderToString(
    createElement(Calculadora, {
      tema: "escuro",
      modo: "completo",
      codigo: "10063021",
      valor: "100.00",
      data: "2027-01-05",
      corDestaque: "#0a6655",
      exemplos: true,
      className: "caixa",
    }),
  );
  assert.equal(
    html,
    '<calculadora-reforma-tributaria tema="escuro" modo="completo" codigo="10063021" valor="100.00" ' +
      'data="2027-01-05" cor-destaque="#0a6655" exemplos="" class="caixa"></calculadora-reforma-tributaria>',
  );
});

test("omite o que não foi informado", () => {
  assert.equal(
    renderToString(createElement(Calculadora, {})),
    "<calculadora-reforma-tributaria></calculadora-reforma-tributaria>",
  );
});

test("o hook devolve nulo no servidor", () => {
  const Sonda = () => createElement("p", null, String(useCalculadora()));
  assert.equal(renderToString(createElement(Sonda)), "<p>null</p>");
});

test("os módulos com hook declaram use client na primeira linha", () => {
  for (const arquivo of ["index.js", "calculadora.js", "usar-calculadora.js"]) {
    assert.match(readFileSync(new URL(`../dist/${arquivo}`, import.meta.url), "utf8"), /^"use client";/);
  }
});
