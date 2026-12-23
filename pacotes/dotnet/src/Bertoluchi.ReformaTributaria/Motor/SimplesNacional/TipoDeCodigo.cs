using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record TipoDeCodigo(
    TipoDeNomenclatura Nomenclatura, string Incompleto, string NaoAplicavel, string NaoEncontrado)
{
    public string Campo => Nomenclatura.Campo;

    public string Nome => Nomenclatura.Nome;

    public int Tamanho => Nomenclatura.Tamanho;
}
