using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Principal;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using Microsoft.Win32;

namespace RaiZonInstaller
{
    public class App : Application
    {
        public const string AppVersion = "1.0.3";

        [STAThread]
        public static void Main(string[] args)
        {
            if (!IsAdministrator())
            {
                try
                {
                    var startInfo = new ProcessStartInfo
                    {
                        FileName = Assembly.GetExecutingAssembly().Location,
                        Arguments = args != null && args.Length > 0 ? string.Join(" ", args) : "",
                        UseShellExecute = true,
                        Verb = "runas"
                    };
                    Process.Start(startInfo);
                    return;
                }
                catch
                {
                    // User declined UAC, continue
                }
            }

            bool isSilent = args != null && Array.Exists(args, a =>
                !string.IsNullOrEmpty(a) && (
                    a.Equals("/S", StringComparison.OrdinalIgnoreCase) ||
                    a.Equals("/SILENT", StringComparison.OrdinalIgnoreCase) ||
                    a.Equals("/VERYSILENT", StringComparison.OrdinalIgnoreCase) ||
                    a.Equals("--silent", StringComparison.OrdinalIgnoreCase) ||
                    a.Equals("--auto-update", StringComparison.OrdinalIgnoreCase)
                )
            );

            if (isSilent)
            {
                RunSilentInstall(args);
                return;
            }

            var app = new App();
            app.Run(new InstallerWindow(args));
        }

