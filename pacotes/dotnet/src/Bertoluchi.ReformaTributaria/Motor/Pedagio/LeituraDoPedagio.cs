namespace Bertoluchi.ReformaTributaria.Motor.Pedagio;

internal sealed record Trecho(long Numero, long Municipio, string Uf, DecimalExato Extensao);

internal sealed record PedagioInformado
{
    public required DataHoraLida Emissao { get; init; }

    public required long MunicipioOrigem { get; init; }

    public required string UfOrigem { get; init; }

    public required string Cst { get; init; }

    public required string ClassificacaoTributaria { get; init; }

    public required DecimalExato BaseDeCalculo { get; init; }

    public required List<Trecho?> Trechos { get; init; }
}

internal static class LeituraDoPedagio
{
    public static PedagioInformado Ler(ObjetoDeEntrada entrada)
    {
        var emissao = entrada.DataHora(CamposDaEntrada.DataHoraDeEmissao);
        entrada.Obrigatorio(CamposDaEntrada.DataHoraDeEmissao, emissao);
        var municipioOrigem = LerMunicipio(entrada, CamposDaEntrada.MunicipioDeOrigem);
        var ufOrigem = LerTextoObrigatorio(entrada, CamposDaEntrada.UfDeOrigem, 2);
        var cst = LerTextoObrigatorio(entrada, CamposDaEntrada.Cst, 3);
        var classificacao = LerTextoObrigatorio(entrada, CamposDaEntrada.Classificacao, 6);
        var baseDeCalculo = entrada.NaoNegativo(CamposDaEntrada.BaseDeCalculo);
        entrada.Obrigatorio(CamposDaEntrada.BaseDeCalculo, baseDeCalculo);
        entrada.Digitos(CamposDaEntrada.BaseDeCalculo, baseDeCalculo, 13, CalculoDoPedagio.CasasDaMoeda);
        var trechos = LerTrechos(entrada);
        entrada.Validacao.Concluir();
        return new PedagioInformado
        {
            Emissao = emissao!.Value,
            MunicipioOrigem = municipioOrigem,
            UfOrigem = ufOrigem,
            Cst = cst,
            ClassificacaoTributaria = classificacao,
            BaseDeCalculo = baseDeCalculo!.Value,
            Trechos = trechos,
        };
    }

    private static long LerMunicipio(ObjetoDeEntrada entrada, string campo)
    {
        var municipio = entrada.Inteiro(campo, true);
        entrada.Obrigatorio(campo, municipio);
        entrada.Faixa(campo, municipio, 0, 9999999);
        return municipio ?? default;
    }

    private static string LerTextoObrigatorio(ObjetoDeEntrada entrada, string campo, int tamanho)
    {
        var texto = entrada.Texto(campo);
        entrada.Obrigatorio(campo, texto);
        entrada.Tamanho(campo, texto, tamanho);
        return texto ?? "";
    }

    private static List<Trecho?> LerTrechos(ObjetoDeEntrada entrada)
    {
        if (entrada.Total(CamposDaEntrada.Trechos) > Nucleo.LimiteDeItens)
        {
            throw ErroDeCalculo.DeLeitura("Quantidade de trechos acima do limite");
        }

        var informados = entrada.Lista(CamposDaEntrada.Trechos);
        if (informados is null or { Count: 0 })
        {
            entrada.Recusar(CamposDaEntrada.Trechos, "não deve estar vazio");
        }

        return informados?.Select(LerTrecho).ToList() ?? [];
    }

    private static Trecho? LerTrecho(ObjetoDeEntrada trecho)
    {
        if (trecho.Nulo)
        {
            return null;
        }

        var numero = trecho.Inteiro(CamposDaEntrada.Numero);
        trecho.Obrigatorio(CamposDaEntrada.Numero, numero);
        trecho.Faixa(CamposDaEntrada.Numero, numero, 1, long.MaxValue);
        var extensao = trecho.Numero(CamposDaEntrada.Extensao);
        trecho.Obrigatorio(CamposDaEntrada.Extensao, extensao);
        var municipio = LerMunicipio(trecho, CamposDaEntrada.Municipio);
        var uf = LerTextoObrigatorio(trecho, CamposDaEntrada.Uf, 2);
        return new Trecho(numero ?? default, municipio, uf, extensao ?? default);
    }
}
