using System.Text.RegularExpressions;

namespace PhoneBox.Agent;

/// <summary>
/// One correction of the shipped interface text (Settings › System › Translations): the user's text, and the English
/// text and the shipped translation it was made against, so an update that changes either can be pointed out.
/// </summary>
public sealed class TranslationOverride
{
    public string Text { get; set; } = "";
    /// <summary>The English text when the override was made. The placeholders and tags of the translation must be its own.</summary>
    public string Source { get; set; } = "";
    /// <summary>The shipped translation when the override was made (null when there was none).</summary>
    public string? Shipped { get; set; }
}

/// <summary>
/// The rules for <see cref="AgentConfig.Translations"/>. A translation may be written into the page as HTML (the strings
/// marked data-i18n-html), so it may hold exactly the placeholders ({n}) and tags (&lt;b&gt;) of its English text, in any
/// order, and nothing else that could become markup. The agent checks the text against the English it was saved with;
/// the panel and the settings page check it again against the English they ship, and fall back to the shipped text when
/// it does not match (a hand-edited config.json could claim any English).
/// </summary>
public static partial class TranslationOverrides
{
    // the longest shipped text has more than 1,100 characters: every one of them must fit, with room for a longer translation
    public const int MaxText = 2000, MaxSource = 2000, MaxKey = 2000, MaxPerLanguage = 5000, MaxLanguages = 40;

    // a placeholder such as {n}, or a tag such as <b>, </b>, <code> or <span id="x">
    [GeneratedRegex(@"\{\w+\}|</?[A-Za-z][^<>]*>")]
    private static partial Regex TokenRegex();
    // "en", "pt-BR", "zh-Hant"
    [GeneratedRegex(@"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$")]
    private static partial Regex LanguageRegex();
    // a dictionary key ("s.tr.title"), or a catalog ("tc:") or panel ("tp:") entry keyed by its English text
    [GeneratedRegex(@"^(?:[A-Za-z0-9_][A-Za-z0-9_.\-]{0,199}|t[cp]:[\s\S]+)$")]
    private static partial Regex KeyRegex();

    /// <summary>The placeholders and tags of <paramref name="text"/>, in order.</summary>
    public static List<string> Tokens(string? text) => TokenRegex().Matches(text ?? "").Select(m => m.Value).ToList();

    /// <summary>Why <paramref name="text"/> cannot stand for <paramref name="english"/>, or null.</summary>
    public static string? Problem(string? english, string? text)
    {
        english ??= ""; text ??= "";
        if (text.Length > MaxText) return $"At most {MaxText} characters";
        var want = Count(Tokens(english));
        var have = Count(Tokens(text));
        var lost = want.Where(w => have.GetValueOrDefault(w.Key) < w.Value).Select(w => w.Key).ToList();
        if (lost.Count > 0) return $"Keep {string.Join(", ", lost)} from the English text";
        var extra = have.Where(h => want.GetValueOrDefault(h.Key) < h.Value).Select(h => h.Key).ToList();
        if (extra.Count > 0) return $"Remove {string.Join(", ", extra)}: only the placeholders and tags of the English text are allowed";
        // what is left once the tokens are out must not open a tag or a placeholder of its own: "<img src=x onerror=…"
        // without its ">" would still become markup next to a following tag
        var rest = TokenRegex().Replace(text, "");
        var englishRest = TokenRegex().Replace(english, "");
        if (OpensMarkup(rest) && !OpensMarkup(englishRest) || rest.Count(c => c is '{' or '}') > englishRest.Count(c => c is '{' or '}'))
            return "A placeholder or a tag is not closed";
        return null;
    }

    // "<" followed by a letter, "/", "!" or "?" starts markup in HTML; "a < b" does not
    private static bool OpensMarkup(string s)
    {
        for (var i = s.IndexOf('<'); i >= 0 && i < s.Length - 1; i = s.IndexOf('<', i + 1))
            if (char.IsAsciiLetter(s[i + 1]) || s[i + 1] is '/' or '!' or '?') return true;
        return s.EndsWith('<');
    }

