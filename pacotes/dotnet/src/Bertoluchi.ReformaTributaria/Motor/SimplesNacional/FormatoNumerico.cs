namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record FormatoNumerico(int Inteiros, int Casas, string Exemplo)
{
    public static FormatoNumerico Valor { get; } = new(
        13, 2, "até 13 dígitos inteiros e até 2 casas decimais, sem notação científica (ex.: 1000.00)");

    public static FormatoNumerico Aliquota { get; } = new(
        3, 34, "até 3 dígitos inteiros e até 34 casas decimais, sem notação científica (ex.: 1.6839)");

    public DecimalExato? Ler(string valor, out string recusa)
    {
        recusa = "";
        var texto = Texto.Aparar(valor);
        if (Aceita(texto) && DecimalExato.TentarLer(texto, out var numero))
        {
            return numero;
        }

        recusa = texto.StartsWith('-') && Aceita(texto[1..])
            ? $"O valor não pode ser negativo, recebido: '{valor}'."
            : $"O valor não é um número decimal válido, recebido: '{valor}'. Informe {Exemplo}.";
        return null;
    }

    private bool Aceita(string texto)
    {
        var ponto = texto.IndexOf('.', StringComparison.Ordinal);
        return ponto < 0
            ? Digitos(texto, Inteiros)
            : Digitos(texto.AsSpan(0, ponto), Inteiros) && Digitos(texto.AsSpan(ponto + 1), Casas);
    }

    private static bool Digitos(ReadOnlySpan<char> parte, int maximo) =>
        !parte.IsEmpty && parte.Length <= maximo && parte.IndexOfAnyExceptInRange('0', '9') < 0;
}
