namespace Bertoluchi.ReformaTributaria.Motor;

internal static class TiposLidos
{
    public static long? Inteiro(Objeto o, string nome, string classe) => o.Inteiro(nome, classe == "Long");

    public static DecimalExato? Numero(Objeto o, string nome) => o.Numero(nome);
}
