using System.Globalization;

namespace Bertoluchi.ReformaTributaria;

internal readonly record struct DataHoraLida(DateOnly Data, string Texto)
{
    private const string Molde = "0000-00-00T00:00:00";

    public static bool TentarLer(string texto, out DataHoraLida lida)
    {
        lida = default;
        if (texto.Length != 20 && texto.Length != 25)
        {
            return false;
        }

        for (var i = 0; i < Molde.Length; i++)
        {
            if (Molde[i] == '0' ? !char.IsAsciiDigit(texto[i]) : texto[i] != Molde[i])
            {
                return false;
            }
        }

        if (!DateTime.TryParseExact(
                texto.AsSpan(0, 19),
                "yyyy-MM-dd'T'HH:mm:ss",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var local))
        {
            return false;
        }

        if (!TentarLerFuso(texto[19..], out var fuso))
        {
            return false;
        }

        lida = new DataHoraLida(DateOnly.FromDateTime(local), texto[..19] + fuso);
        return true;
    }

    private static bool TentarLerFuso(string escrito, out string fuso)
    {
        fuso = escrito;
        if (escrito == "Z")
        {
            return true;
        }

        if (escrito.Length != 6 || escrito[0] is not ('+' or '-') || escrito[3] != ':'
            || !int.TryParse(escrito.AsSpan(1, 2), NumberStyles.None, CultureInfo.InvariantCulture, out var horas)
            || !int.TryParse(escrito.AsSpan(4, 2), NumberStyles.None, CultureInfo.InvariantCulture, out var minutos)
            || minutos > 59 || horas * 60 + minutos > 18 * 60)
        {
            return false;
        }

        if (horas == 0 && minutos == 0)
        {
            fuso = "Z";
        }

        return true;
    }
}
