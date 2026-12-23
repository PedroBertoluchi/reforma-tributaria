namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record CampoObrigatorio(string Campo, string Ausente, string Invalido);

internal sealed class LeituraDoItem(Contexto contexto, ItemInformado item, RecusasDoItem recusas)
{
    private static readonly CampoObrigatorio BaseDeCalculo = new(
        CamposDoSimples.BaseDeCalculo,
        FalhasDoSimples.BaseDeCalculoAusente,
        FalhasDoSimples.BaseDeCalculoInvalida);

    private static readonly CampoObrigatorio Seletivo = new(
        CamposDoSimples.Seletivo, FalhasDoSimples.SeletivoInvalido, FalhasDoSimples.SeletivoInvalido);

    public DecimalExato? LerBaseDeCalculo() => LerValor(item.BaseCalculo, BaseDeCalculo);

    public DecimalExato? LerSeletivo()
    {
        if (contexto.AdmiteSeletivo)
        {
            return LerValor(item.Seletivo, Seletivo);
        }

        if (Texto.Informado(item.Seletivo) is { } informado
            && LerDecimal(informado, FormatoNumerico.Valor, Seletivo) is { Sinal: not 0 })
        {
            recusas.Recusar(FalhasDoSimples.SeletivoNaoPrevisto, CamposDoSimples.Seletivo,
                "O documento não tem Imposto Seletivo: o valor deve ser zero ou não ser informado, "
                    + $"recebido: '{informado}'.");
        }

        return null;
    }

    public DecimalExato? LerDecimal(string valor, FormatoNumerico formato, CampoObrigatorio campo)
    {
        var lido = formato.Ler(valor, out var recusa);
        if (lido is null)
        {
            recusas.Recusar(campo.Invalido, campo.Campo, recusa);
        }

        return lido;
    }

    private DecimalExato? LerValor(string? texto, CampoObrigatorio campo)
    {
        if (Texto.Informado(texto) is { } informado)
        {
            return LerDecimal(informado, FormatoNumerico.Valor, campo);
        }

        recusas.Recusar(campo.Ausente, campo.Campo, "O campo é obrigatório e não foi informado.");
        return null;
    }
}
