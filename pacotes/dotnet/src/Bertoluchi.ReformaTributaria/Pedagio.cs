using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal static class Pedagio
{
    private const int LimiteDeTrechos = 2000;

    private sealed record Trecho(long? Numero, long? Municipio, string? Uf, DecimalExato? Extensao, bool Nulo = false);

    private static long? Municipio(Objeto e, string campo)
    {
        var v = e.Inteiro(campo, true);
        e.Obrigatorio(campo, v);
        e.Faixa(campo, v, 0, 9999999);
        return v;
    }

    private static string? Texto(Objeto e, string campo, int tamanho)
    {
        var v = e.Texto(campo);
        e.Obrigatorio(campo, v);
        e.Tamanho(campo, v, tamanho);
        return v;
    }

    private static Trecho LerTrecho(Objeto t)
    {
        if (t.Nulo)
        {
            return new Trecho(0, 0, null, null, true);
        }

        var numero = t.Inteiro("numero");
        t.Obrigatorio("numero", numero);
        t.Faixa("numero", numero, 1, long.MaxValue);
        var extensao = t.Numero("extensao");
        t.Obrigatorio("extensao", extensao);
        return new Trecho(numero, Municipio(t, "municipio"), Texto(t, "uf", 2), extensao);
    }

    public static void Calcular(Nucleo nucleo, Objeto e, Utf8JsonWriter s)
    {
        var emissao = e.DataHora("dataHoraEmissao");
        e.Obrigatorio("dataHoraEmissao", emissao);
        var origem = Municipio(e, "codigoMunicipioOrigem");
        var ufOrigem = Texto(e, "ufMunicipioOrigem", 2);
        var cst = Texto(e, "cst", 3);
        var classificacao = Texto(e, "cClassTrib", 6);
        var baseLida = e.NaoNegativo("baseCalculo");
        e.Obrigatorio("baseCalculo", baseLida);
        e.Digitos("baseCalculo", baseLida, 13, 2);
        if (e.Total("trechos") > LimiteDeTrechos)
        {
            throw ErroDeCalculo.NaoPrevisto("JSON parse error: Quantidade de trechos acima do limite");
        }

        var lidos = e.Lista("trechos");
        if (lidos is null or { Count: 0 })
        {
            e.Violar("trechos", "não deve estar vazio");
        }

        var trechos = lidos?.Select(LerTrecho).ToList() ?? [];
        e.Validacao.Concluir();

        var vistos = new HashSet<long>();
        foreach (var t in trechos)
        {
            if (t.Nulo)
            {
                throw ErroDeCalculo.NaoPrevisto("", 500);
            }

            if (!vistos.Add(t.Numero!.Value))
            {
                throw nucleo.CampoInvalido("Número de trecho duplicado: " + t.Numero.Value.ToString(CultureInfo.InvariantCulture));
            }
        }

        nucleo.ValidarMunicipio(origem!.Value, ufOrigem!);
        trechos.ForEach(t => nucleo.ValidarMunicipio(t.Municipio!.Value, t.Uf!));
        trechos = [.. trechos.OrderBy(t => t.Numero)];

        var data = ConsultaData.Texto(emissao!.Value.Data);
        var total = trechos.Aggregate(DecimalExato.Zero, (soma, t) => soma + t.Extensao!.Value);
        var aliquotas = trechos.Select(t =>
        {
            var uf = nucleo.CodigoDaUf(t.Uf!);
            return new[]
            {
                nucleo.AliquotaPadrao("2", "", "", data).MoverPontoEsquerda(2),
                nucleo.AliquotaPadrao("3", uf, "", data).MoverPontoEsquerda(2),
                nucleo.AliquotaPadrao("4", "", t.Municipio!.Value.ToString(CultureInfo.InvariantCulture), data).MoverPontoEsquerda(2),
            };
        }).ToList();
        var baseCalculo = baseLida!.Value;
        var parcelas = Enumerable.Range(0, 3).Select(tributo => Ratear(
            [.. trechos.Select((t, i) => baseCalculo * aliquotas[i][tributo] * t.Extensao!.Value / total)])).ToList();

        s.WriteStartObject();
        s.Numero("baseCalculo", baseCalculo);
        s.WriteString("cClassTrib", classificacao);
        s.WriteString("cst", cst);
        s.WriteString("dataHoraEmissao", emissao.Value.Texto);
        s.Numero("extensaoTotal", total);
        s.WriteNumber("municipioOrigem", origem.Value);
        s.WriteStartObject("total");
        string[] nomesTotais = ["cbsTotal", "ibsEstadualTotal", "ibsMunicipalTotal"];
        var baseTexto = baseCalculo.ComEscala(2).TextoSimples();
        for (var tributo = 0; tributo < 3; tributo++)
        {
            var valor = parcelas[tributo].Aggregate(DecimalExato.Zero, (a, b) => a + b).ComEscala(2).TextoSimples();
            s.WriteStartObject(nomesTotais[tributo]);
            s.WriteString("baseCalculo", baseTexto);
            s.WriteString("valorApurado", valor);
            s.WriteString("valorDevido", valor);
            s.WriteString("valorTributo", valor);
            s.WriteEndObject();
        }

        s.WriteEndObject();
        s.WriteStartArray("trechos");
        string[] nomes = ["cbs", "ibsEstadual", "ibsMunicipal"];
        for (var i = 0; i < trechos.Count; i++)
        {
            var t = trechos[i];
            var extensao = t.Extensao!.Value;
            void Tributo(int tributo)
            {
                s.WriteStartObject(nomes[tributo]);
                s.Numero("aliquota", aliquotas[i][tributo].MoverPontoDireita(2));
                s.Numero("aliquotaEfetiva", (aliquotas[i][tributo] * extensao / total).MoverPontoDireita(2).ComEscala(4));
                s.Numero("tributoCalculado", parcelas[tributo][i]);
                s.WriteEndObject();
            }

            s.WriteStartObject();
            s.Numero("baseCalculo", baseCalculo);
            Tributo(0);
            s.Numero("extensaoTrecho", extensao);
            Tributo(1);
            Tributo(2);
            s.WriteNumber("municipio", t.Municipio!.Value);
            s.WriteNumber("numero", t.Numero!.Value);
            s.WriteString("uf", t.Uf);
            s.WriteEndObject();
        }

        s.WriteEndArray();
        s.WriteString("ufMunicipioOrigem", ufOrigem);
        s.WriteEndObject();
    }

    private static DecimalExato[] Ratear(DecimalExato[] exatas)
    {
        var total = exatas.Aggregate(DecimalExato.Zero, (a, b) => a + b).ComEscala(2);
        var parcelas = exatas.Select(x => x.Truncar(2)).ToArray();
        var ordem = Enumerable.Range(0, exatas.Length).OrderByDescending(i => exatas[i] - exatas[i].Truncar(2)).ToArray();
        var faltam = (int)(total - parcelas.Aggregate(DecimalExato.Zero, (a, b) => a + b)).ComEscala(2).Valor;
        for (var k = 0; k < faltam; k++)
        {
            var posicao = ordem[k % ordem.Length];
            parcelas[posicao] += new DecimalExato(1, 2);
        }

        return parcelas;
    }
}
