namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal static class Totalizacao
{
    public static TotalDoSimples? Totalizar(IReadOnlyList<TributosApurados> itens)
    {
        if (itens.Count == 0)
        {
            return null;
        }

        var ibs = Somar(itens.Select(item => item.Impostos?.Ibs?.Devido));
        var cbs = Somar(itens.Select(item => item.Impostos?.Cbs.Devido));
        var seletivo = Somar(itens.Select(item => item.Impostos?.Seletivo));
        return new TotalDoSimples
        {
            VRBSNtot = itens.Select(item => item.ReceitaBruta).Aggregate((soma, valor) => soma + valor).EmMoeda(),
            VBC = Somar(itens.Select(item => item.Impostos?.BaseDeCalculo))?.EmMoeda(),
            VIBSSNtot = ibs?.EmMoeda(),
            VIBSSNtotPendSusp = Somar(itens.Select(item => item.Impostos?.Ibs?.Pendente))?.EmMoeda(),
            VCBSSNtot = cbs?.EmMoeda(),
            VCBSSNtotPendSusp = Somar(itens.Select(item => item.Impostos?.Cbs.Pendente))?.EmMoeda(),
            TotalIs = seletivo?.EmMoeda(),
            TotalTributos = Somar([ibs, cbs, seletivo])?.EmMoeda(),
        };
    }

    private static DecimalExato? Somar(IEnumerable<DecimalExato?> valores) =>
        valores.OfType<DecimalExato>()
            .Aggregate((DecimalExato?)null, (soma, valor) => soma is { } parcial ? parcial + valor : valor);
}
