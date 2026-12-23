namespace Bertoluchi.ReformaTributaria;

internal static class BaseInvalida
{
    private const string Prefixo = "Base de dados inválida";

    public static ErroDeCalculo SemEstrutura(Exception? causa = null) => ErroDeCalculo.Interno(Prefixo, causa);

    public static ErroDeCalculo Porque(string motivo, Exception? causa = null) =>
        ErroDeCalculo.Interno($"{Prefixo}: {motivo}", causa);

    public static ErroDeCalculo NaTabela(string tabela, string motivo) => Porque($"a tabela {tabela} {motivo}");
}
