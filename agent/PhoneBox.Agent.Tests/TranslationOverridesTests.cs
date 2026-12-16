using System.Text.Json;
using PhoneBox.Agent;
using Xunit;

/// <summary>Settings › System › Translations: an override keeps exactly the placeholders and tags of its English text,
/// a broken one is refused on save and left out when config.json is read, and the phone gets text only.</summary>
public sealed class TranslationOverridesTests : IDisposable
{
    private readonly string _dir = Directory.CreateTempSubdirectory("phonebox-tr-").FullName;

    public void Dispose()
    {
        try { Directory.Delete(_dir, true); } catch (IOException) { }
    }

    [Theory]
    [InlineData("Save", "Enregistrer")]
    [InlineData("{n} more waiting", "{n} autres en attente")]
    [InlineData("Back to {target}", "Retour à {target}")]
    [InlineData("from {a} to {b}", "de {b} à {a}")] // order may change
    [InlineData("Turn on <b>Calendar</b> first", "Activez d’abord <b>Calendrier</b>")]
    [InlineData("Run <code>adb</code> then <code>adb devices</code>", "Lancez <code>adb</code> puis <code>adb devices</code>")]
    [InlineData("Push to /api/push/<key>", "Envoyez vers /api/push/<key>")]
    [InlineData("a < b", "a < b")]
    public void AValidTranslationIsAccepted(string english, string text) => Assert.Null(TranslationOverrides.Problem(english, text));

    [Theory]
    [InlineData("Turn on <b>Calendar</b> first", "Activez d’abord Calendrier</b>", "Keep <b>")] // a lost tag
    [InlineData("Turn on <b>Calendar</b> first", "Activez <b>d’abord</b> <b>Calendrier</b>", "Remove <b>, </b>")] // an extra tag
    [InlineData("Save", "Enregistrer<script>alert(1)</script>", "Remove <script>")]
    [InlineData("Save", "<img src=x onerror=alert(1)>", "Remove <img")]
    [InlineData("Turn on <b>Calendar</b>", "Activez <b>Calendrier</b><img src=x onerror=alert(1) ", "not closed")]
    [InlineData("Turn on <b>Calendar</b>", "Activez <img src=x onerror=alert(1) <b>Calendrier</b>", "not closed")]
    [InlineData("Turn on <b>Calendar</b>", "Activez <b onclick=alert(1)>Calendrier</b>", "Keep <b>")] // a tag with other attributes
    [InlineData("{n} more waiting", "autres en attente", "Keep {n}")]
    [InlineData("{n} more waiting", "{count} autres en attente", "Keep {n}")]
    [InlineData("Save", "Enregistrer {n}", "Remove {n}")]
    [InlineData("Save", "Enregistrer {n", "not closed")]
    public void ABrokenTranslationIsRefused(string english, string text, string why) =>
        Assert.Contains(why, TranslationOverrides.Problem(english, text));

    [Fact]
    public void ATranslationIsAtMost2000Characters()
    {
        Assert.Null(TranslationOverrides.Problem("Hint", new string('a', 2000)));
        Assert.Contains("2000", TranslationOverrides.Problem("Hint", new string('a', 2001)));
    }

    [Fact]
    public void ACatalogEntryIsCheckedAgainstItsKeyNotTheStoredEnglish()
    {
        // a hand-edited source cannot let markup in: a "tc:"/"tp:" key is the English text itself
        var forged = new TranslationOverride { Text = "<img src=x onerror=alert(1)>", Source = "<img src=x onerror=alert(1)>" };
        Assert.NotNull(TranslationOverrides.Problem("fr", "tc:Clock", forged));
        Assert.Null(TranslationOverrides.Problem("fr", "tp:Clock", new TranslationOverride { Text = "Horloge", Source = "" }));
    }

    [Theory]
    [InlineData("en", "s.save")] // English is the reference, it has no overrides
    [InlineData("français", "s.save")]
    [InlineData("fr", "")]
    [InlineData("fr", "s.save<script>")]
    public void UnknownLanguagesAndKeysAreRefused(string language, string key) =>
        Assert.NotNull(TranslationOverrides.Problem(language, key, new TranslationOverride { Text = "x", Source = "Save" }));

