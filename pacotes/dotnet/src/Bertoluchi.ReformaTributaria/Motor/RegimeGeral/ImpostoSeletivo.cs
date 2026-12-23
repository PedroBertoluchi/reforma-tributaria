namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record ValorSeletivo(DecimalExato Base, DecimalExato Valor, DecimalExato? AdValorem, DecimalExato? AdRem);

internal sealed partial class Calculo
{
    private static ValorSeletivo CalcularSeletivo(Seletivo item, Linha t, TaxaSeletivo taxa)
    {
        var adValorem = taxa.AdValorem?.ComEscala(4).Fracao();
        var adRem = taxa.AdRem?.ComEscala(4);
        var v = new Variaveis
        {
            ["quantidade"] = item.Quantidade ?? default,
            ["baseCalculoInformada"] = item.BaseCalculo ?? default,
            ["impostoSeletivoInformado"] = item.ImpostoInformado ?? default,
            ["impostoSeletivoCalculado"] = default,
            ["aliquotaAdValorem"] = adValorem ?? default,
            ["aliquotaAdRem"] = adRem ?? default,
        };
        var baseCalculo = v.Avaliar(t.S("baseCalculo")).Fiscal();
        v["baseCalculo"] = baseCalculo;
        v["tributoCalculado"] = v.Avaliar(t.S("tributoCalculado")).Fiscal();
        var expressao = t.S("tributoDevido");
        var valor = expressao.Length == 0 ? default : v.Avaliar(expressao).Fiscal();
        return new ValorSeletivo(baseCalculo, valor, adValorem, adRem);
    }
}
