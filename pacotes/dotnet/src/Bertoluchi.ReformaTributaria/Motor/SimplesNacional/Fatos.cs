namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal static class Fatos
{
    public static void Anotar(this Dictionary<string, int> fatos, string campo, int? valor)
    {
        if (valor is { } informado)
        {
            fatos[campo] = informado;
        }
    }
}
