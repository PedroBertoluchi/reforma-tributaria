namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed record ComContribuicao<T>(T Saida, Totais Contribuicao);

internal readonly record struct IbsECbs(DecimalExato Ibs, DecimalExato Cbs)
{
    public static IbsECbs operator +(IbsECbs primeiro, IbsECbs segundo) =>
        new(primeiro.Ibs + segundo.Ibs, primeiro.Cbs + segundo.Cbs);
}

internal sealed record Totais
{
    public DecimalExato Base { get; init; }

    public DecimalExato? Seletivo { get; init; }

    public DecimalExato Ibs { get; init; }

    public PorTributo<DecimalExato> Diferido { get; init; } = new(default, default, default);

    public PorTributo<DecimalExato> Devido { get; init; } = new(default, default, default);

    public IbsECbs Monofasia { get; init; }

    public IbsECbs ComRetencao { get; init; }

    public IbsECbs Retida { get; init; }

    private static DecimalExato Zerado => DecimalExato.Zero.EmMoeda();

    public static Totais DaMonofasia(IbsECbs padrao, IbsECbs comRetencao, IbsECbs retida) =>
        new() { Monofasia = padrao, ComRetencao = comRetencao, Retida = retida };

    public static Totais DasParcelas(DecimalExato baseDeCalculo, PorTributo<Parcela> parcelas) => new()
    {
        Base = baseDeCalculo,
        Ibs = parcelas.IbsUf.Devido + parcelas.IbsMun.Devido,
        Diferido = new(
            parcelas.Cbs.Diferimento?.Valor ?? default,
            parcelas.IbsUf.Diferimento?.Valor ?? default,
            parcelas.IbsMun.Diferimento?.Valor ?? default),
        Devido = new(parcelas.Cbs.Devido, parcelas.IbsUf.Devido, parcelas.IbsMun.Devido),
    };

    public static Totais Somar(IEnumerable<Totais> contribuicoes) =>
        contribuicoes.Aggregate(new Totais(), (soma, contribuicao) => soma.Mais(contribuicao));

    private Totais Mais(Totais outro) => new()
    {
        Base = Base + outro.Base,
        Seletivo = Seletivo is null ? outro.Seletivo : Seletivo + (outro.Seletivo ?? default),
        Ibs = Ibs + outro.Ibs,
        Diferido = Somar(Diferido, outro.Diferido),
        Devido = Somar(Devido, outro.Devido),
        Monofasia = Monofasia + outro.Monofasia,
        ComRetencao = ComRetencao + outro.ComRetencao,
        Retida = Retida + outro.Retida,
    };

    private static PorTributo<DecimalExato> Somar(
        PorTributo<DecimalExato> primeiro, PorTributo<DecimalExato> segundo) =>
        new(primeiro.Cbs + segundo.Cbs, primeiro.IbsUf + segundo.IbsUf, primeiro.IbsMun + segundo.IbsMun);

    public TotalDoRoc Montar() => new()
    {
        TribCalc = new TotaisDosTributos
        {
            ISTot = Seletivo is { } seletivo ? new TotalSeletivo { VIS = seletivo.EmMoeda() } : null,
            IBSCBSTot = new TotalIbsCbs
            {
                VBCIBSCBS = Base.EmMoeda(),
                GIBS = MontarIbs(),
                GCBS = MontarCbs(),
                GMono = MontarMonofasia(),
            },
        },
    };

    private TotalIbs MontarIbs() => new()
    {
        GIBSUF = new TotalIbsUf
        {
            VDif = Diferido.IbsUf.EmMoeda(),
            VDevTrib = Zerado,
            VIBSUF = Devido.IbsUf.EmMoeda(),
        },
        GIBSMun = new TotalIbsMun
        {
            VDif = Diferido.IbsMun.EmMoeda(),
            VDevTrib = Zerado,
            VIBSMun = Devido.IbsMun.EmMoeda(),
        },
        VIBS = Ibs.EmMoeda(),
        VCredPres = Zerado,
        VCredPresCondSus = Zerado,
    };

    private TotalCbs MontarCbs() => new()
    {
        VDif = Diferido.Cbs.EmMoeda(),
        VDevTrib = Zerado,
        VCBS = Devido.Cbs.EmMoeda(),
        VCredPres = Zerado,
        VCredPresCondSus = Zerado,
    };

    private TotalMonofasia MontarMonofasia() => new()
    {
        VIBSMono = Monofasia.Ibs.EmMoeda(),
        VCBSMono = Monofasia.Cbs.EmMoeda(),
        VIBSMonoReten = ComRetencao.Ibs.EmMoeda(),
        VCBSMonoReten = ComRetencao.Cbs.EmMoeda(),
        VIBSMonoRet = Retida.Ibs.EmMoeda(),
        VCBSMonoRet = Retida.Cbs.EmMoeda(),
    };
}
