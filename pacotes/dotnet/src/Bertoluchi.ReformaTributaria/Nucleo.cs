using System.Globalization;

namespace Bertoluchi.ReformaTributaria;

internal sealed class Nucleo(string json)
{
    private static readonly Lazy<Nucleo> Embutido = new(() => new Nucleo(Recurso.Ler("nucleo.json")));

    public static Nucleo Padrao => Embutido.Value;

    public BaseDeDados Base { get; } = new(json);

    public ErroDeCalculo CampoInvalido(string mensagem) => Base.CampoInvalido(mensagem);

    public void ValidarMunicipio(long codigo, string uf)
    {
        var codigoTexto = codigo.ToString(CultureInfo.InvariantCulture);
        var municipio = Base.Primeira("municipios", codigoTexto)
            ?? throw Base.Erro("MunicipioNaoEncontrado", "MESSAGE", codigoTexto);
        if (Base.Primeira("ufs", uf)?.S("codigo") != municipio.S("uf"))
        {
            throw Base.Erro("MunicipioNaoPertencente", "MESSAGE", codigoTexto, uf);
        }
    }

    public string CodigoDaUf(string uf) =>
        Base.Primeira("ufs", uf)?.S("codigo") ?? throw Base.Erro("UfNaoEncontrada", "MESSAGE", uf);

    public DecimalExato AliquotaPadrao(string tributo, string uf, string municipio, string data) =>
        Base.AliquotaAplicavel(tributo, data, uf, municipio)
        ?? throw Base.Erro(
            "AliquotaNaoEncontrada",
            "MESSAGE",
            tributo,
            uf.Length == 0 ? "null" : uf,
            municipio.Length == 0 ? "null" : municipio,
            data);
}
