using System.Globalization;

namespace Bertoluchi.ReformaTributaria;

internal sealed partial class BaseDeDados
{
    private const string Instanciacao =
        "Error instantiating class 'br.gov.serpro.rtc.domain.model.dto.AliquotaResultadoDTO'";

    public DecimalExato? AliquotaAplicavel(string tributo, string data, string uf, string municipio)
    {
        var achadas = new List<DecimalExato?>();
        foreach (var referencia in Por("aliquotasReferencia", tributo))
        {
            if (!referencia.Vigente(data))
            {
                continue;
            }

            var antes = achadas.Count;
            foreach (var propria in Por("aliquotasPadrao", referencia.S("id")))
            {
                if (propria.S("uf") == uf && propria.S("municipio") == municipio && propria.Vigente(data))
                {
                    achadas.Add(Combinar(referencia, propria));
                }
            }

            if (achadas.Count == antes)
            {
                achadas.Add(Combinar(referencia, null));
            }
        }

        if (achadas.Contains(null))
        {
            throw ErroDeCalculo.NaoPrevisto(Instanciacao, 500);
        }

        return achadas.Count switch
        {
            0 => null,
            1 => achadas[0],
            var n => throw ErroDeCalculo.NaoPrevisto(
                string.Create(CultureInfo.InvariantCulture, $"Query did not return a unique result: {n} results were returned"),
                500),
        };
    }

    private static DecimalExato? Combinar(Linha referencia, Linha? propria)
    {
        if (referencia.D("valor") is not { Sinal: >= 0 } oficial)
        {
            return null;
        }

        if (propria is null)
        {
            return oficial;
        }

        var forma = propria.S("formaAplicacao");
        if (propria.D("valor") is not { } valor)
        {
            return forma.Length == 0 ? oficial : null;
        }

        DecimalExato? aplicavel = (valor.Sinal < 0, forma) switch
        {
            (false, "ACRESCIMO") => oficial + valor,
            (false, "DECRESCIMO") => oficial - valor,
            (false, "SUBSTITUICAO") => valor,
            _ => null,
        };
        return aplicavel is { Sinal: >= 0 } ? aplicavel : null;
    }
}
