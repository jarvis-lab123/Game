package ch.tiefgang.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Tiefgang als Android-App: eine Vollbild-WebView, die den Tiefgang-Server lädt.
 * Die Server-Adresse steht in Config.SERVER_URL (beim Bauen gesetzt) und lässt sich in der App ändern.
 * Konto/Sitzung liegen im localStorage der WebView und überleben App-Neustarts.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "tiefgang";
    private WebView web;
    private LinearLayout setup;
    private TextView msg;
    private EditText input;
    private boolean failed;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        try { // Kamera-Aussparung (Notch) mitbenutzen, API 28+
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.getClass().getField("layoutInDisplayCutoutMode").setInt(lp, 1);
            getWindow().setAttributes(lp);
        } catch (Exception ignored) { }
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        getWindow().setStatusBarColor(Color.parseColor("#06182c"));
        getWindow().setNavigationBarColor(Color.parseColor("#06182c"));

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#06182c"));
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setup = buildSetup();
        root.addView(setup, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " TiefgangApp");
        web.setBackgroundColor(Color.parseColor("#06182c"));
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) { failed = true; showSetup("Keine Verbindung zu " + server() + "\n\nPrüfe Internet und Server-Adresse."); }
            }
            @Override
            public void onPageFinished(WebView v, String url) { if (!failed) setup.setVisibility(View.GONE); }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                Uri u = Uri.parse(url);
                Uri base = Uri.parse(server());
                if (u.getHost() != null && u.getHost().equals(base.getHost())) return false;   // eigene Seiten bleiben in der App
                startActivity(new Intent(Intent.ACTION_VIEW, u));                              // Fremdlinks im Browser
                return true;
            }
        });
        if (server().isEmpty()) showSetup("Willkommen bei Tiefgang!\nGib die Adresse deines Tiefgang-Servers ein.");
        else load();
    }

    private String server() { return getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("server", Config.SERVER_URL); }

    private void load() { failed = false; setup.setVisibility(View.GONE); web.loadUrl(server()); }

    private void showSetup(String text) {
        msg.setText(text);
        input.setText(server());
        setup.setVisibility(View.VISIBLE);
    }

    private LinearLayout buildSetup() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setPadding(48, 48, 48, 48);
        l.setBackgroundColor(Color.parseColor("#06182c"));
        TextView title = new TextView(this);
        title.setText("TIEFGANG");
        title.setTextColor(Color.parseColor("#ff5d7a"));
        title.setTextSize(30);
        title.setGravity(Gravity.CENTER);
        msg = new TextView(this);
        msg.setTextColor(Color.parseColor("#e8f1ff"));
        msg.setTextSize(16);
        msg.setGravity(Gravity.CENTER);
        msg.setPadding(0, 24, 0, 24);
        input = new EditText(this);
        input.setTextColor(Color.WHITE);
        input.setHintTextColor(Color.GRAY);
        input.setHint("https://dein-server.example");
        input.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine(true);
        Button connect = new Button(this);
        connect.setText("Verbinden");
        connect.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String u = input.getText().toString().trim();
                if (u.isEmpty()) return;
                if (!u.startsWith("http://") && !u.startsWith("https://")) u = "https://" + u;
                getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("server", u).apply();
                load();
            }
        });
        l.addView(title);
        l.addView(msg);
        l.addView(input, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        l.addView(connect);
        return l;
    }

    @Override
    public void onBackPressed() {
        if (setup.getVisibility() == View.VISIBLE && !server().isEmpty() && !failed) { setup.setVisibility(View.GONE); return; }
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
}
