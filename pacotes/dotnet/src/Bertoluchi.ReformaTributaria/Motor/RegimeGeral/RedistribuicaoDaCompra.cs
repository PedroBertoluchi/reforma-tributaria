namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed record CompraApurada(
    PorTributo<AliquotaEValor> Original, PorTributo<AliquotaEValor> Redistribuida);

internal sealed class RedistribuicaoDaCompra(ContextoDaOperacao contexto)
{
    private const byte Uniao = 1;
    private const byte Estado = 2;
    private const byte DistritoFederal = 3;

    public CompraApurada? Apurar(PorTributo<Parcela> parcelas, DecimalExato baseDeCalculo)
    {
        if (parcelas is not { Cbs.Compra: { } cbs, IbsUf.Compra: { } ibsUf, IbsMun.Compra: { } ibsMun }
            || contexto.Ente is not { } ente)
        {
            return null;
        }

        var original = new PorTributo<AliquotaEValor>(cbs, ibsUf, ibsMun);
        if (Vigencia.AntesDaRedistribuicaoDaCompra(contexto.Data))
        {
            return new(original, original);
        }

        var transferencia = TransferenciaDeCbsVigente();
        var soma = cbs.Aliquota + ibsUf.Aliquota + ibsMun.Aliquota;
        AliquotaEValor Sobre(DecimalExato aliquota) =>
            new(aliquota, (baseDeCalculo * aliquota.Fracao()).Fiscal());
        if (ente == Uniao)
        {
            return new(original, new(Sobre(soma), Sobre(default), Sobre(default)));
        }

        var daUniao = (cbs.Aliquota - cbs.Aliquota * transferencia.Fracao()).ComEscala(4);
        var recebedor = soma - daUniao;
        var estadual = ente is Estado or DistritoFederal;
        var redistribuida = new PorTributo<AliquotaEValor>(
            Sobre(daUniao), Sobre(estadual ? recebedor : default), Sobre(estadual ? default : recebedor));
        return new(original, redistribuida);
    }

    public static PorTributo<Parcela> Aplicar(
        PorTributo<Parcela> parcelas, PorTributo<AliquotaEValor> compra, DecimalExato baseDeCalculo) => new(
        AplicarNaParcela(parcelas.Cbs, compra.Cbs, baseDeCalculo),
        AplicarNaParcela(parcelas.IbsUf, compra.IbsUf, baseDeCalculo),
        AplicarNaParcela(parcelas.IbsMun, compra.IbsMun, baseDeCalculo));

    private DecimalExato TransferenciaDeCbsVigente() =>
        contexto.Tabelas.TransferenciasDeCbs.Vigentes(contexto.Data).FirstOrDefault()?.Valor
        ?? throw ErroDeCalculo.Interno(
            "Percentual de transferência de CBS para ente federativo não encontrada.");

    private static Parcela AplicarNaParcela(Parcela parcela, AliquotaEValor efetiva, DecimalExato baseDeCalculo)
    {
        if (parcela.Regular is not null)
        {
            var semReducao = new ReducaoAplicada(default, DecimalExato.Zero);
            return parcela with { Reducao = semReducao, Devido = default, Regular = efetiva };
        }

        var reducao = new ReducaoAplicada(parcela.Reducao?.Percentual ?? default, efetiva.Aliquota);
        if (parcela.Diferimento is not { } diferimento)
        {
            return parcela with { Reducao = reducao, Devido = efetiva.Valor };
        }

        var cheio = baseDeCalculo * efetiva.Aliquota.Fracao();
        var diferido = (cheio * diferimento.Percentual.Fracao()).Fiscal();
        var devido = cheio.Fiscal() - diferido;
        return parcela with
        {
            Reducao = reducao,
            Diferimento = new DiferimentoAplicado(diferimento.Percentual, diferido),
            Devido = devido.Sinal < 0 ? default : devido,
        };
    }
}
