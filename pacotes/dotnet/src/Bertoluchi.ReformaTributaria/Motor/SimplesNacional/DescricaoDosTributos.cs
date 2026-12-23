using System.Globalization;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal static class DescricaoDosTributos
{
    public static TributosDoSimples Identificar(TipoDeReceita receita, DecimalExato receitaBruta) => new()
    {
        VRBSNitem = receitaBruta.EmMoeda(),
        TpRBSN = long.Parse(receita.Codigo, CultureInfo.InvariantCulture),
        TpRBSNDescricao = receita.Descricao,
    };

    public static TributosDoSimples Descrever(
        InsumoDaConta insumo, ParDeAliquotas aliquotas, DecimalExato receitaBruta, ImpostosDoItem impostos)
    {
        var (baseDeCalculo, ibs, cbs, seletivo) = impostos;
        var total = cbs.Devido + (ibs?.Devido ?? DecimalExato.Zero) + (seletivo ?? DecimalExato.Zero);
        string Memorizar(DecimalExato? aliquota, ValorDoTributo valor) =>
            Memoria(insumo.Receita.Descricao, receitaBruta, baseDeCalculo, aliquota, valor);

        return Identificar(insumo.Receita, receitaBruta) with
        {
            VBC = baseDeCalculo.EmMoeda(),
            PIBSSN = insumo.Regime.GeraIbs ? aliquotas.Ibs?.EmAliquota() : null,
            VIBSSN = ibs?.Devido.EmMoeda(),
            VIBSPendSusp = ibs?.Pendente.EmMoeda(),
            PCBSSN = aliquotas.Cbs?.EmAliquota(),
            VCBSSN = cbs.Devido.EmMoeda(),
            VCBSPendSusp = cbs.Pendente.EmMoeda(),
            IS = seletivo is { } imposto ? new SeletivoDoSimples { Valor = imposto.EmMoeda() } : null,
            TotalItem = total.EmMoeda(),
            MemoriaCalculo = new MemoriaDoSimples
            {
                Cbs = Memorizar(aliquotas.Cbs, cbs),
                Ibs = ibs is null ? null : Memorizar(aliquotas.Ibs, ibs),
            },
        };
    }

    private static string Memoria(
        string descricao,
        DecimalExato receitaBruta,
        DecimalExato baseDeCalculo,
        DecimalExato? aliquota,
        ValorDoTributo valor)
    {
        static string Dinheiro(DecimalExato quantia) => quantia.Brasileiro(2, 2);
        var percentual = (aliquota ?? DecimalExato.Zero).Brasileiro(2, 4);
        return $"Receita bruta do Simples Nacional de R$ {Dinheiro(receitaBruta)} ({descricao}). "
            + $"A base de cálculo utilizada é de R$ {Dinheiro(baseDeCalculo)}, "
            + $"com alíquota efetiva de {percentual}%. "
            + $"Valor devido de R$ {Dinheiro(valor.Devido)} e pendente/suspenso de R$ {Dinheiro(valor.Pendente)}.";
    }
}
