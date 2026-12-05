using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

namespace FlareOne
{
    static class PatcherLauncher
    {
        [STAThread]
        static void Main(string[] args)
        {
            try
            {
                string baseDir = AppDomain.CurrentDomain.BaseDirectory;
                string exeName = "Flare One.exe";
                string exePath = Path.Combine(baseDir, exeName);

                if (!File.Exists(exePath))
                {
                    string[] candidates = new string[]
                    {
                        Path.Combine(baseDir, "..", exeName),
                        Path.Combine(baseDir, "win-unpacked", exeName),
                        Path.Combine(baseDir, "..", "win-unpacked", exeName),
                        Path.Combine(baseDir, "release", "win-unpacked", exeName),
                        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Flare One", exeName),
                        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Flare One", exeName),
                        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "procashier-system", exeName)
                    };

                    foreach (var c in candidates)
                    {
                        if (File.Exists(c))
                        {
                            exePath = Path.GetFullPath(c);
                            break;
                        }
                    }
                }

                if (!File.Exists(exePath))
                {
                    MessageBox.Show(
                        "لم يتم العثور على الملف الرئيسي للنظام (Flare One.exe).\nيرجى التأكد من تشغيل الباتشر من نفس مجلد البرنامج.",
                        "Flare One Patcher",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return;
                }

                var psi = new ProcessStartInfo
                {
                    FileName = exePath,
                    Arguments = "--patcher",
                    WorkingDirectory = Path.GetDirectoryName(exePath)
                };
                Process.Start(psi);
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "حدث خطأ أثناء تشغيل أداة الباتشر:\n" + ex.Message,
                    "Flare One Patcher Error",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
            }
        }
    }
}
