namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal readonly record struct ReducaoAplicada(DecimalExato Percentual, DecimalExato Efetiva);

internal readonly record struct DiferimentoAplicado(DecimalExato Percentual, DecimalExato Valor);

internal readonly record struct AliquotaEValor(DecimalExato Aliquota, DecimalExato Valor);

internal readonly record struct BaseMonofasica(DecimalExato Quantidade, DecimalExato Taxa, DecimalExato Valor);

internal sealed record ParcelaMonofasica(
    BaseMonofasica? Padrao,
    BaseMonofasica? ComRetencao,
    BaseMonofasica? Retida,
    DiferimentoAplicado? Diferida);

internal sealed record Parcela
{
    public DecimalExato Base { get; init; }

    public DecimalExato Aliquota { get; init; }

    public DecimalExato Devido { get; init; }

    public ReducaoAplicada? Reducao { get; init; }

    public DiferimentoAplicado? Diferimento { get; init; }

    public AliquotaEValor? Regular { get; init; }

    public AliquotaEValor? Compra { get; init; }

    public required ParcelaMonofasica Monofasica { get; init; }
}
