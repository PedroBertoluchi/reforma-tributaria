using System.Globalization;

namespace Bertoluchi.ReformaTributaria.Motor.Pedagio;

internal static class CalculoDoPedagio
{
    public const string Rota = "/api/calculadora/pedagio";
    public const int CasasDaMoeda = 2;

    private const int CasasDaAliquotaEfetiva = 4;
    private static readonly DecimalExato Centavo = new(1, CasasDaMoeda);

    private sealed record TrechoTributado(
        long Numero, long Municipio, string Uf, DecimalExato Extensao, PorTributo<DecimalExato> Aliquotas);

    public static PedagioCalculado Calcular(Nucleo nucleo, ObjetoDeEntrada entrada)
    {
        var operacao = LeituraDoPedagio.Ler(entrada);
        var informados = Conferir(nucleo, operacao);
        var data = DataIso.Texto(operacao.Emissao.Data);
        var extensaoTotal = Somar(informados.Select(trecho => trecho.Extensao));
        var tributados = informados
            .OrderBy(trecho => trecho.Numero)
            .Select(trecho => Tributar(nucleo, trecho, data))
            .ToArray();
        var trechos = Apurar(operacao.BaseDeCalculo, extensaoTotal, tributados);
        return new PedagioCalculado
        {
            BaseCalculo = operacao.BaseDeCalculo,
            CClassTrib = operacao.ClassificacaoTributaria,
            Cst = operacao.Cst,
            DataHoraEmissao = operacao.Emissao.Texto,
            ExtensaoTotal = extensaoTotal,
            MunicipioOrigem = operacao.MunicipioOrigem,
            Total = Totalizar(operacao.BaseDeCalculo, trechos),
            Trechos = trechos,
            UfMunicipioOrigem = operacao.UfOrigem,
        };
    }

    private static Trecho[] Conferir(Nucleo nucleo, PedagioInformado operacao)
    {
        var numeros = new HashSet<long>();
        foreach (var trecho in operacao.Trechos)
        {
            if (trecho is null)
            {
                throw ErroDeCalculo.Interno("");
            }

            if (!numeros.Add(trecho.Numero))
            {
                throw nucleo.CampoInvalido(
                    "Número de trecho duplicado: " + trecho.Numero.ToString(CultureInfo.InvariantCulture));
            }
        }

        nucleo.ValidarMunicipio(operacao.MunicipioOrigem, operacao.UfOrigem);
        Trecho[] conferidos = [.. operacao.Trechos.OfType<Trecho>()];
        foreach (var trecho in conferidos)
        {
            nucleo.ValidarMunicipio(trecho.Municipio, trecho.Uf);
        }

        return conferidos;
    }

    private static TrechoTributado Tributar(Nucleo nucleo, Trecho trecho, string data)
    {
        var uf = nucleo.CodigoDaUf(trecho.Uf);
        var municipio = trecho.Municipio.ToString(CultureInfo.InvariantCulture);
        DecimalExato Fracao(Tributo tributo, string daUf, string doMunicipio) =>
            nucleo.AliquotaPadrao(tributo.Id(), daUf, doMunicipio, data).MoverPontoEsquerda(2);

        var aliquotas = new PorTributo<DecimalExato>(
            Fracao(Tributo.Cbs, "", ""), Fracao(Tributo.IbsUf, uf, ""), Fracao(Tributo.IbsMun, "", municipio));
        return new TrechoTributado(trecho.Numero, trecho.Municipio, trecho.Uf, trecho.Extensao, aliquotas);
    }

    private static TrechoCalculado[] Apurar(
        DecimalExato baseDeCalculo, DecimalExato extensaoTotal, TrechoTributado[] trechos)
    {
        DecimalExato[] Distribuir(Func<PorTributo<DecimalExato>, DecimalExato> aliquota) => Ratear([.. trechos
            .Select(trecho => baseDeCalculo * aliquota(trecho.Aliquotas) * trecho.Extensao / extensaoTotal)]);

        var parcelas = new PorTributo<DecimalExato[]>(
            Distribuir(aliquotas => aliquotas.Cbs),
            Distribuir(aliquotas => aliquotas.IbsUf),
            Distribuir(aliquotas => aliquotas.IbsMun));

        TrechoCalculado Calculado(TrechoTributado trecho, int posicao)
        {
            TributoDoTrecho DoTributo(DecimalExato aliquota, DecimalExato valor) => new()
            {
                Aliquota = aliquota.MoverPontoDireita(2),
                AliquotaEfetiva = (aliquota * trecho.Extensao / extensaoTotal)
                    .MoverPontoDireita(2)
                    .ComEscala(CasasDaAliquotaEfetiva),
                TributoCalculado = valor,
            };

            return new TrechoCalculado
            {
                BaseCalculo = baseDeCalculo,
                Cbs = DoTributo(trecho.Aliquotas.Cbs, parcelas.Cbs[posicao]),
                ExtensaoTrecho = trecho.Extensao,
                IbsEstadual = DoTributo(trecho.Aliquotas.IbsUf, parcelas.IbsUf[posicao]),
                IbsMunicipal = DoTributo(trecho.Aliquotas.IbsMun, parcelas.IbsMun[posicao]),
                Municipio = trecho.Municipio,
                Numero = trecho.Numero,
                Uf = trecho.Uf,
            };
        }

        return [.. trechos.Select(Calculado)];
    }

    private static TotaisDoPedagio Totalizar(DecimalExato baseDeCalculo, TrechoCalculado[] trechos)
    {
        var baseEscrita = baseDeCalculo.EmMoeda();
        ValoresDoPedagio DoTributo(Func<TrechoCalculado, TributoDoTrecho> tributo)
        {
            var valor = Somar(trechos.Select(trecho => tributo(trecho).TributoCalculado)).EmMoeda();
            return new ValoresDoPedagio
            {
                BaseCalculo = baseEscrita,
                ValorApurado = valor,
                ValorDevido = valor,
                ValorTributo = valor,
            };
        }

        return new TotaisDoPedagio
        {
            CbsTotal = DoTributo(trecho => trecho.Cbs),
            IbsEstadualTotal = DoTributo(trecho => trecho.IbsEstadual),
            IbsMunicipalTotal = DoTributo(trecho => trecho.IbsMunicipal),
        };
    }

    private static DecimalExato[] Ratear(DecimalExato[] exatas)
    {
        var total = Somar(exatas).ComEscala(CasasDaMoeda);
        var parcelas = exatas.Select(exata => exata.Truncar(CasasDaMoeda)).ToArray();
        var maioresRestos = Enumerable.Range(0, exatas.Length)
            .OrderByDescending(i => exatas[i] - exatas[i].Truncar(CasasDaMoeda))
            .ToArray();
        var centavosQueFaltam = (int)(total - Somar(parcelas)).ComEscala(CasasDaMoeda).Valor;
        for (var k = 0; k < centavosQueFaltam; k++)
        {
            parcelas[maioresRestos[k % maioresRestos.Length]] += Centavo;
        }

        return parcelas;
    }

    private static DecimalExato Somar(IEnumerable<DecimalExato> valores) =>
        valores.Aggregate(DecimalExato.Zero, (soma, valor) => soma + valor);
}
