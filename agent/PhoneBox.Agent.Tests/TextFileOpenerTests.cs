using System.ComponentModel;
using System.Diagnostics;
using PhoneBox.Agent;
using Xunit;

/// <summary>The tray menu's "Open log" and "Edit config.json"; no program is started here.</summary>
public sealed class TextFileOpenerTests
{
    private const string Log = @"C:\Users\Jane Doe\AppData\Local\PhoneBox\agent.log";

    private static (string? Error, List<(string File, string Args)> Asked) Open(params string[] missing)
    {
        var asked = new List<(string, string)>();
        var error = TextFileOpener.Open(Log, psi =>
        {
            Assert.True(psi.UseShellExecute); // without it only an .exe can be started, not a file
            asked.Add((psi.FileName, psi.Arguments));
            if (missing.Contains(psi.FileName)) throw new Win32Exception(2, "not found: " + psi.FileName);
        });
        return (error, asked);
    }

    [Fact]
    public void NotepadOpensTheFile()
    {
        var (error, asked) = Open();
        Assert.Null(error);
        Assert.Equal([("notepad.exe", $"\"{Log}\"")], asked); // quoted: the path can hold spaces
    }

    [Fact]
    public void WithoutNotepadTheFilesOwnProgramOpensIt()
    {
        var (error, asked) = Open("notepad.exe");
        Assert.Null(error);
        Assert.Equal((Log, ""), asked[^1]);
        Assert.Equal(2, asked.Count);
    }

    [Fact]
    public void WhenNothingOpensItTheReasonIsReturned()
    {
        var (error, _) = Open("notepad.exe", Log);
        Assert.Equal("not found: " + Log, error);
    }
}
