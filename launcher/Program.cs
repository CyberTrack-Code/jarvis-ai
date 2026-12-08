using System.IO;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Shell;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace Jarvis;

internal static class Program
{
    [STAThread]
    public static int Main(string[] args)
    {
        if (args.Length is < 2 or > 3 ||
            !Uri.TryCreate(args[0], UriKind.Absolute, out var address) ||
            address.Scheme != Uri.UriSchemeHttp || address.Host != "127.0.0.1" ||
            address.AbsolutePath != "/" || address.UserInfo.Length != 0 || address.Query.Length != 0 ||
            (args.Length == 3 && args[2] != "--probe"))
            return 2;

        var app = new Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
        return app.Run(new WorkstationWindow(address, Path.GetFullPath(args[1]), args.Length == 3));
    }
}

internal sealed class WorkstationWindow : Window
{
    private readonly Uri address;
    private readonly string profile;
    private readonly bool probe;
    private int probePage;
    private readonly WebView2 browser = new();
    private readonly TextBlock progress = new()
    {
        Text = "Opening Jarvis…",
        HorizontalAlignment = HorizontalAlignment.Center,
        VerticalAlignment = VerticalAlignment.Center,
        FontSize = 18,
    };

    internal WorkstationWindow(Uri address, string profile, bool probe)
    {
        this.address = address;
        this.profile = profile;
        this.probe = probe;
        Title = "Jarvis AI";
        Width = 1440;
        Height = 900;
        MinWidth = 360;
        MinHeight = 480;
        WindowStyle = WindowStyle.None;
        ResizeMode = ResizeMode.CanResize;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        Background = Solid("#EAF6FD");
        Foreground = Solid("#102D45");
        FontFamily = new FontFamily("Segoe UI Variable Text");
        WindowChrome.SetWindowChrome(this, new WindowChrome
        {
            CaptionHeight = 44,
            ResizeBorderThickness = new Thickness(5),
            CornerRadius = new CornerRadius(12),
            GlassFrameThickness = new Thickness(1),
        });
        Content = BuildChrome();
        SourceInitialized += (_, _) => ApplyBackdrop();
        Loaded += async (_, _) => await InitializeAsync();
        Closed += (_, _) => browser.Dispose();
    }

    private DockPanel BuildChrome()
    {
        var root = new DockPanel();
        var bar = new DockPanel { Height = 44, Background = Solid("#E7F5FC"), LastChildFill = true };
        DockPanel.SetDock(bar, Dock.Top);
        var chromeButtons = new StackPanel { Orientation = Orientation.Horizontal };
        DockPanel.SetDock(chromeButtons, Dock.Right);
        chromeButtons.Children.Add(CaptionButton("−", "Minimize", () => WindowState = WindowState.Minimized));
        chromeButtons.Children.Add(CaptionButton("□", "Maximize or restore",
            () => WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized));
        chromeButtons.Children.Add(CaptionButton("×", "Close Jarvis", Close));
        bar.Children.Add(chromeButtons);
        bar.Children.Add(new TextBlock
        {
            Text = "Jarvis AI",
            FontWeight = FontWeights.SemiBold,
            Margin = new Thickness(17, 0, 0, 0),
            VerticalAlignment = VerticalAlignment.Center,
        });
        root.Children.Add(bar);
        var page = new Grid();
        browser.Visibility = Visibility.Hidden;
        page.Children.Add(browser);
        page.Children.Add(progress);
        root.Children.Add(page);
        return root;
    }

    private Button CaptionButton(string text, string label, Action action)
    {
        var button = new Button
        {
            Content = text,
            Width = 42,
            Margin = new Thickness(4, 3, 4, 3),
            Background = Solid("#FFFFFF"),
            BorderBrush = Solid("#C3E3F4"),
            Foreground = Solid("#102D45"),
            FontSize = 17,
            ToolTip = label,
        };
        WindowChrome.SetIsHitTestVisibleInChrome(button, true);
        AutomationProperties.SetName(button, label);
        button.Click += (_, _) => action();
        return button;
    }

    private async Task InitializeAsync()
    {
        try
        {
            CoreWebView2Environment.GetAvailableBrowserVersionString();
            var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: profile);
            await browser.EnsureCoreWebView2Async(environment);
            var core = browser.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = true;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.AreDevToolsEnabled = false;
            core.NavigationStarting += (_, e) =>
            {
                if (SameOrigin(e.Uri)) return;
                e.Cancel = true;
                if (probe && probePage == 3 && Uri.TryCreate(e.Uri, UriKind.Absolute, out var rejected) && rejected.Host == "localhost")
                    Dispatcher.BeginInvoke(() => Application.Current.Shutdown(0));
            };
            core.NewWindowRequested += (_, e) => e.Handled = true;
            core.PermissionRequested += (_, e) =>
            {
                if (!SameOrigin(e.Uri) || e.PermissionKind != CoreWebView2PermissionKind.Microphone)
                    e.State = CoreWebView2PermissionState.Deny;
            };
            core.NavigationCompleted += async (_, e) =>
            {
                if (!e.IsSuccess) { Fail("The local workstation could not be opened."); return; }
                progress.Visibility = Visibility.Collapsed;
                browser.Visibility = Visibility.Visible;
                if (!probe) return;
                try
                {
                    var check = probePage switch
                    {
                        0 => "Boolean(document.querySelector('#main-content') && document.querySelector('h1'))",
                        1 => "Boolean(document.querySelector('input[aria-label=\"Message to Jarvis\"]'))",
                        2 => "Boolean(document.querySelector('input[aria-label=\"HUD command\"]'))",
                        _ => "false",
                    };
                    if (await core.ExecuteScriptAsync(check) != "true") { Application.Current.Shutdown(4); return; }
                    probePage++;
                    core.Navigate(probePage switch
                    {
                        1 => new Uri(address, "/chat").AbsoluteUri,
                        2 => new Uri(address, "/hud").AbsoluteUri,
                        _ => new UriBuilder(address) { Host = "localhost" }.Uri.AbsoluteUri,
                    });
                }
                catch { Application.Current.Shutdown(4); }
            };
            if (probe)
            {
                var timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(20) };
                timer.Tick += (_, _) => { timer.Stop(); Application.Current.Shutdown(5); };
                timer.Start();
            }
            core.Navigate(address.AbsoluteUri);
        }
        catch (Exception ex) when (ex is WebView2RuntimeNotFoundException or InvalidOperationException or COMException)
        {
            Fail("WebView2 could not start. Use the -Browser launcher option or install the WebView2 Runtime.");
        }
    }

    private void Fail(string message)
    {
        if (probe) { Application.Current.Shutdown(3); return; }
        progress.Text = message;
        progress.TextWrapping = TextWrapping.Wrap;
        progress.Margin = new Thickness(24);
        progress.Visibility = Visibility.Visible;
    }

    private bool SameOrigin(string target) =>
        Uri.TryCreate(target, UriKind.Absolute, out var uri) && uri.Scheme == address.Scheme &&
        uri.Host == address.Host && uri.Port == address.Port && uri.UserInfo.Length == 0;

    private void ApplyBackdrop()
    {
        var hwnd = new WindowInteropHelper(this).Handle;
        var backdrop = 3;
        _ = DwmSetWindowAttribute(hwnd, 38, ref backdrop, sizeof(int));
    }

    private static SolidColorBrush Solid(string hex) => new((Color)ColorConverter.ConvertFromString(hex));

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);
}