        private static void RunSilentInstall(string[] args)
        {
            try
            {
                string targetDir = InstallerWindow.DetectExistingInstallDir(args);
                if (string.IsNullOrEmpty(targetDir))
                {
                    targetDir = @"C:\Program Files\Flare One";
                }

                int retries = 0;
                while (retries < 12)
                {
                    var procs = Process.GetProcessesByName("Flare One");
                    if (procs == null || procs.Length == 0) break;
                    try
                    {
                        foreach (var p in procs)
                        {
                            if (!p.HasExited) p.Kill();
                        }
                    }
                    catch { }
                    Thread.Sleep(500);
                    retries++;
                }

                Directory.CreateDirectory(targetDir);
                var asm = Assembly.GetExecutingAssembly();
                using (var stream = asm.GetManifestResourceStream("AppPayload"))
                {
                    if (stream != null)
                    {
                        using (var zip = new ZipArchive(stream, ZipArchiveMode.Read))
                        {
                            foreach (var entry in zip.Entries)
                            {
                                string destFile = System.IO.Path.Combine(targetDir, entry.FullName);
                                string destFolder = System.IO.Path.GetDirectoryName(destFile);
                                if (!string.IsNullOrEmpty(destFolder))
                                    Directory.CreateDirectory(destFolder);

                                if (!string.IsNullOrEmpty(entry.Name))
                                {
                                    entry.ExtractToFile(destFile, true);
                                }
                            }
                        }
                    }
                }

                InstallerWindow.CreateShortcutsStatic(targetDir);
                InstallerWindow.RegisterUninstallerStatic(targetDir);

                string mainExe = System.IO.Path.Combine(targetDir, "Flare One.exe");
                if (File.Exists(mainExe))
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = mainExe,
                        WorkingDirectory = targetDir
                    });
                }
            }
            catch (Exception ex)
            {
                try
                {
                    File.WriteAllText(System.IO.Path.Combine(System.IO.Path.GetTempPath(), "flareone_update_error.log"), ex.ToString());
                }
                catch { }
            }
        }

        private static bool IsAdministrator()
        {
            try
            {
                var identity = WindowsIdentity.GetCurrent();
                var principal = new WindowsPrincipal(identity);
                return principal.IsInRole(WindowsBuiltInRole.Administrator);
            }
            catch
            {
                return false;
            }
        }
    }

    public class InstallerWindow : Window
    {
        // Architectural Neutral Dark Palette (No AI Neon Purple / No Cliché Glows)
        private static SolidColorBrush BrushOf(string hex)
        {
            return new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex));
        }

        private readonly SolidColorBrush BgStage = BrushOf("#0C1017");
        private readonly SolidColorBrush BgSidebar = BrushOf("#111620");
        private readonly SolidColorBrush BgSurface = BrushOf("#161D2A");
        private readonly SolidColorBrush BgSurfaceHover = BrushOf("#1E2738");
        private readonly SolidColorBrush BorderSubtle = BrushOf("#222B3B");
        private readonly SolidColorBrush BorderFocus = BrushOf("#10B981");
        private readonly SolidColorBrush TextPrimary = BrushOf("#F8FAFC");
        private readonly SolidColorBrush TextSecondary = BrushOf("#94A3B8");
        private readonly SolidColorBrush TextMuted = BrushOf("#64748B");
        private readonly SolidColorBrush AccentEmerald = BrushOf("#10B981");
        private readonly SolidColorBrush AccentEmeraldHover = BrushOf("#059669");
        private readonly SolidColorBrush AccentEmeraldSoft = BrushOf("#142E27");

        private TextBox txtPath;
        private TextBlock lblDiskInfo;
        private Grid viewWelcome;
        private Grid viewInstalling;
        private Grid viewCompleted;

        private Border prgTrack;
        private Border prgFill;
        private TextBlock lblStatus;
        private TextBlock lblPercent;
        private TextBlock lblPhase1;
        private TextBlock lblPhase2;
        private TextBlock lblPhase3;

        private CheckBox chkLaunch;
        private CheckBox chkWelcomeDesktop;

        private Border btnPrimaryBorder;
        private TextBlock btnPrimaryText;
        private Border btnCancelBorder;

        // Sidebar step indicators
        private Border[] stepDots = new Border[3];
        private TextBlock[] stepNums = new TextBlock[3];
        private TextBlock[] stepLabels = new TextBlock[3];

        // Custom Exit Confirmation Modal
        private Grid modalOverlay;
        private bool isConfirmedExit = false;
        private bool isInstallingNow = false;

        private string installDir = @"C:\Program Files\Flare One";

        public InstallerWindow(string[] args = null)
        {
            string detectedDir = DetectExistingInstallDir(args);
            if (!string.IsNullOrEmpty(detectedDir))
            {
                installDir = detectedDir;
            }

            Title = "تثبيت فلير وان — Flare One";
            Width = 820;
            Height = 510;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            FontFamily = new FontFamily("Segoe UI, Tahoma");

            // Outer Frame (Refined native architectural border & subtle natural shadow)
            var frameWrapper = new Grid { Margin = new Thickness(14) };

            var outerBorder = new Border
            {
                CornerRadius = new CornerRadius(12),
                BorderThickness = new Thickness(1),
                BorderBrush = BorderSubtle,
                Background = BgStage,
                ClipToBounds = true,
                Effect = new DropShadowEffect
                {
                    Color = Colors.Black,
                    BlurRadius = 24,
                    ShadowDepth = 6,
                    Direction = 270,
                    Opacity = 0.45
                }
            };

            var mainContainer = new Grid();

            // 2-Column Editorial RTL Split: Right Sidebar (248px) + Left Main Stage (*)
            var splitGrid = new Grid { FlowDirection = FlowDirection.RightToLeft };
            splitGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(248) });
            splitGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

            // 1. Right Brand & Steps Rail
            var sidebar = CreateSidebar();
            Grid.SetColumn(sidebar, 0);
            splitGrid.Children.Add(sidebar);

            // 2. Left Stage (Window controls + Views + Footer)
            var stageGrid = new Grid { Background = BgStage };
            stageGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(42) });
            stageGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            stageGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(68) });

            var topBar = CreateTopBar();
            Grid.SetRow(topBar, 0);
            stageGrid.Children.Add(topBar);

            var viewsHost = new Grid { Margin = new Thickness(34, 12, 34, 18) };
            viewWelcome = CreateWelcomeView();
            viewInstalling = CreateInstallingView();
            viewInstalling.Visibility = Visibility.Collapsed;
            viewCompleted = CreateCompletedView();
            viewCompleted.Visibility = Visibility.Collapsed;

            viewsHost.Children.Add(viewWelcome);
            viewsHost.Children.Add(viewInstalling);
            viewsHost.Children.Add(viewCompleted);
            Grid.SetRow(viewsHost, 1);
            stageGrid.Children.Add(viewsHost);

            var footerBar = CreateFooterBar();
            Grid.SetRow(footerBar, 2);
            stageGrid.Children.Add(footerBar);

            Grid.SetColumn(stageGrid, 1);
            splitGrid.Children.Add(stageGrid);

            mainContainer.Children.Add(splitGrid);

            // 3. Exit Confirmation Overlay
            modalOverlay = CreateConfirmModal();
            modalOverlay.Visibility = Visibility.Collapsed;
            mainContainer.Children.Add(modalOverlay);

            outerBorder.Child = mainContainer;
            frameWrapper.Children.Add(outerBorder);
            Content = frameWrapper;

            SetActiveStep(0);
            UpdateDiskSpaceLabel();

            Closing += (s, e) =>
            {
                if (!isConfirmedExit && viewCompleted.Visibility != Visibility.Visible)
                {
                    e.Cancel = true;
                    if (!isInstallingNow) ShowConfirmModal();
                }
            };
        }

        private Border CreateSidebar()
        {
            var sideBorder = new Border
            {
                Background = BgSidebar,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(0, 0, 1, 0),
                Padding = new Thickness(24, 26, 24, 22)
            };

            sideBorder.MouseLeftButtonDown += (s, e) =>
            {
                if (e.LeftButton == MouseButtonState.Pressed) DragMove();
            };

            var dock = new DockPanel { LastChildFill = true };

            // Top: Crisp Brand Mark + Wordmark
            var brandPanel = new StackPanel { Orientation = Orientation.Vertical };
            DockPanel.SetDock(brandPanel, Dock.Top);

            var logoRow = new StackPanel
            {
                Orientation = Orientation.Horizontal,
                VerticalAlignment = VerticalAlignment.Center
            };

            var logoFrame = new Border
            {
                Width = 40,
                Height = 40,
                CornerRadius = new CornerRadius(10),
                Background = BgSurface,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(1),
                Margin = new Thickness(0, 0, 12, 0)
            };

            var iconSrc = GetAppIcon();
            if (iconSrc != null)
            {
                logoFrame.Child = new Image
                {
                    Source = iconSrc,
                    Width = 26,
                    Height = 26,
                    Stretch = Stretch.Uniform
                };
            }
            logoRow.Children.Add(logoFrame);

            var titleStack = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
            titleStack.Children.Add(new TextBlock
            {
                Text = "FLARE ONE",
                Foreground = TextPrimary,
                FontSize = 15,
                FontWeight = FontWeights.Bold
            });
            titleStack.Children.Add(new TextBlock
            {
                Text = "POS Suite · v" + App.AppVersion,
                Foreground = TextMuted,
                FontSize = 11,
                FontWeight = FontWeights.SemiBold,
                Margin = new Thickness(0, 1, 0, 0),
                FlowDirection = FlowDirection.LeftToRight,
                HorizontalAlignment = HorizontalAlignment.Left
            });
            logoRow.Children.Add(titleStack);
            brandPanel.Children.Add(logoRow);

            // Hairline divider
            brandPanel.Children.Add(new Border
            {
                Height = 1,
                Background = BorderSubtle,
                Margin = new Thickness(0, 22, 0, 22)
            });

            dock.Children.Add(brandPanel);

            // Bottom: Subtle authentic metadata
            var bottomMeta = new StackPanel { Orientation = Orientation.Vertical };
            DockPanel.SetDock(bottomMeta, Dock.Bottom);
            bottomMeta.Children.Add(new Border
            {
                Height = 1,
                Background = BorderSubtle,
                Margin = new Thickness(0, 0, 0, 14)
            });
            bottomMeta.Children.Add(new TextBlock
            {
                Text = "إصدار سطح المكتب • Windows x64",
                Foreground = TextMuted,
                FontSize = 11,
                Margin = new Thickness(0, 0, 0, 4)
            });
            bottomMeta.Children.Add(new TextBlock
            {
                Text = "Flare One © 2026",
                Foreground = BrushOf("#475569"),
                FontSize = 10.5,
                FlowDirection = FlowDirection.LeftToRight,
                HorizontalAlignment = HorizontalAlignment.Right
            });
            dock.Children.Add(bottomMeta);

            // Center: 3-Step Vertical Progress Rail
            var stepsStack = new StackPanel { VerticalAlignment = VerticalAlignment.Top };
            string[] titles = { "الإعداد والمسار", "تثبيت الملفات", "جاهز للتشغيل" };
            string[] subtitles = { "تحديد مجلد التثبيت والخيارات", "استخراج الحزم وتسجيل النظام", "تشغيل فلير وان والبدء فوراً" };

            for (int i = 0; i < 3; i++)
            {
                var row = new Grid { Margin = new Thickness(0, 0, 0, 18) };
                row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(30) });
                row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

                var dot = new Border
                {
                    Width = 24,
                    Height = 24,
                    CornerRadius = new CornerRadius(12),
                    Background = BgSurface,
                    BorderBrush = BorderSubtle,
                    BorderThickness = new Thickness(1),
                    VerticalAlignment = VerticalAlignment.Top,
                    Margin = new Thickness(0, 2, 0, 0)
                };

                var num = new TextBlock
                {
                    Text = (i + 1).ToString(),
                    Foreground = TextMuted,
                    FontSize = 11,
                    FontWeight = FontWeights.Bold,
                    HorizontalAlignment = HorizontalAlignment.Center,
                    VerticalAlignment = VerticalAlignment.Center
                };
                dot.Child = num;
                Grid.SetColumn(dot, 0);
                row.Children.Add(dot);

                var textCol = new StackPanel { Margin = new Thickness(8, 0, 0, 0) };
                var lbl = new TextBlock
                {
                    Text = titles[i],
                    Foreground = TextMuted,
                    FontSize = 12.5,
                    FontWeight = FontWeights.SemiBold
                };
                var sub = new TextBlock
                {
                    Text = subtitles[i],
                    Foreground = BrushOf("#475569"),
                    FontSize = 10.5,
                    Margin = new Thickness(0, 2, 0, 0)
                };
                textCol.Children.Add(lbl);
                textCol.Children.Add(sub);
                Grid.SetColumn(textCol, 1);
                row.Children.Add(textCol);

                stepDots[i] = dot;
                stepNums[i] = num;
                stepLabels[i] = lbl;

                stepsStack.Children.Add(row);
            }

            dock.Children.Add(stepsStack);
            sideBorder.Child = dock;
            return sideBorder;
        }

        private void SetActiveStep(int activeIndex)
        {
            for (int i = 0; i < 3; i++)
            {
                if (i < activeIndex)
                {
                    stepDots[i].Background = AccentEmeraldSoft;
                    stepDots[i].BorderBrush = AccentEmerald;
                    stepNums[i].Text = "✓";
                    stepNums[i].Foreground = AccentEmerald;
                    stepLabels[i].Foreground = TextSecondary;
                }
                else if (i == activeIndex)
                {
                    stepDots[i].Background = AccentEmerald;
                    stepDots[i].BorderBrush = AccentEmerald;
                    stepNums[i].Text = (i + 1).ToString();
                    stepNums[i].Foreground = BrushOf("#042016");
                    stepLabels[i].Foreground = TextPrimary;
                }
                else
                {
                    stepDots[i].Background = BgSurface;
                    stepDots[i].BorderBrush = BorderSubtle;
                    stepNums[i].Text = (i + 1).ToString();
                    stepNums[i].Foreground = TextMuted;
                    stepLabels[i].Foreground = TextMuted;
                }
            }
        }

        private Grid CreateTopBar()
        {
            var bar = new Grid { Background = Brushes.Transparent, Height = 42 };
            bar.MouseLeftButtonDown += (s, e) =>
            {
                if (e.LeftButton == MouseButtonState.Pressed) DragMove();
            };

            var controls = new StackPanel
            {
                Orientation = Orientation.Horizontal,
                HorizontalAlignment = HorizontalAlignment.Right,
                VerticalAlignment = VerticalAlignment.Center,
                Margin = new Thickness(0, 0, 12, 0),
                FlowDirection = FlowDirection.LeftToRight
            };

            controls.Children.Add(CreateWindowBtn("─", 11, () => WindowState = WindowState.Minimized, false));
            controls.Children.Add(CreateWindowBtn("✕", 12, () =>
            {
                if (viewCompleted.Visibility == Visibility.Visible)
                {
                    isConfirmedExit = true;
                    Close();
                }
                else if (!isInstallingNow)
                {
                    ShowConfirmModal();
                }
            }, true));

            bar.Children.Add(controls);
            return bar;
        }

        private Border CreateWindowBtn(string glyph, double size, Action onClick, bool isClose)
        {
            var b = new Border
            {
                Width = 32,
                Height = 28,
                CornerRadius = new CornerRadius(6),
                Background = Brushes.Transparent,
                Cursor = Cursors.Hand,
                Margin = new Thickness(2, 0, 0, 0)
            };
            var tb = new TextBlock
            {
                Text = glyph,
                FontSize = size,
                Foreground = TextMuted,
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center
            };
            b.Child = tb;

            b.MouseEnter += (s, e) =>
            {
                b.Background = isClose ? BrushOf("#DC2626") : BgSurface;
                tb.Foreground = Brushes.White;
            };
            b.MouseLeave += (s, e) =>
            {
                b.Background = Brushes.Transparent;
                tb.Foreground = TextMuted;
            };
            b.MouseLeftButtonDown += (s, e) =>
            {
                e.Handled = true;
                if (onClick != null) onClick();
            };
            return b;
        }

        private Grid CreateWelcomeView()
        {
            var grid = new Grid();
            grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            grid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });

            // Header block
            var header = new StackPanel { Margin = new Thickness(0, 6, 0, 26) };
            header.Children.Add(new TextBlock
            {
                Text = "تثبيت نظام فلير وان",
                Foreground = TextPrimary,
                FontSize = 23,
                FontWeight = FontWeights.Bold
            });
            header.Children.Add(new TextBlock
            {
                Text = "سيقوم هذا المعالج بتثبيت تطبيق نقاط البيع والكاشير وإعداد الاختصارات تلقائياً على جهازك.",
                Foreground = TextSecondary,
                FontSize = 13,
                TextWrapping = TextWrapping.Wrap,
                LineHeight = 21,
                Margin = new Thickness(0, 8, 0, 0)
            });
            Grid.SetRow(header, 0);
            grid.Children.Add(header);

            // Install Destination Card
            var pathCard = new Border
            {
                Background = BgSurface,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(10),
                Padding = new Thickness(16, 14, 16, 14),
                Margin = new Thickness(0, 0, 0, 16)
            };

            var pathStack = new StackPanel();
            pathStack.Children.Add(new TextBlock
            {
                Text = "مجلد التثبيت",
                Foreground = TextPrimary,
                FontSize = 12,
                FontWeight = FontWeights.SemiBold,
                Margin = new Thickness(0, 0, 0, 10)
            });

            var inputRow = new Grid();
            inputRow.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            inputRow.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            var inputWrap = new Border
            {
                Background = BgStage,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(8),
                Padding = new Thickness(10, 0, 10, 0),
                Height = 38,
                Margin = new Thickness(0, 0, 10, 0)
            };

            txtPath = new TextBox
            {
                Text = installDir,
                Background = Brushes.Transparent,
                Foreground = TextPrimary,
                BorderThickness = new Thickness(0),
                VerticalContentAlignment = VerticalAlignment.Center,
                FontSize = 12.5,
                FontFamily = new FontFamily("Consolas, Segoe UI"),
                FlowDirection = FlowDirection.LeftToRight,
                CaretBrush = AccentEmerald
            };
            txtPath.TextChanged += (s, e) => UpdateDiskSpaceLabel();
            inputWrap.Child = txtPath;
            Grid.SetColumn(inputWrap, 0);
            inputRow.Children.Add(inputWrap);

            var btnBrowse = CreateSecondaryButton("تغيير...", 86, 38, () =>
            {
                using (var dlg = new System.Windows.Forms.FolderBrowserDialog())
                {
                    dlg.Description = "اختر مجلد تثبيت برنامج Flare One";
                    dlg.SelectedPath = Directory.Exists(txtPath.Text) ? txtPath.Text : @"C:\Program Files";
                    if (dlg.ShowDialog() == System.Windows.Forms.DialogResult.OK)
                    {
                        string chosen = dlg.SelectedPath;
                        if (!chosen.EndsWith("Flare One", StringComparison.OrdinalIgnoreCase))
                        {
                            chosen = System.IO.Path.Combine(chosen, "Flare One");
                        }
                        txtPath.Text = chosen;
                    }
                }
            });
            Grid.SetColumn(btnBrowse, 1);
            inputRow.Children.Add(btnBrowse);

            pathStack.Children.Add(inputRow);

            lblDiskInfo = new TextBlock
            {
                Text = "المساحة المطلوبة: ~220 MB",
                Foreground = TextMuted,
                FontSize = 11,
                Margin = new Thickness(0, 9, 0, 0)
            };
            pathStack.Children.Add(lblDiskInfo);

            pathCard.Child = pathStack;
            Grid.SetRow(pathCard, 1);
            grid.Children.Add(pathCard);

            // Desktop shortcut option
            var optBorder = new Border
            {
                Background = BgSurface,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(10),
                Padding = new Thickness(16, 12, 16, 12),
                VerticalAlignment = VerticalAlignment.Top
            };

            chkWelcomeDesktop = new CheckBox
            {
                Content = "إنشاء اختصار لبرنامج Flare One على سطح المكتب",
                IsChecked = true,
                Foreground = TextPrimary,
                FontSize = 12.5,
                FontWeight = FontWeights.Medium,
                VerticalContentAlignment = VerticalAlignment.Center,
                Cursor = Cursors.Hand
            };
            optBorder.Child = chkWelcomeDesktop;
            Grid.SetRow(optBorder, 2);
            grid.Children.Add(optBorder);

            return grid;
        }

        private Grid CreateInstallingView()
        {
            var grid = new Grid { VerticalAlignment = VerticalAlignment.Center };
            grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

            var head = new StackPanel { Margin = new Thickness(0, 0, 0, 26) };
            head.Children.Add(new TextBlock
            {
                Text = "جارٍ تثبيت فلير وان...",
                Foreground = TextPrimary,
                FontSize = 22,
                FontWeight = FontWeights.Bold
            });
            head.Children.Add(new TextBlock
            {
                Text = "يرجى الانتظار قليلاً ريثما يتم نسخ الملفات وتهيئة النظام على جهازك.",
                Foreground = TextSecondary,
                FontSize = 12.5,
                Margin = new Thickness(0, 6, 0, 0)
            });
            Grid.SetRow(head, 0);
            grid.Children.Add(head);

            // Clean Slim Progress Card
            var progCard = new Border
            {
                Background = BgSurface,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(10),
                Padding = new Thickness(18, 16, 18, 16),
                Margin = new Thickness(0, 0, 0, 18)
            };

            var progStack = new StackPanel();
            var labelRow = new Grid { Margin = new Thickness(0, 0, 0, 10) };
            labelRow.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            labelRow.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            lblStatus = new TextBlock
            {
                Text = "جاري تحضير الحزمة...",
                Foreground = TextSecondary,
                FontSize = 12,
                TextTrimming = TextTrimming.CharacterEllipsis
            };
            Grid.SetColumn(lblStatus, 0);
            labelRow.Children.Add(lblStatus);

            lblPercent = new TextBlock
            {
                Text = "0%",
                Foreground = AccentEmerald,
                FontSize = 14,
                FontWeight = FontWeights.Bold,
                FontFamily = new FontFamily("Consolas, Segoe UI"),
                FlowDirection = FlowDirection.LeftToRight,
                Margin = new Thickness(12, 0, 0, 0)
            };
            Grid.SetColumn(lblPercent, 1);
            labelRow.Children.Add(lblPercent);
            progStack.Children.Add(labelRow);

            prgTrack = new Border
            {
                Height = 8,
                CornerRadius = new CornerRadius(4),
                Background = BgStage,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(1),
                ClipToBounds = true,
                FlowDirection = FlowDirection.LeftToRight
            };
            prgFill = new Border
            {
                Height = 8,
                Width = 0,
                CornerRadius = new CornerRadius(4),
                Background = AccentEmerald,
                HorizontalAlignment = HorizontalAlignment.Left
            };
            prgTrack.Child = prgFill;
            progStack.Children.Add(prgTrack);

            progCard.Child = progStack;
            Grid.SetRow(progCard, 1);
            grid.Children.Add(progCard);

            // Subtle 3-Phase Live Checklist
            var phaseStack = new StackPanel { Margin = new Thickness(4, 2, 4, 0) };
            lblPhase1 = new TextBlock { Text = "• استخراج ملفات التطبيق والخدمات", Foreground = TextPrimary, FontSize = 12, Margin = new Thickness(0, 0, 0, 6) };
            lblPhase2 = new TextBlock { Text = "• إنشاء اختصارات سطح المكتب وقائمة ابدأ", Foreground = TextMuted, FontSize = 12, Margin = new Thickness(0, 0, 0, 6) };
            lblPhase3 = new TextBlock { Text = "• تسجيل الإصدار في نظام Windows", Foreground = TextMuted, FontSize = 12 };
            phaseStack.Children.Add(lblPhase1);
            phaseStack.Children.Add(lblPhase2);
            phaseStack.Children.Add(lblPhase3);
            Grid.SetRow(phaseStack, 2);
            grid.Children.Add(phaseStack);

            return grid;
        }

        private Grid CreateCompletedView()
        {
            var grid = new Grid { VerticalAlignment = VerticalAlignment.Center };
            var stack = new StackPanel();

            // Minimal crisp vector check badge
            var badge = new Border
            {
                Width = 52,
                Height = 52,
                CornerRadius = new CornerRadius(26),
                Background = AccentEmeraldSoft,
                BorderBrush = AccentEmerald,
                BorderThickness = new Thickness(1.5),
                HorizontalAlignment = HorizontalAlignment.Left,
                Margin = new Thickness(0, 0, 0, 18)
            };
            badge.Child = new TextBlock
            {
                Text = "✓",
                Foreground = AccentEmerald,
                FontSize = 24,
                FontWeight = FontWeights.Bold,
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center
            };
            stack.Children.Add(badge);

            stack.Children.Add(new TextBlock
            {
                Text = "اكتمل التثبيت بنجاح",
                Foreground = TextPrimary,
                FontSize = 23,
                FontWeight = FontWeights.Bold
            });

            stack.Children.Add(new TextBlock
            {
                Text = "تم تثبيت فلير وان (الإصدار " + App.AppVersion + ") بنجاح وأصبح جاهزاً للعمل الفوري.",
                Foreground = TextSecondary,
                FontSize = 13,
                TextWrapping = TextWrapping.Wrap,
                LineHeight = 21,
                Margin = new Thickness(0, 8, 0, 22)
            });

            var launchBox = new Border
            {
                Background = BgSurface,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(10),
                Padding = new Thickness(16, 13, 16, 13)
            };
            chkLaunch = new CheckBox
            {
                Content = "تشغيل برنامج Flare One فور إغلاق المثبت",
                IsChecked = true,
                Foreground = TextPrimary,
                FontSize = 12.5,
                FontWeight = FontWeights.SemiBold,
                VerticalContentAlignment = VerticalAlignment.Center,
                Cursor = Cursors.Hand
            };
            launchBox.Child = chkLaunch;
            stack.Children.Add(launchBox);

            grid.Children.Add(stack);
            return grid;
        }

        private Border CreateFooterBar()
        {
            var footer = new Border
            {
                Background = BgStage,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(0, 1, 0, 0),
                Padding = new Thickness(34, 0, 34, 0)
            };

            var row = new Grid { VerticalAlignment = VerticalAlignment.Center };
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            btnCancelBorder = CreateSecondaryButton("إلغاء", 92, 38, () => ShowConfirmModal());
            btnCancelBorder.HorizontalAlignment = HorizontalAlignment.Left;
            Grid.SetColumn(btnCancelBorder, 0);
            row.Children.Add(btnCancelBorder);

            btnPrimaryBorder = new Border
            {
                MinWidth = 136,
                Height = 38,
                Padding = new Thickness(20, 0, 20, 0),
                CornerRadius = new CornerRadius(8),
                Background = AccentEmerald,
                Cursor = Cursors.Hand
            };
            btnPrimaryText = new TextBlock
            {
                Text = "تثبيت الآن",
                Foreground = BrushOf("#032016"),
                FontSize = 13,
                FontWeight = FontWeights.Bold,
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center
            };
            btnPrimaryBorder.Child = btnPrimaryText;
            btnPrimaryBorder.MouseEnter += (s, e) => btnPrimaryBorder.Background = AccentEmeraldHover;
            btnPrimaryBorder.MouseLeave += (s, e) => btnPrimaryBorder.Background = AccentEmerald;
            btnPrimaryBorder.MouseLeftButtonDown += (s, e) => OnPrimaryClick();

            Grid.SetColumn(btnPrimaryBorder, 1);
            row.Children.Add(btnPrimaryBorder);

            footer.Child = row;
            return footer;
        }

        private Border CreateSecondaryButton(string text, double width, double height, Action onClick)
        {
            var b = new Border
            {
                Width = width,
                Height = height,
                CornerRadius = new CornerRadius(8),
                Background = BgSurface,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(1),
                Cursor = Cursors.Hand
            };
            b.Child = new TextBlock
            {
                Text = text,
                Foreground = TextPrimary,
                FontSize = 12.5,
                FontWeight = FontWeights.SemiBold,
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center
            };
            b.MouseEnter += (s, e) => b.Background = BgSurfaceHover;
            b.MouseLeave += (s, e) => b.Background = BgSurface;
            b.MouseLeftButtonDown += (s, e) =>
            {
                e.Handled = true;
                if (onClick != null) onClick();
            };
            return b;
        }

        private Grid CreateConfirmModal()
        {
            var overlay = new Grid
            {
                Background = new SolidColorBrush(Color.FromArgb(200, 6, 8, 12)),
                FlowDirection = FlowDirection.RightToLeft
            };

            var card = new Border
            {
                Width = 380,
                Background = BgSidebar,
                BorderBrush = BorderSubtle,
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(12),
                Padding = new Thickness(24),
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center
            };

            var stack = new StackPanel();
            stack.Children.Add(new TextBlock
            {
                Text = "إلغاء التثبيت؟",
                Foreground = TextPrimary,
                FontSize = 16,
                FontWeight = FontWeights.Bold
            });
            stack.Children.Add(new TextBlock
            {
                Text = "لم يكتمل تثبيت فلير وان بعد. هل تريد حقاً إغلاق معالج التثبيت الآن؟",
                Foreground = TextSecondary,
                FontSize = 12.5,
                TextWrapping = TextWrapping.Wrap,
                LineHeight = 20,
                Margin = new Thickness(0, 8, 0, 22)
            });

            var actions = new StackPanel
            {
                Orientation = Orientation.Horizontal,
                HorizontalAlignment = HorizontalAlignment.Right
            };

            var btnKeep = new Border
            {
                Height = 36,
                Padding = new Thickness(18, 0, 18, 0),
                CornerRadius = new CornerRadius(8),
                Background = AccentEmerald,
                Cursor = Cursors.Hand,
                Margin = new Thickness(0, 0, 10, 0)
            };
            btnKeep.Child = new TextBlock
            {
                Text = "متابعة التثبيت",
                Foreground = BrushOf("#032016"),
                FontSize = 12.5,
                FontWeight = FontWeights.Bold,
                VerticalAlignment = VerticalAlignment.Center
            };
            btnKeep.MouseEnter += (s, e) => btnKeep.Background = AccentEmeraldHover;
            btnKeep.MouseLeave += (s, e) => btnKeep.Background = AccentEmerald;
            btnKeep.MouseLeftButtonDown += (s, e) => modalOverlay.Visibility = Visibility.Collapsed;

            var btnExit = CreateSecondaryButton("نعم، إغلاق", 104, 36, () =>
            {
                isConfirmedExit = true;
                Close();
            });

            actions.Children.Add(btnKeep);
            actions.Children.Add(btnExit);
            stack.Children.Add(actions);

            card.Child = stack;
            overlay.Children.Add(card);
            return overlay;
        }

        private void ShowConfirmModal()
        {
            if (modalOverlay != null) modalOverlay.Visibility = Visibility.Visible;
        }

        private void UpdateDiskSpaceLabel()
        {
            if (lblDiskInfo == null || txtPath == null) return;
            try
            {
                string root = System.IO.Path.GetPathRoot(txtPath.Text);
                if (!string.IsNullOrEmpty(root))
                {
                    var drive = new DriveInfo(root);
                    if (drive.IsReady)
                    {
                        double freeGb = drive.AvailableFreeSpace / (1024.0 * 1024.0 * 1024.0);
                        lblDiskInfo.Text = string.Format("المساحة المطلوبة: ~220 MB   •   المتاحة على القرص ({0}): {1:0.0} GB", root.TrimEnd('\\'), freeGb);
                        return;
                    }
                }
            }
            catch { }
            lblDiskInfo.Text = "المساحة المطلوبة: ~220 MB";
        }

        private void SetProgress(int percent, string statusText)
        {
            if (percent < 0) percent = 0;
            if (percent > 100) percent = 100;
            lblPercent.Text = percent + "%";
            if (!string.IsNullOrEmpty(statusText)) lblStatus.Text = statusText;
            double trackWidth = prgTrack.ActualWidth > 0 ? prgTrack.ActualWidth : 460;
            prgFill.Width = Math.Max(0, (trackWidth * percent) / 100.0);
        }

        private async void OnPrimaryClick()
        {
            if (viewWelcome.Visibility == Visibility.Visible)
            {
                string target = (txtPath.Text ?? "").Trim();
                if (string.IsNullOrEmpty(target))
                {
                    MessageBox.Show("يرجى تحديد مسار التثبيت أولاً.", "تنبيه", MessageBoxButton.OK, MessageBoxImage.Warning);
                    return;
                }

                installDir = target;
                isInstallingNow = true;
                SetActiveStep(1);
                viewWelcome.Visibility = Visibility.Collapsed;
                viewInstalling.Visibility = Visibility.Visible;
                btnPrimaryBorder.Visibility = Visibility.Collapsed;
                btnCancelBorder.Visibility = Visibility.Collapsed;

                await Task.Run(() => PerformInstallation(installDir));

                isInstallingNow = false;
                SetActiveStep(2);
                viewInstalling.Visibility = Visibility.Collapsed;
                viewCompleted.Visibility = Visibility.Visible;
                btnPrimaryText.Text = "إنهاء";
                btnPrimaryBorder.Visibility = Visibility.Visible;
            }
            else if (viewCompleted.Visibility == Visibility.Visible)
            {
                if (chkLaunch.IsChecked == true)
                {
                    string mainExe = System.IO.Path.Combine(installDir, "Flare One.exe");
                    if (File.Exists(mainExe))
                    {
                        try
                        {
                            Process.Start(new ProcessStartInfo
                            {
                                FileName = mainExe,
                                WorkingDirectory = installDir
                            });
                        }
                        catch { }
                    }
                }
                isConfirmedExit = true;
                Close();
            }
        }

        private void PerformInstallation(string targetDir)
        {
            try
            {
                // Close running instance if upgrading
                try
                {
                    var procs = Process.GetProcessesByName("Flare One");
                    foreach (var p in procs)
                    {
                        if (!p.HasExited) p.Kill();
                    }
                }
                catch { }

                Directory.CreateDirectory(targetDir);

                var asm = Assembly.GetExecutingAssembly();
                using (var stream = asm.GetManifestResourceStream("AppPayload"))
                {
                    if (stream != null)
                    {
                        using (var zip = new ZipArchive(stream, ZipArchiveMode.Read))
                        {
                            int total = Math.Max(1, zip.Entries.Count);
                            int current = 0;

                            foreach (var entry in zip.Entries)
                            {
                                current++;
                                int percent = (int)((current / (double)total) * 94.0);

                                string destFile = System.IO.Path.Combine(targetDir, entry.FullName);
                                string destFolder = System.IO.Path.GetDirectoryName(destFile);
                                if (!string.IsNullOrEmpty(destFolder))
                                    Directory.CreateDirectory(destFolder);

                                if (!string.IsNullOrEmpty(entry.Name))
                                {
                                    entry.ExtractToFile(destFile, true);
                                }

                                if (current % 3 == 0 || current == total)
                                {
                                    string currentName = entry.Name;
                                    Dispatcher.Invoke(() => SetProgress(percent, "جاري استخراج: " + currentName));
                                }
                            }
                        }
                    }
                }

                Dispatcher.Invoke(() =>
                {
                    lblPhase1.Text = "✓ تم استخراج ملفات التطبيق والخدمات";
                    lblPhase1.Foreground = AccentEmerald;
                    lblPhase2.Foreground = TextPrimary;
                    SetProgress(96, "جاري إنشاء الاختصارات...");
                });

                CreateShortcuts(targetDir);

                Dispatcher.Invoke(() =>
                {
                    lblPhase2.Text = "✓ تم إنشاء اختصارات سطح المكتب وقائمة ابدأ";
                    lblPhase2.Foreground = AccentEmerald;
                    lblPhase3.Foreground = TextPrimary;
                    SetProgress(99, "جاري تسجيل الإصدار في النظام...");
                });

                RegisterUninstaller(targetDir);

                Dispatcher.Invoke(() =>
                {
                    lblPhase3.Text = "✓ تم تسجيل الإصدار بنجاح";
                    lblPhase3.Foreground = AccentEmerald;
                    SetProgress(100, "اكتمل التثبيت بنجاح.");
                });

                Thread.Sleep(300);
            }
            catch (Exception ex)
            {
                Dispatcher.Invoke(() =>
                {
                    MessageBox.Show("حدث خطأ أثناء التثبيت:\n" + ex.Message, "خطأ", MessageBoxButton.OK, MessageBoxImage.Error);
                });
            }
        }

        public static void CreateShortcutsStatic(string targetDir)
        {
            try
            {
                string desktopPath = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                string startMenuPath = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Flare One");
                Directory.CreateDirectory(startMenuPath);

                string mainExe = System.IO.Path.Combine(targetDir, "Flare One.exe");
                string patcherExe = System.IO.Path.Combine(targetDir, "Patcher.exe");

                Type shellType = Type.GetTypeFromProgID("WScript.Shell");
                if (shellType != null)
                {
                    dynamic shell = Activator.CreateInstance(shellType);
                    dynamic lnkApp = shell.CreateShortcut(System.IO.Path.Combine(desktopPath, "Flare One.lnk"));
                    lnkApp.TargetPath = mainExe;
                    lnkApp.WorkingDirectory = targetDir;
                    lnkApp.Description = "Flare One - نظام الكاشير المتكامل";
                    lnkApp.Save();

                    if (File.Exists(patcherExe))
                    {
                        dynamic lnkPatcher = shell.CreateShortcut(System.IO.Path.Combine(desktopPath, "Patcher.lnk"));
                        lnkPatcher.TargetPath = patcherExe;
                        lnkPatcher.WorkingDirectory = targetDir;
                        lnkPatcher.Description = "أداة تفعيل وتراخيص Flare One";
                        lnkPatcher.Save();
                    }

                    dynamic lnkStartApp = shell.CreateShortcut(System.IO.Path.Combine(startMenuPath, "Flare One.lnk"));
                    lnkStartApp.TargetPath = mainExe;
                    lnkStartApp.WorkingDirectory = targetDir;
                    lnkStartApp.Save();

                    if (File.Exists(patcherExe))
                    {
                        dynamic lnkStartPatcher = shell.CreateShortcut(System.IO.Path.Combine(startMenuPath, "Patcher.lnk"));
                        lnkStartPatcher.TargetPath = patcherExe;
                        lnkStartPatcher.WorkingDirectory = targetDir;
                        lnkStartPatcher.Save();
                    }
                }
            }
            catch { }
        }

        public static void RegisterUninstallerStatic(string targetDir)
        {
            try
            {
                string mainExe = System.IO.Path.Combine(targetDir, "Flare One.exe");
                string iconPath = System.IO.Path.Combine(targetDir, "resources", "icon.ico");
                if (!File.Exists(iconPath)) iconPath = mainExe;

                using (var key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\FlareOne"))
                {
                    if (key != null)
                    {
                        key.SetValue("DisplayName", "Flare One");
                        key.SetValue("DisplayVersion", App.AppVersion);
                        key.SetValue("Publisher", "Eng. Abdelrahman Fathy El-Adly");
                        key.SetValue("DisplayIcon", iconPath);
                        key.SetValue("InstallLocation", targetDir);
                        key.SetValue("UninstallString", "cmd.exe /c rd /s /q \"" + targetDir + "\"");
                    }
                }
            }
            catch { }
        }

        private void CreateShortcuts(string targetDir)
        {
            try
            {
                string desktopPath = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                string startMenuPath = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Flare One");
                Directory.CreateDirectory(startMenuPath);

                string mainExe = System.IO.Path.Combine(targetDir, "Flare One.exe");
                string patcherExe = System.IO.Path.Combine(targetDir, "Patcher.exe");

                bool createDesktop = true;
                Dispatcher.Invoke(() =>
                {
                    createDesktop = (chkWelcomeDesktop == null || chkWelcomeDesktop.IsChecked == true);
                });

                Type shellType = Type.GetTypeFromProgID("WScript.Shell");
                if (shellType != null)
                {
                    dynamic shell = Activator.CreateInstance(shellType);

                    if (createDesktop)
                    {
                        dynamic lnkApp = shell.CreateShortcut(System.IO.Path.Combine(desktopPath, "Flare One.lnk"));
                        lnkApp.TargetPath = mainExe;
                        lnkApp.WorkingDirectory = targetDir;
                        lnkApp.Description = "Flare One - نظام الكاشير المتكامل";
                        lnkApp.Save();

                        if (File.Exists(patcherExe))
                        {
                            dynamic lnkPatcher = shell.CreateShortcut(System.IO.Path.Combine(desktopPath, "Patcher.lnk"));
                            lnkPatcher.TargetPath = patcherExe;
                            lnkPatcher.WorkingDirectory = targetDir;
                            lnkPatcher.Description = "أداة تفعيل وتراخيص Flare One";
                            lnkPatcher.Save();
                        }
                    }

                    dynamic lnkStartApp = shell.CreateShortcut(System.IO.Path.Combine(startMenuPath, "Flare One.lnk"));
                    lnkStartApp.TargetPath = mainExe;
                    lnkStartApp.WorkingDirectory = targetDir;
                    lnkStartApp.Save();

                    if (File.Exists(patcherExe))
                    {
                        dynamic lnkStartPatcher = shell.CreateShortcut(System.IO.Path.Combine(startMenuPath, "Patcher.lnk"));
                        lnkStartPatcher.TargetPath = patcherExe;
                        lnkStartPatcher.WorkingDirectory = targetDir;
                        lnkStartPatcher.Save();
                    }
                }
            }
            catch { }
        }

        private void RegisterUninstaller(string targetDir)
        {
            RegisterUninstallerStatic(targetDir);
        }

        public static string DetectExistingInstallDir(string[] args)
        {
            if (args != null && args.Length > 0)
            {
                foreach (var a in args)
                {
                    if (string.IsNullOrWhiteSpace(a)) continue;
                    string trimmed = a.Trim().Trim('"');
                    if (trimmed.StartsWith("--dir=", StringComparison.OrdinalIgnoreCase))
                        return trimmed.Substring(6).Trim().Trim('"');
                    if (trimmed.StartsWith("/dir=", StringComparison.OrdinalIgnoreCase))
                        return trimmed.Substring(5).Trim().Trim('"');
                    if (trimmed.StartsWith("--target=", StringComparison.OrdinalIgnoreCase))
                        return trimmed.Substring(9).Trim().Trim('"');
                    if (trimmed.StartsWith("/d=", StringComparison.OrdinalIgnoreCase))
                        return trimmed.Substring(3).Trim().Trim('"');
                    if (Directory.Exists(trimmed) && (File.Exists(System.IO.Path.Combine(trimmed, "Flare One.exe")) || File.Exists(System.IO.Path.Combine(trimmed, "resources", "procashier-server.exe"))))
                        return trimmed;
                }
            }

            try
            {
                var procs = Process.GetProcessesByName("Flare One");
                if (procs != null && procs.Length > 0)
                {
                    foreach (var p in procs)
                    {
                        try
                        {
                            string pPath = (p.MainModule != null) ? p.MainModule.FileName : null;
                            if (!string.IsNullOrEmpty(pPath) && File.Exists(pPath))
                            {
                                string dir = System.IO.Path.GetDirectoryName(pPath);
                                if (!string.IsNullOrEmpty(dir) && Directory.Exists(dir))
                                    return dir;
                            }
                        }
                        catch { }
                    }
                }
            }
            catch { }

            try
            {
                using (var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\FlareOne"))
                {
                    if (key != null)
                    {
                        object loc = key.GetValue("InstallLocation");
                        if (loc != null && !string.IsNullOrWhiteSpace(loc.ToString()) && Directory.Exists(loc.ToString()))
                            return loc.ToString().Trim();
                    }
                }
            }
            catch { }

            try
            {
                using (var key = Registry.LocalMachine.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\FlareOne"))
                {
                    if (key != null)
                    {
                        object loc = key.GetValue("InstallLocation");
                        if (loc != null && !string.IsNullOrWhiteSpace(loc.ToString()) && Directory.Exists(loc.ToString()))
                            return loc.ToString().Trim();
                    }
                }
            }
            catch { }

            return null;
        }

        private ImageSource GetAppIcon()
        {
            try
            {
                var asm = Assembly.GetExecutingAssembly();
                using (var s = asm.GetManifestResourceStream("AppIcon"))
                {
                    if (s != null)
                    {
                        var bitmap = new BitmapImage();
                        bitmap.BeginInit();
                        bitmap.StreamSource = s;
                        bitmap.CacheOption = BitmapCacheOption.OnLoad;
                        bitmap.EndInit();
                        return bitmap;
                    }
                }
            }
            catch { }
            return null;
        }
    }
}
