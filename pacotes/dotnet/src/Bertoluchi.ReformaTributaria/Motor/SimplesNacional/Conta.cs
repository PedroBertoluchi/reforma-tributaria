namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record CompraDoEnte(int Ente, DecimalExato Fator)
{
    public const int Uniao = 1;
}

internal sealed record InsumoDaConta
{
    public required RegimeDeApuracao Regime { get; init; }

    public required TipoDeReceita Receita { get; init; }

    public required DecimalExato BaseCalculo { get; init; }

    public DecimalExato? Seletivo { get; init; }

    public required ParDeAliquotas Aliquotas { get; init; }

    public CompraDoEnte? Compra { get; init; }

    public int? Casas { get; init; }
}

internal sealed record ValorDoTributo(DecimalExato Devido, DecimalExato Pendente);

internal sealed record ImpostosDoItem(
    DecimalExato BaseDeCalculo, ValorDoTributo? Ibs, ValorDoTributo Cbs, DecimalExato? Seletivo);

internal sealed record TributosApurados(DecimalExato ReceitaBruta, ImpostosDoItem? Impostos);

internal sealed record ApuracaoDoItem(TributosDoSimples TribCalc, TributosApurados Tributos);

internal static class Conta
{
    public static ApuracaoDoItem SemCalculo(InsumoDaConta insumo)
    {
        var receitaBruta = ReceitaBruta(insumo);
        return new ApuracaoDoItem(
            DescricaoDosTributos.Identificar(insumo.Receita, receitaBruta),
            new TributosApurados(receitaBruta, null));
    }

    public static ApuracaoDoItem Calcular(InsumoDaConta insumo)
    {
        var receitaBruta = ReceitaBruta(insumo);
        var aliquotas = AliquotasAplicadas(insumo);
        var proporcional = receitaBruta * insumo.Receita.Fator;
        var impostos = new ImpostosDoItem(
            proporcional.ComEscala(2),
            insumo.Regime.GeraIbs ? Repartir(insumo, Imposto(proporcional, aliquotas.Ibs)) : null,
            Repartir(insumo, Imposto(proporcional, aliquotas.Cbs)),
            insumo.Seletivo);
        var tributos = new TributosApurados(receitaBruta, impostos);
        return new ApuracaoDoItem(
            DescricaoDosTributos.Descrever(insumo, aliquotas, receitaBruta, impostos), tributos);
    }

    private static DecimalExato ReceitaBruta(InsumoDaConta insumo)
    {
        if (!insumo.Receita.CompoeReceita)
        {
            return DecimalExato.Zero;
        }

        var total = insumo.Seletivo is { } seletivo && insumo.Receita.SeletivoCompoeReceita
            ? insumo.BaseCalculo + seletivo
            : insumo.BaseCalculo;
        return total.ComEscala(2);
    }

    private static ParDeAliquotas AliquotasAplicadas(InsumoDaConta insumo)
    {
        var aliquotas = insumo.Compra is { } compra && insumo.Aliquotas != ParDeAliquotas.Nenhuma
            ? NaCompraGovernamental(compra, insumo.Aliquotas)
            : insumo.Aliquotas;
        DecimalExato? Arredondar(DecimalExato? aliquota) =>
            aliquota is { } valor && insumo.Casas is { } casas ? valor.ComEscala(casas) : aliquota;
        return new ParDeAliquotas(Arredondar(aliquotas.Cbs), Arredondar(aliquotas.Ibs));
    }

    private static ParDeAliquotas NaCompraGovernamental(CompraDoEnte compra, ParDeAliquotas aliquotas)
    {
        var ibs = aliquotas.Ibs ?? DecimalExato.Zero;
        var cbs = aliquotas.Cbs ?? DecimalExato.Zero;
        return compra.Ente == CompraDoEnte.Uniao
            ? new ParDeAliquotas(cbs + ibs, DecimalExato.Zero)
            : new ParDeAliquotas((DecimalExato.Um - compra.Fator) * cbs, ibs + (compra.Fator * cbs));
    }

    private static DecimalExato Imposto(DecimalExato proporcional, DecimalExato? aliquota) =>
        (aliquota is { } valor ? proporcional * valor.MoverPontoEsquerda(2) : DecimalExato.Zero).ComEscala(2);

    private static ValorDoTributo Repartir(InsumoDaConta insumo, DecimalExato imposto)
    {
        var destino = insumo.Receita.PendenteSuspenso
            ? insumo.Regime.DestinoPendenteSuspenso
            : insumo.Regime.DestinoDevido;
        return destino switch
        {
            "DEVIDO" => new ValorDoTributo(imposto, DecimalExato.Zero),
            "PENDENTE_SUSPENSO" => new ValorDoTributo(DecimalExato.Zero, imposto),
            _ => new ValorDoTributo(DecimalExato.Zero, DecimalExato.Zero),
        };
    }
}
