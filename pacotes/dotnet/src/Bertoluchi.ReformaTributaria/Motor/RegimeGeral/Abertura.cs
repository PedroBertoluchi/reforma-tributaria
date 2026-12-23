using System.Globalization;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record Documento(string Id, string Tipo, string Sigla, string Normalizada, bool NcmZero);

internal sealed partial class Calculo
{
    private readonly Nucleo _nucleo;
    private readonly BaseDeDados _base;
    private readonly string _data;
    private readonly string _uf;
    private readonly byte? _ente;
    private readonly string _municipio;
    private readonly DecimalExato _redutor;
    private bool _semRedutor;
    private readonly long? _tipoDocumento;
    private readonly Documento? _documento;
    private Totais _totais = new();

    private Calculo(Nucleo nucleo, string data, string uf, Operacao op, DecimalExato redutor, Documento? documento)
    {
        _nucleo = nucleo;
        _base = nucleo.Base;
        _data = data;
        _uf = uf;
        _ente = op.Ente;
        _municipio = op.Municipio.ToString(CultureInfo.InvariantCulture);
        _redutor = redutor;
        _tipoDocumento = op.TipoDocumento;
        _documento = documento;
    }

    public static Calculo Abrir(Nucleo nucleo, Operacao op)
    {
        var b = nucleo.Base;
        var codigo = op.Municipio.ToString(CultureInfo.InvariantCulture);
        var municipio = b.Primeira("municipios", codigo);
        ErroDeCalculo NaoAchado() => b.Erro("MunicipioNaoEncontrado", "MESSAGE", codigo);
        var uf = op.Uf;
        if (uf is null)
        {
            var codigoDaUf = municipio?.S("uf") ?? throw NaoAchado();
            uf = b.Todas("ufs").Where(u => u.S("codigo") == codigoDaUf).Select(u => u.S("sigla")).FirstOrDefault()
                ?? throw NaoAchado();
        }

        var estado = b.Primeira("ufs", uf.ToUpperInvariant()) ?? throw b.Erro("UfNaoEncontrada", "MESSAGE", uf);
        if ((municipio ?? throw NaoAchado()).S("uf") != estado.S("codigo"))
        {
            throw b.Erro("MunicipioNaoPertencente", "MESSAGE", codigo, uf);
        }

        var data = op.Data ?? throw b.Erro("DataFatoGeradorNaoInformada", "padrao");
        var documento = op.TipoDocumento is { } tipo ? LerDocumento(b, tipo.ToString(CultureInfo.InvariantCulture), data) : null;
        var redutor = op.Ente is null
            ? DecimalExato.Zero
            : b.Todas("redutoresCompraGovernamental").Where(r => r.Vigente(data)).Select(r => r.D("valor")).FirstOrDefault();
        return new Calculo(nucleo, data, estado.S("codigo"), op, redutor ?? DecimalExato.Zero, documento) { _semRedutor = redutor is null };
    }

    private static Documento LerDocumento(BaseDeDados b, string tipo, string data)
    {
        var t = b.Vigente("tiposDfe", tipo, data) ?? throw b.Erro("TipoDfeNaoEncontrado", "MESSAGE", tipo, data);
        return t.B("possuiTratamento")
            ? new Documento(t.S("id"), tipo, t.S("sigla"), Normalizar(t.S("sigla")), t.B("permiteNcmZero"))
            : throw b.Erro("TipoDfeNaoTratado", "MESSAGE", tipo, t.S("sigla"));
    }

    public JsonNode Processar(Item item)
    {
        var anteriores = _totais.Copiar();
        try
        {
            return CalcularItem(item);
        }
        catch
        {
            _totais = anteriores;
            throw;
        }
    }

    public JsonNode? Oper(Operacao op) => op.CompraGovernamental
        ? Saida.Objeto(("gCompraGov", Saida.Objeto(
            ("tpEnteGov", op.Ente is { } e ? Saida.Numero(e) : null),
            ("pRedutor", Saida.Aliquota(_redutor)),
            ("tpOperGov", op.TipoOperacao is { } t ? Saida.Numero(t) : null))))
        : null;
}
