using Microsoft.Extensions.Logging.Abstractions;
using PhoneBox.Agent;
using Xunit;

namespace PhoneBox.Agent.Tests;

/// <summary>What the settings page's live preview gets besides the panel itself: past samples, the phone's battery and its font.</summary>
public class PreviewDataTests
{
    private static PcSnapshot Sample(double cpu) => new(cpu, null, "CPU", 8, 32, null, 0, 0, [], 60);

    [Fact]
    public void History_HoldsTheLastSamplesOldestFirst()
    {
        using var monitor = new SystemMonitor(NullLogger<SystemMonitor>.Instance);
        var ping = 0;
        monitor.PingMs = () => ++ping;
        for (var i = 1; i <= SystemMonitor.HistoryLength + 5; i++) monitor.PublishSample(Sample(i));
        var past = monitor.History();
        Assert.Equal(SystemMonitor.HistoryLength, past.Length);
        Assert.Equal((6d, 6d), (past[0].Pc.Cpu!.Value, past[0].Ping!.Value));
        Assert.Equal(monitor.Snapshot()!.Seq, past[^1].Pc.Seq);
    }

    [Fact]
    public void Battery_StaysWithItsPhoneBetweenReports()
    {
        const string id = "previewbattery1";
        PhoneRegistry.Touch(id, "Pixel", "USB");
        PhoneRegistry.SetBattery(id, 80, true);
        PhoneRegistry.SetBattery(id, 180, false); // no battery level
        PhoneRegistry.Touch(id, "Pixel", "USB");
        Assert.Equal(new PhoneBattery(80, true), PhoneRegistry.All().Single(p => p.Id == id).Battery);
        PhoneRegistry.Remove(id);
    }

    // a font file's header with one table
    private static byte[] Font(string table) => [0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, .. System.Text.Encoding.ASCII.GetBytes(table), .. new byte[12]];

    [Fact]
    public async Task Font_IsCopiedOnceAndOnlyWhenItHasAllWeights()
    {
        var pulls = new List<string>();
        var fonts = new PhoneFont((_, serial, to, _) => { pulls.Add(to); return File.WriteAllBytesAsync(to, Font(serial == "NEW" ? "fvar" : "glyf")); });
        Assert.NotNull(await fonts.GetAsync("adb", "NEW"));
        Assert.NotNull(await fonts.GetAsync("adb", "NEW"));
        Assert.Null(await fonts.GetAsync("adb", "OLD"));
        Assert.Equal(2, pulls.Count);
        Assert.All(pulls, f => Assert.False(File.Exists(f)));
    }

    [Fact]
    public async Task Font_IsAskedForAgainAfterAFailure()
    {
        var tries = 0;
        var fonts = new PhoneFont((_, _, to, _) => ++tries == 1 ? throw new IOException("offline") : File.WriteAllBytesAsync(to, Font("fvar")));
        Assert.Null(await fonts.GetAsync("adb", "ONE"));
        Assert.NotNull(await fonts.GetAsync("adb", "ONE"));
    }

    [Theory]
    [InlineData("/api/preview/history")]
    [InlineData("/api/preview/font")]
    public void ThePreviewsDataStaysOnThisComputer(string path) => Assert.False(Lan.AllowedOverLan(path));
}
