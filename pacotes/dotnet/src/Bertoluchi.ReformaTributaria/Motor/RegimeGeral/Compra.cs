namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed partial class Calculo
{
    private (DecimalExato Aliquota, DecimalExato Valor)[]? CompraEfetiva(Parcela?[] parcelas, DecimalExato vbc)
    {
        if (parcelas is not [{ Compra: { } a }, { Compra: { } b }, { Compra: { } c }] || _ente is not { } ente)
        {
            return null;
        }

        if (string.CompareOrdinal(_data, "2027-01-01") < 0)
        {
            return [a, b, c];
        }

        var transferencia = _base.Todas("transferenciasCbs").Where(t => t.Vigente(_data)).Select(t => t.D("valor")).FirstOrDefault()
            ?? throw ErroDeCalculo.NaoPrevisto("Percentual de transferência de CBS para ente federativo não encontrada.", 500);
        var soma = a.Aliquota + b.Aliquota + c.Aliquota;
        (DecimalExato, DecimalExato) Valor(DecimalExato p) => (p, (vbc * p.Fracao()).Fiscal());
        if (ente == 1)
        {
            return [Valor(soma), Valor(default), Valor(default)];
        }

        var daUniao = (a.Aliquota - a.Aliquota * transferencia.Fracao()).ComEscala(4);
        var recebedor = soma - daUniao;
        var estadual = ente is 2 or 3;
        return [Valor(daUniao), Valor(estadual ? recebedor : default), Valor(estadual ? default : recebedor)];
    }

    private static Parcela AplicarCompra(Parcela p, (DecimalExato Aliquota, DecimalExato Valor) efetivo, DecimalExato vbc)
    {
        var (percentualDeReducao, efetiva) = p.Reducao ?? default;
        if (p.Regular is not null)
        {
            return p with { Reducao = (default, DecimalExato.Zero), Devido = default, Regular = efetivo };
        }

        var reducao = (percentualDeReducao, (DecimalExato?)efetivo.Aliquota);
        if (p.Diferimento is not { } d)
        {
            return p with { Reducao = reducao, Devido = efetivo.Valor };
        }

        var cheio = vbc * efetivo.Aliquota.Fracao();
        var diferido = (cheio * d.Percentual.Fracao()).Fiscal();
        var devido = cheio.Fiscal() - diferido;
        return p with
        {
            Reducao = reducao,
            Diferimento = (d.Percentual, diferido),
            Devido = devido.Sinal < 0 ? default : devido,
        };
    }
}
