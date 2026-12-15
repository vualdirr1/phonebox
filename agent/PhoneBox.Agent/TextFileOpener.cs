using System.ComponentModel;
using System.Diagnostics;

namespace PhoneBox.Agent;

/// <summary>Opens the agent's own text files (config.json, agent.log) from the Windows tray menu.</summary>
internal static class TextFileOpener
{
    /// <summary>
    /// Opens the file in Notepad, or, where Notepad is not installed (Windows 11 lets you remove it), in the program
    /// Windows opens this kind of file with. Returns null, or why neither could open it.
    /// </summary>
    internal static string? Open(string path, Action<ProcessStartInfo>? start = null)
    {
        start ??= psi => Process.Start(psi)?.Dispose();
        try
        {
            start(new ProcessStartInfo("notepad.exe", $"\"{path}\"") { UseShellExecute = true });
            return null;
        }
        catch (Win32Exception) { }
        try
        {
            start(new ProcessStartInfo(path) { UseShellExecute = true });
            return null;
        }
        catch (Win32Exception ex) { return ex.Message; }
    }
}
