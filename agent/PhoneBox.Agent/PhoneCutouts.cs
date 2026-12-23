using System.Collections.Concurrent;
using System.Globalization;
using System.Text.RegularExpressions;

namespace PhoneBox.Agent;

/// <summary>The strips along a phone's edges that its pages keep clear (camera cutout), in CSS pixels as the page sees them.</summary>
public sealed record PhoneInsets(double Left, double Top, double Right, double Bottom);

/// <summary>
/// The camera cutout of a phone on the cable, for the settings page's live preview: the page keeps that strip clear, so
/// its cards are narrower than the screen size alone says. A phone app that reports the strip itself
/// (<c>insets</c> on /api/phone/battery) is not asked. Read over adb, only while a settings page asks, and kept for
/// <see cref="RefreshMs"/>: turned the other way round, a phone has the strip on the other side at the same size.
/// </summary>
internal sealed partial class PhoneCutouts(Func<string, string, CancellationToken, Task<string>>? read = null, Func<long>? clock = null)
{
    internal const long RefreshMs = 20_000;

    /// <summary>One shell call: the cutout of the screen as it is turned now, then its density (an override comes last).</summary>
    internal const string ReadScript = "dumpsys window displays | grep -m 1 -o 'DisplayCutout{insets=Rect([^)]*)'; wm density";

    private sealed record Entry(PhoneViewport Viewport, PhoneInsets? Insets, long At);

    private readonly Func<string, string, CancellationToken, Task<string>> _read = read
        ?? ((adb, serial, ct) => AdbReverse.Adb(adb, ["-s", serial, "shell", ReadScript], ct, anyExit: true));
    private readonly Func<long> _clock = clock ?? (() => AdbReverse.Clock());
    private readonly ConcurrentDictionary<string, Entry> _known = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, Task> _reading = new(StringComparer.Ordinal);

    /// <summary>
    /// The strips of the phone behind an adb serial, or null when it has none or did not say. The first answer for a screen
    /// waits a moment for the phone; a later one is what is known, read again in the background when it is old.
    /// </summary>
    public async Task<PhoneInsets?> GetAsync(string? adb, string serial, PhoneViewport viewport)
    {
        var known = _known.TryGetValue(serial, out var e) && e.Viewport == viewport ? e : null;
        if (adb is not null && !AdbReverse.SessionEnding && (known is null || _clock() - known.At >= RefreshMs))
        {
            var reading = _reading.GetOrAdd(serial, s => Task.Run(() => ReadAsync(adb, s, viewport)));
            if (known is null) await Task.WhenAny(reading, Task.Delay(1500));
        }
        return _known.TryGetValue(serial, out e) && e.Viewport == viewport ? e.Insets : null;
    }

    private async Task ReadAsync(string adb, string serial, PhoneViewport viewport)
    {
        PhoneInsets? insets = null;
        try { insets = Parse(await _read(adb, serial, CancellationToken.None), viewport); }
        catch (Exception ex) when (ex is IOException or TimeoutException or OperationCanceledException) { }
        // also what failed is kept for a while: a phone that does not answer is not asked by every request
        _known[serial] = new Entry(viewport, insets, _clock());
        _reading.TryRemove(serial, out _);
    }

    /// <summary>The answer to <see cref="ReadScript"/> in CSS pixels; null without a cutout or with an answer that makes no sense.</summary>
    internal static PhoneInsets? Parse(string output, PhoneViewport viewport)
    {
        var rect = Cutout().Match(output);
        var densities = Density().Matches(output);
        if (!rect.Success || densities.Count == 0) return null;
        var density = int.Parse(densities[^1].Groups[1].ValueSpan, CultureInfo.InvariantCulture);
        if (density < 72) return null;
        double Side(int group) => Math.Round(int.Parse(rect.Groups[group].ValueSpan, CultureInfo.InvariantCulture) * 160.0 / density, 2);
        return Valid(new PhoneInsets(Side(1), Side(2), Side(3), Side(4)), viewport);
    }

    /// <summary>What the phone app reports: <c>left,top,right,bottom</c> in CSS pixels; null when it is not that.</summary>
    internal static PhoneInsets? FromReport(string? text, PhoneViewport viewport)
    {
        var parts = text is { Length: <= 64 } ? text.Split(',') : [];
        if (parts.Length != 4) return null;
        var sides = new double[4];
        for (var i = 0; i < 4; i++)
            if (!double.TryParse(parts[i], NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out sides[i])) return null;
        return Valid(new PhoneInsets(sides[0], sides[1], sides[2], sides[3]), viewport, none: true);
    }

    // strips are small: more than a third of the screen is a wrong reading, which would spoil the preview
    private static PhoneInsets? Valid(PhoneInsets i, PhoneViewport v, bool none = false) =>
        i.Left + i.Right > v.Width / 3.0 || i.Top + i.Bottom > v.Height / 3.0 || (!none && i is { Left: 0, Top: 0, Right: 0, Bottom: 0 }) ? null : i;

    /// <summary>
    /// The adb serial of a phone that talks to the agent over the cable, or null when that is not certain: the only cable
    /// phone in use, or the only one of its model.
    /// </summary>
    internal static string? SerialOf(PhoneSeen phone, IEnumerable<string> devices, IReadOnlyDictionary<string, AdbDeviceNames.Info> names)
    {
        if (phone.Via != "USB") return null;
        var cable = devices.Where(d => !AgentConfig.IsNetworkSerial(d)).Distinct(StringComparer.Ordinal).ToArray();
        if (cable.Length == 1) return cable[0];
        // the app says "Google Pixel 6", adb "Pixel 6"
        var same = cable.Where(d => names.TryGetValue(d, out var i) && i.Model is { } m
            && (phone.Model.Equals(m, StringComparison.OrdinalIgnoreCase) || phone.Model.EndsWith(" " + m, StringComparison.OrdinalIgnoreCase))).ToArray();
        return same.Length == 1 ? same[0] : null;
    }

    [GeneratedRegex(@"DisplayCutout\{insets=Rect\((\d{1,5}), (\d{1,5}) - (\d{1,5}), (\d{1,5})\)", RegexOptions.CultureInvariant)]
    private static partial Regex Cutout();
    [GeneratedRegex(@"density: (\d{2,4})", RegexOptions.CultureInvariant)]
    private static partial Regex Density();
}
