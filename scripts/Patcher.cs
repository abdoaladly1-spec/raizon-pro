using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;

namespace FlareOne.PatcherLauncher
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            try
            {
                string baseDir = AppDomain.CurrentDomain.BaseDirectory;
                string exeName = "Flare One.exe";

                string[] candidatePaths = new string[]
                {
                    Path.Combine(baseDir, exeName),
                    Path.Combine(baseDir, "..", exeName),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Flare One", exeName),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "procashier-system", exeName),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Flare One", exeName),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Flare One", exeName),
                    Path.Combine(baseDir, "release", "win-unpacked", exeName)
                };

                string targetExe = null;
                foreach (string path in candidatePaths)
                {
                    if (File.Exists(path))
                    {
                        targetExe = Path.GetFullPath(path);
                        break;
                    }
                }

                if (string.IsNullOrEmpty(targetExe))
                {
                    MessageBox.Show(
                        "تعذر العثور على ملف تشغيل التطبيق (Flare One.exe).\nيرجى التأكد من تثبيت النظام أولاً أو وضع Patcher بجانب ملف التطبيق.",
                        "Flare One Patcher",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Warning
                    );
                    return;
                }

                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = targetExe;
                psi.Arguments = "--patcher";
                psi.WorkingDirectory = Path.GetDirectoryName(targetExe);
                psi.UseShellExecute = true;

                Process.Start(psi);
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "حدث خطأ أثناء تشغيل Patcher:\n" + ex.Message,
                    "Flare One Patcher Error",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
            }
        }
    }
}
