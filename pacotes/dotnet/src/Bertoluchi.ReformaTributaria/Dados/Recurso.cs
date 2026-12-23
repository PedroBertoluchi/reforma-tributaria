namespace Bertoluchi.ReformaTributaria;

internal static class Recurso
{
    public static string Ler(string nome)
    {
        using var fluxo = typeof(Recurso).Assembly.GetManifestResourceStream(nome)
            ?? throw BaseInvalida.Porque($"o recurso {nome} não está no pacote");
        using var leitor = new StreamReader(fluxo);
        return leitor.ReadToEnd();
    }
}