    [Fact]
    public void AnEmptyOverrideIsRefused() =>
        Assert.Contains("no text", TranslationOverrides.Problem("fr", "s.save", new TranslationOverride { Text = "", Source = "Save" }));

    [Fact]
    public void ReadingConfigJsonLeavesOutTheBrokenOverridesOnly()
    {
        var path = Path.Combine(_dir, "config.json");
        File.WriteAllText(path, """
            {"translations":{
              "fr":{
                "s.save":{"text":"Enregistrer","source":"Save","shipped":"Sauvegarder"},
                "s.cal.hint":{"text":"<img src=x onerror=alert(1)>","source":"Turn on <b>Calendar</b>"},
                "panel.moreWaiting":{"text":"autres","source":"{n} more waiting"},
                "tc:Clock":{"text":"Horloge"}
              },
              "en":{"s.save":{"text":"Store","source":"Save"}},
              "de":{"s.save":{"text":"","source":"Save"}}
            },
            "translationsIntended":{"fr":["wx.clear","wx.clear","bad key!"],"de":[]}}
            """);
        var cfg = new ConfigStore(path).Get();
        var fr = Assert.Single(cfg.Translations).Value;
        Assert.Equal(["s.save", "tc:Clock"], fr.Keys.Order(StringComparer.Ordinal));
        Assert.Equal("Sauvegarder", fr["s.save"].Shipped);
        Assert.Equal("", fr["tc:Clock"].Source);
        Assert.Equal(4, cfg.TranslationsDropped);
        Assert.Equal(["wx.clear"], Assert.Single(cfg.TranslationsIntended).Value);
    }

    [Fact]
    public void ASaveWithABrokenOverrideIsRefusedAndAGoodOneIsKept()
    {
        var bad = new Dictionary<string, Dictionary<string, TranslationOverride>>
        {
            ["fr"] = new() { ["s.cal.hint"] = new() { Text = "Activez <b>Calendrier</b> <script>x</script>", Source = "Turn on <b>Calendar</b>" } },
        };
        Assert.Contains("Remove <script>", TranslationOverrides.Invalid(bad));

        var path = Path.Combine(_dir, "config.json");
        File.WriteAllText(path, "{}");
        var store = new ConfigStore(path);
        var good = """{"translations":{"fr":{"s.cal.hint":{"text":"Activez <b>Calendrier</b>","source":"Turn on <b>Calendar</b>","shipped":"Activer <b>Agenda</b>"}}}}""";
        Assert.Null(TranslationOverrides.Invalid(JsonSerializer.Deserialize<AgentConfig>(good, ConfigStore.ReadOpts)!.Translations));
        Assert.Null(store.Save(good, null, out _));
        var saved = JsonDocument.Parse(File.ReadAllText(path)).RootElement.GetProperty("translations").GetProperty("fr").GetProperty("s.cal.hint");
        Assert.Equal("Activez <b>Calendrier</b>", saved.GetProperty("text").GetString());
        Assert.Equal("Activer <b>Agenda</b>", saved.GetProperty("shipped").GetString());
    }

    [Fact]
    public void ThePhoneGetsTheTextOnly()
    {
        var path = Path.Combine(_dir, "config.json");
        File.WriteAllText(path, """{"translations":{"fr":{"s.save":{"text":"Enregistrer","source":"Save","shipped":"Sauvegarder"}}},"translationsIntended":{"fr":["wx.clear"]}}""");
        var phone = JsonSerializer.SerializeToElement(new ConfigStore(path).Get().ToPublic(), ConfigStore.WriteOpts);
        var translations = phone.GetProperty("translations");
        Assert.Equal("Enregistrer", translations.GetProperty("fr").GetProperty("s.save").GetString());
        Assert.Single(translations.GetProperty("fr").EnumerateObject());
        Assert.False(phone.TryGetProperty("translationsIntended", out _));
    }
}
