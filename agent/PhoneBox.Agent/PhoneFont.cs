using System.Buffers.Binary;
using System.Collections.Concurrent;

namespace PhoneBox.Agent;

/// <summary>
/// The font a cable phone draws its pages with, for the settings page's live preview: a computer has no Roboto, or only
/// its regular weight, so the preview's thin figures and bold titles would not be the phone's. Copied over adb once per
/// phone, only when a preview asks, and kept in memory. Only a variable Roboto (Android 12 and later) is of use.
/// </summary>
internal sealed class PhoneFont(Func<string, string, string, CancellationToken, Task>? pull = null)
{
    internal const string PhonePath = "/system/fonts/Roboto-Regular.ttf";
    internal const int MaxBytes = 8 << 20;

    private readonly Func<string, string, string, CancellationToken, Task> _pull = pull
        ?? ((adb, serial, to, ct) => AdbReverse.Adb(adb, ["-s", serial, "pull", PhonePath, to], ct));
    private readonly ConcurrentDictionary<string, Lazy<Task<byte[]?>>> _fonts = new(StringComparer.Ordinal);

    public async Task<byte[]?> GetAsync(string adb, string serial)
    {
        var entry = _fonts.GetOrAdd(serial, s => new Lazy<Task<byte[]?>>(() => ReadAsync(adb, s)));
        try { return await entry.Value; }
        catch (Exception ex) when (ex is IOException or TimeoutException or OperationCanceledException or UnauthorizedAccessException or InvalidOperationException)
        {
            // the phone was unplugged, say: the next preview asks again
            _fonts.TryRemove(new(serial, entry));
            return null;
        }
    }

    private async Task<byte[]?> ReadAsync(string adb, string serial)
    {
        var file = Path.Combine(Path.GetTempPath(), "phonebox-font-" + Guid.NewGuid().ToString("N"));
        try
        {
            await _pull(adb, serial, file, CancellationToken.None);
            if (!File.Exists(file)) throw new IOException("the phone sent no font");
            if (new FileInfo(file).Length > MaxBytes) return null;
            var bytes = await File.ReadAllBytesAsync(file);
            return IsVariable(bytes) ? bytes : null;
        }
        finally { try { File.Delete(file); } catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { } }
    }

    /// <summary>A TrueType file with a font variations table.</summary>
    internal static bool IsVariable(ReadOnlySpan<byte> font)
    {
        if (font.Length < 12 || BinaryPrimitives.ReadUInt32BigEndian(font) != 0x00010000) return false;
        int tables = BinaryPrimitives.ReadUInt16BigEndian(font[4..]);
        for (var i = 0; i < tables && 28 + i * 16 <= font.Length; i++)
            if (font.Slice(12 + i * 16, 4).SequenceEqual("fvar"u8)) return true;
        return false;
    }
}
