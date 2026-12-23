using System.Globalization;

namespace Bertoluchi.ReformaTributaria;

internal static class RegrasDeCampo
{
    public static void Recusar(this ObjetoDeEntrada entrada, string campo, string mensagem) =>
        entrada.Validacao.Adicionar(entrada.Prefixo + campo, mensagem);

    public static void Obrigatorio(this ObjetoDeEntrada entrada, string campo, object? valor)
    {
        if (valor is null)
        {
            entrada.Recusar(campo, "não deve ser nulo");
        }
    }

    public static DecimalExato? NaoNegativo(this ObjetoDeEntrada entrada, string campo)
    {
        var numero = entrada.Numero(campo);
        if (numero is { Sinal: < 0 })
        {
            entrada.Recusar(campo, "deve ser maior ou igual a 0");
        }

        return numero;
    }

    public static void Faixa(this ObjetoDeEntrada entrada, string campo, long? valor, long minimo, long maximo)
    {
        if (valor < minimo)
        {
            entrada.Recusar(campo, "deve ser maior que ou igual à " + minimo.ToString(CultureInfo.InvariantCulture));
        }

        if (valor > maximo)
        {
            entrada.Recusar(campo, "deve ser menor que ou igual à " + maximo.ToString(CultureInfo.InvariantCulture));
        }
    }

    public static void Tamanho(this ObjetoDeEntrada entrada, string campo, string? valor, int tamanho)
    {
        if (valor is not null && valor.Length != tamanho)
        {
            var escrito = tamanho.ToString(CultureInfo.InvariantCulture);
            entrada.Recusar(campo, $"tamanho deve ser entre {escrito} e {escrito}");
        }
    }

    public static void Digitos(this ObjetoDeEntrada entrada, string campo, DecimalExato? valor, int inteiros, int casas)
    {
        if (valor is { } numero && (numero.DigitosInteiros > inteiros || numero.Escala > casas))
        {
            entrada.Recusar(campo, string.Create(
                CultureInfo.InvariantCulture,
                $"valor númerico fora do limite (<{inteiros} dígito>.<{casas} dígitos> esperar)"));
        }
    }
}
