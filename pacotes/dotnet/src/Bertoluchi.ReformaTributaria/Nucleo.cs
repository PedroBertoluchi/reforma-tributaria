using System.Globalization;

namespace Bertoluchi.ReformaTributaria;

internal sealed class Nucleo(string json)
{
    public const int LimiteDeItens = 2000;

    private static readonly Lazy<Nucleo> Embutido = new(() => new Nucleo(Recurso.Ler("nucleo.json")));

    public static Nucleo Padrao => Embutido.Value;

    public BaseDeDados Base { get; } = BaseDeDados.Ler(json);

    public static Nucleo Proprio(string json)
    {
        var proprio = new Nucleo(json);
        proprio.Base.ExigirOsErrosDe(Padrao.Base);
        return proprio;
    }

    public ErroDeCalculo CampoInvalido(string mensagem) => Base.CampoInvalido(mensagem);

    public void ValidarMunicipio(long codigo, string uf) => ValidarMunicipio(
        codigo.ToString(CultureInfo.InvariantCulture), uf, Base.Ufs.Primeira(uf.ToUpperInvariant())?.Codigo);

    public void ValidarMunicipio(string codigo, string? uf, string? codigoDaUf)
    {
        var municipio = Base.Municipios.Primeira(codigo) ?? throw Base.Erro("MunicipioNaoEncontrado", codigo);
        if (uf is not null && municipio.Uf != codigoDaUf)
        {
            throw Base.Erro("MunicipioNaoPertencente", codigo, uf);
        }
    }

    public string CodigoDaUf(string uf) =>
        Base.Ufs.Primeira(uf.ToUpperInvariant())?.Codigo ?? throw Base.Erro("UfNaoEncontrada", uf);

    public DecimalExato AliquotaPadrao(string tributo, string uf, string municipio, string data) =>
        Base.AliquotaAplicavel(tributo, data, uf, municipio)
        ?? throw Base.Erro(
            "AliquotaNaoEncontrada",
            tributo,
            uf.Length == 0 ? "null" : uf,
            municipio.Length == 0 ? "null" : municipio,
            data);
}
