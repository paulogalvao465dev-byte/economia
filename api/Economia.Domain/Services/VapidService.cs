using System.Security.Cryptography;

namespace Economia.Domain.Services;

/// <summary>Par de chaves VAPID (ECDSA P-256) no formato esperado pelo Web Push: base64url, pública não comprimida (65 bytes).</summary>
public static class VapidService
{
    public static (string Publica, string Privada) Generate()
    {
        using var ec = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var p = ec.ExportParameters(true);
        var pub = new byte[65]; pub[0] = 0x04;
        p.Q.X!.CopyTo(pub, 1); p.Q.Y!.CopyTo(pub, 33);
        return (B64Url(pub), B64Url(p.D!));
    }

    public static string B64Url(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
