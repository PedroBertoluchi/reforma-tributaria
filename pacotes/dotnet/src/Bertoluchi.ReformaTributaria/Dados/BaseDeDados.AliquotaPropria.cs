using System.Globalization;

namespace Bertoluchi.ReformaTributaria;

internal sealed partial class BaseDeDados
{
    private const string Instanciacao =
        "Error instantiating class 'br.gov.serpro.rtc.domain.model.dto.AliquotaResultadoDTO'";

    public DecimalExato? AliquotaAplicavel(string tributo, string data, string uf, string municipio)
    {
        var achadas = new List<DecimalExato?>();
        foreach (var referencia in AliquotasReferencia.Por(tributo).Vigentes(data))
        {
            var antes = achadas.Count;
            foreach (var propria in AliquotasPadrao.Por(referencia.Id).Vigentes(data))
            {
                if ((propria.Uf ?? "") == uf && (propria.Municipio ?? "") == municipio)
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
            throw ErroDeCalculo.Interno(Instanciacao);
        }

        return achadas.Count switch
        {
            0 => null,
            1 => achadas[0],
            var quantidade => throw ErroDeCalculo.Interno(string.Create(
                CultureInfo.InvariantCulture,
                $"Query did not return a unique result: {quantidade} results were returned")),
        };
    }

    private static DecimalExato? Combinar(AliquotaDaBase referencia, AliquotaDoEnte? propria)
    {
        if (referencia.Valor is not { Sinal: >= 0 } oficial)
        {
            return null;
        }

        if (propria is null)
        {
            return oficial;
        }

        var forma = propria.FormaDeAplicacao;
        if (propria.Valor is not { } valor)
        {
            return forma is null ? oficial : null;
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
