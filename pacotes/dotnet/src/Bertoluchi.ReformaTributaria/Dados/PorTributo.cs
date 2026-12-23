using System.Globalization;

namespace Bertoluchi.ReformaTributaria;

internal sealed record PorTributo<T>(T Cbs, T IbsUf, T IbsMun);

internal static class TributoNaBase
{
    public static string Id(this Tributo tributo) => ((int)tributo).ToString(CultureInfo.InvariantCulture);
}
