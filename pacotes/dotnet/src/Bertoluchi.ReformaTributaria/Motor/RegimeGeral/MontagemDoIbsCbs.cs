namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed class MontagemDoIbsCbs(RedistribuicaoDaCompra redistribuicao)
{
    public ComContribuicao<GrupoIbsCbs> Montar(ItemCalculavel item, PorTributo<Parcela> apuradas)
    {
        var baseDeCalculo = apuradas.Cbs.Base;
        var compra = redistribuicao.Apurar(apuradas, baseDeCalculo);
        var parcelas = compra is null
            ? apuradas
            : RedistribuicaoDaCompra.Aplicar(apuradas, compra.Redistribuida, baseDeCalculo);
        var regular = item.Regular is { } codigos ? MontarTributacaoRegular(codigos, parcelas) : null;
        var devidoDoIbs = parcelas.IbsUf.Devido + parcelas.IbsMun.Devido;
        var grupo = new GrupoIbsCbs
        {
            VBC = baseDeCalculo.EmMoeda(),
            GIBSUF = MontarIbsUf(parcelas.IbsUf),
            GIBSMun = MontarIbsMun(parcelas.IbsMun),
            VIBS = devidoDoIbs.EmMoeda(),
            GCBS = MontarCbs(parcelas.Cbs),
            GTribRegular = regular,
            GTribCompraGov = compra is null ? null : MontarCompra(compra.Original, regular is not null),
        };
        return new(grupo, Totais.DasParcelas(baseDeCalculo, parcelas));
    }

    private static GrupoIbsUf MontarIbsUf(Parcela parcela) => new()
    {
        PIBSUF = parcela.Aliquota.EmAliquota(),
        GDif = MontarDiferimento(parcela),
        GRed = MontarReducao(parcela),
        VIBSUF = parcela.Devido.EmMoeda(),
    };

    private static GrupoIbsMun MontarIbsMun(Parcela parcela) => new()
    {
        PIBSMun = parcela.Aliquota.EmAliquota(),
        GDif = MontarDiferimento(parcela),
        GRed = MontarReducao(parcela),
        VIBSMun = parcela.Devido.EmMoeda(),
    };

    private static GrupoCbs MontarCbs(Parcela parcela) => new()
    {
        PCBS = parcela.Aliquota.EmAliquota(),
        GDif = MontarDiferimento(parcela),
        GRed = MontarReducao(parcela),
        VCBS = parcela.Devido.EmMoeda(),
    };

    private static Diferimento? MontarDiferimento(Parcela parcela) =>
        parcela.Diferimento is { } diferimento
            ? new Diferimento
            {
                PDif = diferimento.Percentual.EmAliquota(),
                VDif = diferimento.Valor.EmMoeda(),
            }
            : null;

    private static Reducao? MontarReducao(Parcela parcela) =>
        parcela.Reducao is { } reducao
            ? new Reducao
            {
                PRedAliq = reducao.Percentual.EmAliquota(),
                PAliqEfet = reducao.Efetiva.EmAliquota(),
            }
            : null;

    private static TributacaoRegularCalculada? MontarTributacaoRegular(
        CodigoTributario codigos, PorTributo<Parcela> parcelas) =>
        parcelas is { Cbs.Regular: { } cbs, IbsUf.Regular: { } ibsUf, IbsMun.Regular: { } ibsMun }
            ? new TributacaoRegularCalculada
            {
                CSTReg = codigos.Cst,
                CClassTribReg = codigos.Classificacao,
                PAliqEfetRegIBSUF = ibsUf.Aliquota.EmAliquota(),
                VTribRegIBSUF = ibsUf.Valor.EmMoeda(),
                PAliqEfetRegIBSMun = ibsMun.Aliquota.EmAliquota(),
                VTribRegIBSMun = ibsMun.Valor.EmMoeda(),
                PAliqEfetRegCBS = cbs.Aliquota.EmAliquota(),
                VTribRegCBS = cbs.Valor.EmMoeda(),
            }
            : null;

    private static TributacaoCompraGov MontarCompra(PorTributo<AliquotaEValor> original, bool zerada)
    {
        var (cbs, ibsUf, ibsMun) = zerada ? new PorTributo<AliquotaEValor>(default, default, default) : original;
        return new TributacaoCompraGov
        {
            PAliqIBSUF = ibsUf.Aliquota.EmAliquota(),
            VTribIBSUF = ibsUf.Valor.EmMoeda(),
            PAliqIBSMun = ibsMun.Aliquota.EmAliquota(),
            VTribIBSMun = ibsMun.Valor.EmMoeda(),
            PAliqCBS = cbs.Aliquota.EmAliquota(),
            VTribCBS = cbs.Valor.EmMoeda(),
        };
    }
}
