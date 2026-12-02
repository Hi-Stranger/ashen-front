using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class GameWindow : Form
{
    private const string GameHost = "ashen-front.local";
    private readonly WebView2 game = new WebView2();
    private Rectangle windowedBounds;
    private bool fullscreen;

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new GameWindow());
    }

    private GameWindow()
    {
        Text = "灰烬防线";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(27, 47, 54);
        ClientSize = new Size(1120, 720);
        MinimumSize = new Size(360, 520);
        game.Dock = DockStyle.Fill;
        game.DefaultBackgroundColor = BackColor;
        Controls.Add(game);
        Shown += OnFirstShown;
    }

    private async void OnFirstShown(object sender, EventArgs args)
    {
        ToggleFullscreen();
        try
        {
            string assets = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "game");
            if (!File.Exists(Path.Combine(assets, "index.html")))
                throw new FileNotFoundException("游戏资源缺失。请先完整解压游戏压缩包。");

            string saves = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AshenFront");
            CoreWebView2Environment environment = await CoreWebView2Environment.CreateAsync(null, saves);
            if (IsDisposed || Disposing) return;
            await game.EnsureCoreWebView2Async(environment);
            if (IsDisposed || Disposing) return;

            CoreWebView2 core = game.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.NewWindowRequested += (source, request) => { request.Handled = true; };
            core.NavigationStarting += (source, request) => { request.Cancel = !IsGameUri(request.Uri); };
            core.WebMessageReceived += OnGameMessage;
            core.SetVirtualHostNameToFolderMapping(GameHost, assets, CoreWebView2HostResourceAccessKind.Deny);
            core.Navigate("https://" + GameHost + "/index.html");
        }
        catch (Exception error)
        {
            if (IsDisposed || Disposing) return;
            MessageBox.Show(this, "启动失败。请确认游戏已完整解压，并已安装 Microsoft Edge WebView2 运行时。\n\n" + error.Message,
                Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private static bool IsGameUri(string value)
    {
        Uri uri;
        return Uri.TryCreate(value, UriKind.Absolute, out uri) && uri.Scheme == "https" && uri.Host == GameHost;
    }

    private void OnGameMessage(object sender, CoreWebView2WebMessageReceivedEventArgs message)
    {
        if (!IsGameUri(message.Source)) return;
        switch (message.TryGetWebMessageAsString())
        {
            case "toggle-fullscreen":
                ToggleFullscreen();
                break;
            case "quit-game":
                Close();
                break;
        }
    }

    private void ToggleFullscreen()
    {
        if (fullscreen)
        {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = windowedBounds;
        }
        else
        {
            windowedBounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            Rectangle screen = Screen.FromControl(this).Bounds;
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = screen;
        }
        fullscreen = !fullscreen;
    }
}