    private static Dictionary<string, int> Count(List<string> tokens)
    {
        var d = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var t in tokens) d[t] = d.GetValueOrDefault(t) + 1;
        return d;
    }

    /// <summary>Why one override cannot be kept, or null.</summary>
    public static string? Problem(string? language, string? key, TranslationOverride? o)
    {
        if (language is null || !LanguageRegex().IsMatch(language) || language == "en") return $"Translations: \"{Short(language)}\" is not a language code";
        if (key is null || key.Length > MaxKey || !KeyRegex().IsMatch(key)) return $"Translations: \"{Short(key)}\" is not a string of the interface";
        if (o is null || string.IsNullOrEmpty(o.Text)) return $"Translations ({language}): \"{Short(key)}\" has no text";
        if ((o.Source?.Length ?? 0) > MaxSource || (o.Shipped?.Length ?? 0) > MaxSource) return $"Translations ({language}): \"{Short(key)}\" is too long";
        // a catalog or panel entry is keyed by its English text: that is the English it must match
        var english = key.StartsWith("tc:", StringComparison.Ordinal) || key.StartsWith("tp:", StringComparison.Ordinal) ? key[3..] : o.Source;
        return Problem(english, o.Text) is { } p ? $"Translations ({language}): \"{Short(key)}\": {p}" : null;
    }

    private static string Short(string? s) => s is null ? "" : s.Length > 60 ? s[..60] + "…" : s;

    /// <summary>Why the overrides a settings save brings cannot be saved, or null: a broken one is refused, never dropped.</summary>
    public static string? Invalid(Dictionary<string, Dictionary<string, TranslationOverride>>? all)
    {
        if (all is null) return null;
        if (all.Count > MaxLanguages) return $"Translations: at most {MaxLanguages} languages";
        foreach (var (language, map) in all)
        {
            if (map is null) continue;
            if (map.Count > MaxPerLanguage) return $"Translations ({language}): at most {MaxPerLanguage} overrides";
            foreach (var (key, o) in map)
                if (Problem(language, key, o) is { } problem) return problem;
        }
        return null;
    }

    /// <summary>The overrides that follow the rules; the others (a hand-edited file) are left out, and counted in
    /// <paramref name="dropped"/>.</summary>
    public static Dictionary<string, Dictionary<string, TranslationOverride>> Normalized(
        Dictionary<string, Dictionary<string, TranslationOverride>>? all, out int dropped)
    {
        dropped = 0;
        var result = new Dictionary<string, Dictionary<string, TranslationOverride>>(StringComparer.Ordinal);
        foreach (var (language, map) in all ?? [])
        {
            if (map is null) continue;
            if (result.Count >= MaxLanguages) { dropped += map.Count; continue; }
            var kept = new Dictionary<string, TranslationOverride>(StringComparer.Ordinal);
            foreach (var (key, o) in map)
            {
                if (kept.Count >= MaxPerLanguage || Problem(language, key, o) is not null) { dropped++; continue; }
                o.Source ??= "";
                kept[key] = o;
            }
            if (kept.Count > 0) result[language] = kept;
        }
        return result;
    }

    /// <summary>The "different on purpose" marks of the editor: only keys, only for languages and keys that look right.</summary>
    public static Dictionary<string, List<string>> NormalizedIntended(Dictionary<string, List<string>>? all)
    {
        var result = new Dictionary<string, List<string>>(StringComparer.Ordinal);
        foreach (var (language, keys) in all ?? [])
        {
            if (result.Count >= MaxLanguages || !LanguageRegex().IsMatch(language)) continue;
            var kept = (keys ?? []).Where(k => k is not null && k.Length <= MaxKey && KeyRegex().IsMatch(k))
                .Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).Take(MaxPerLanguage).ToList();
            if (kept.Count > 0) result[language] = kept;
        }
        return result;
    }

    /// <summary>What a phone gets: the text of each override, by language and key. The phone checks each one again
    /// against the English it ships before using it.</summary>
    public static Dictionary<string, Dictionary<string, string>> ForPhone(Dictionary<string, Dictionary<string, TranslationOverride>>? all) =>
        (all ?? []).Where(l => l.Value is { Count: > 0 })
            .ToDictionary(l => l.Key, l => l.Value.ToDictionary(o => o.Key, o => o.Value.Text, StringComparer.Ordinal), StringComparer.Ordinal);
}
