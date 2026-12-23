using PhoneBox.Agent;
using Xunit;

namespace PhoneBox.Agent.Tests;

public class PhoneCutoutsTests
{
    private static readonly PhoneViewport Pixel = new(914, 411);
    private const string Answer = "DisplayCutout{insets=Rect(0, 0 - 128, 0)\nPhysical density: 420\n";

    [Fact]
    public void Parse_GivesTheStripInCssPixels() =>
        Assert.Equal(new PhoneInsets(0, 0, 48.76, 0), PhoneCutouts.Parse(Answer, Pixel));

    [Fact]
    public void Parse_UsesTheDensityChosenOnThePhone() =>
        Assert.Equal(new PhoneInsets(0, 0, 64, 0), PhoneCutouts.Parse(Answer + "Override density: 320\n", Pixel));

    [Theory]
    [InlineData("")]
    [InlineData("Physical density: 420\n")] // no cutout
    [InlineData("DisplayCutout{insets=Rect(0, 0 - 0, 0)\nPhysical density: 420\n")]
    [InlineData("DisplayCutout{insets=Rect(0, 0 - 128, 0)\n")]
    [InlineData("DisplayCutout{insets=Rect(0, 0 - 1280, 0)\nPhysical density: 420\n")] // more than a third of the screen
    [InlineData("DisplayCutout{insets=Rect(0, 0 - 128, 0)\nPhysical density: 10\n")]
    public void Parse_IgnoresWhatMakesNoSense(string output) => Assert.Null(PhoneCutouts.Parse(output, Pixel));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("1,2,3")]
    [InlineData("a,0,0,0")]
    [InlineData("-5,0,0,0")]
    [InlineData("400,0,0,0")]
    public void Report_RefusesAnythingButFourSmallSides(string? text) => Assert.Null(PhoneCutouts.FromReport(text, Pixel));

    [Fact]
    public void Report_OfAPhoneWithoutACutoutIsAnAnswer()
    {
        Assert.Equal(new PhoneInsets(0, 0, 0, 0), PhoneCutouts.FromReport("0,0,0,0", Pixel));
        Assert.Equal(new PhoneInsets(0, 0, 48.76, 0), PhoneCutouts.FromReport("0,0,48.76,0", Pixel));
    }

    [Fact]
    public void SerialOf_OnlyNamesAPhoneThatIsCertain()
    {
        var phone = new PhoneSeen("a", "Google Pixel 6", 0, "USB");
        var names = new Dictionary<string, AdbDeviceNames.Info> { ["ONE"] = new(null, "Pixel 6", null), ["TWO"] = new(null, "Pixel 8", null) };
        Assert.Equal("ONE", PhoneCutouts.SerialOf(phone, ["ONE"], new Dictionary<string, AdbDeviceNames.Info>()));
        Assert.Equal("ONE", PhoneCutouts.SerialOf(phone, ["TWO", "ONE"], names));
        Assert.Null(PhoneCutouts.SerialOf(phone, ["TWO", "THREE"], names));
        Assert.Null(PhoneCutouts.SerialOf(phone, [], names));
        Assert.Null(PhoneCutouts.SerialOf(phone with { Via = "Wi-Fi" }, ["ONE"], names));
    }

    [Fact]
    public async Task Get_ReadsOnceUntilTheAnswerIsOldOrTheScreenTurns()
    {
        var reads = 0;
        long now = 0;
        var cutouts = new PhoneCutouts((_, _, _) => { reads++; return Task.FromResult(Answer); }, () => now);
        Assert.Equal(48.76, (await cutouts.GetAsync("adb", "ONE", Pixel))!.Right);
        await cutouts.GetAsync("adb", "ONE", Pixel);
        Assert.Equal(1, reads);
        await cutouts.GetAsync("adb", "ONE", new PhoneViewport(411, 914));
        Assert.Equal(2, reads);
        now = PhoneCutouts.RefreshMs;
        await cutouts.GetAsync("adb", "ONE", Pixel);
        Assert.Equal(3, reads);
        Assert.Null(await cutouts.GetAsync(null, "TWO", Pixel));
    }

    [Fact]
    public async Task Get_APhoneThatFailsIsNotAskedByEveryRequest()
    {
        var reads = 0;
        var cutouts = new PhoneCutouts((_, _, _) => { reads++; throw new IOException("offline"); }, () => 0);
        Assert.Null(await cutouts.GetAsync("adb", "ONE", Pixel));
        Assert.Null(await cutouts.GetAsync("adb", "ONE", Pixel));
        Assert.Equal(1, reads);
    }
}
