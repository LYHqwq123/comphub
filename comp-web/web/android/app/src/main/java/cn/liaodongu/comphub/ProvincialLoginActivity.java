package cn.liaodongu.comphub;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * Embedded WebView login & one-tap personal award sync for cxcy.upln.cn.
 * Credentials, raw tokens, and unmasked PII never leave the WebView page context.
 */
public class ProvincialLoginActivity extends AppCompatActivity {

    public static final String PORTAL_ORIGIN = "https://cxcy.upln.cn";
    public static final String PORTAL_ENTRY_URL = "https://cxcy.upln.cn/";
    public static final String PORTAL_STUDENT_URL = "https://cxcy.upln.cn/user/login";
    public static final String EXTRA_CLEAR_SESSION = "clearSession";
    public static final String EXTRA_PAYLOAD_JSON = "payloadJson";
    public static final String EXTRA_ERROR = "error";

    private WebView webView;
    private ProgressBar progressBar;
    private TextView statusView;
    private Button syncButton;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean sawLoggedOutState = false;
    private boolean autoSyncTriggered = false;
    private boolean syncInProgress = false;
    private boolean finished = false;

    private final Runnable pollLoginRunnable = new Runnable() {
        @Override
        public void run() {
            if (finished || webView == null) {
                return;
            }
            checkLoginState();
            handler.postDelayed(this, 1500);
        }
    };

    private int dp(int value) {
        return Math.round(
            TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
            )
        );
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#F6F7F4"));

        ViewCompat.setOnApplyWindowInsetsListener(root, (v, windowInsets) -> {
            Insets insets = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
            v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
            return windowInsets;
        });

        // Top Header Bar
        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setBackgroundColor(Color.parseColor("#1B4D3E"));
        topBar.setPadding(dp(10), dp(8), dp(10), dp(8));

        Button closeBtn = makeBarButton("关闭", Color.parseColor("#2A6855"), Color.WHITE);
        closeBtn.setOnClickListener(v -> cancelAndFinish());
        topBar.addView(closeBtn);

        LinearLayout titleBox = new LinearLayout(this);
        titleBox.setOrientation(LinearLayout.VERTICAL);
        titleBox.setPadding(dp(10), 0, dp(10), 0);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
            0,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            1f
        );
        titleBox.setLayoutParams(titleParams);

        TextView titleView = new TextView(this);
        titleView.setText("省赛获奖同步");
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        titleView.setTypeface(null, Typeface.BOLD);
        titleView.setSingleLine(true);
        titleBox.addView(titleView);

        statusView = new TextView(this);
        statusView.setText("请用学生账号登录辽宁省大创平台");
        statusView.setTextColor(Color.parseColor("#C7E3D7"));
        statusView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        statusView.setSingleLine(true);
        statusView.setEllipsize(TextUtils.TruncateAt.END);
        titleBox.addView(statusView);

        topBar.addView(titleBox);

        syncButton = makeBarButton("同步获奖", Color.parseColor("#D97706"), Color.WHITE);
        syncButton.setOnClickListener(v -> triggerSync(false));
        topBar.addView(syncButton);

        root.addView(
            topBar,
            new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        );

        // Quick Action & Privacy Bar
        LinearLayout subBar = new LinearLayout(this);
        subBar.setOrientation(LinearLayout.HORIZONTAL);
        subBar.setGravity(Gravity.CENTER_VERTICAL);
        subBar.setBackgroundColor(Color.parseColor("#EAEFE9"));
        subBar.setPadding(dp(10), dp(6), dp(10), dp(6));

        Button backBtn = makeSmallButton("后退");
        backBtn.setOnClickListener(v -> {
            if (webView != null && webView.canGoBack()) {
                webView.goBack();
            }
        });
        subBar.addView(backBtn);

        Button loginPageBtn = makeSmallButton("登录页");
        LinearLayout.LayoutParams btnMargin = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        btnMargin.leftMargin = dp(6);
        loginPageBtn.setOnClickListener(v -> {
            if (webView != null) {
                webView.loadUrl(PORTAL_STUDENT_URL);
            }
        });
        subBar.addView(loginPageBtn, btnMargin);

        Button switchBtn = makeSmallButton("切号重登");
        switchBtn.setOnClickListener(v -> {
            resetPortalSession(() -> {
                sawLoggedOutState = true;
                autoSyncTriggered = false;
                syncInProgress = false;
                setSyncEnabled(true, "同步获奖");
                updateStatus("已清除登录状态，请重新登录");
                if (webView != null) {
                    webView.loadUrl(PORTAL_STUDENT_URL);
                }
            });
        });
        subBar.addView(switchBtn, btnMargin);

        TextView privacyHint = new TextView(this);
        privacyHint.setText("仅取脱敏获奖，不存密码/Token");
        privacyHint.setTextColor(Color.parseColor("#4C665A"));
        privacyHint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10);
        privacyHint.setGravity(Gravity.END);
        privacyHint.setSingleLine(true);
        privacyHint.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams hintParams = new LinearLayout.LayoutParams(
            0,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            1f
        );
        hintParams.leftMargin = dp(8);
        subBar.addView(privacyHint, hintParams);

        root.addView(
            subBar,
            new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        );

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setVisibility(View.GONE);
        root.addView(
            progressBar,
            new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3))
        );

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new SyncJsBridge(), "CompHubSyncBridge");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress >= 100) {
                    progressBar.setVisibility(View.GONE);
                } else {
                    progressBar.setVisibility(View.VISIBLE);
                    progressBar.setProgress(newProgress);
                }
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String target = request.getUrl() != null ? request.getUrl().toString() : "";
                if (target.startsWith("http://") || target.startsWith("https://")) {
                    return false;
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                checkLoginState();
            }
        });

        root.addView(
            webView,
            new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
        );

        setContentView(root);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    cancelAndFinish();
                }
            }
        });

        boolean clearSession = getIntent().getBooleanExtra(EXTRA_CLEAR_SESSION, false);
        if (clearSession) {
            resetPortalSession(() -> {
                sawLoggedOutState = true;
                webView.loadUrl(PORTAL_STUDENT_URL);
            });
        } else {
            webView.loadUrl(PORTAL_ENTRY_URL);
        }

        handler.postDelayed(pollLoginRunnable, 1500);
    }

    private Button makeBarButton(String text, int bgColor, int fgColor) {
        Button btn = new Button(this);
        btn.setText(text);
        btn.setAllCaps(false);
        btn.setTextColor(fgColor);
        btn.setBackgroundColor(bgColor);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        btn.setTypeface(null, Typeface.BOLD);
        btn.setPadding(dp(12), dp(6), dp(12), dp(6));
        btn.setMinHeight(0);
        btn.setMinimumHeight(dp(34));
        return btn;
    }

    private Button makeSmallButton(String text) {
        Button btn = new Button(this);
        btn.setText(text);
        btn.setAllCaps(false);
        btn.setTextColor(Color.parseColor("#1F2937"));
        btn.setBackgroundColor(Color.WHITE);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        btn.setPadding(dp(8), dp(4), dp(8), dp(4));
        btn.setMinWidth(0);
        btn.setMinimumWidth(0);
        btn.setMinHeight(0);
        btn.setMinimumHeight(dp(28));
        return btn;
    }

    private void resetPortalSession(Runnable afterClear) {
        try {
            CookieManager cm = CookieManager.getInstance();
            cm.removeAllCookies(ignored -> {
                cm.flush();
                try {
                    WebStorage.getInstance().deleteOrigin(PORTAL_ORIGIN);
                } catch (Exception ignored2) {
                    // Ignore
                }
                if (webView != null) {
                    webView.clearCache(true);
                    webView.evaluateJavascript(
                        "try{localStorage.removeItem('pro__Access-Token');localStorage.removeItem('pro__Login_Userinfo');}catch(e){}",
                        v -> afterClear.run()
                    );
                } else {
                    afterClear.run();
                }
            });
        } catch (Exception e) {
            afterClear.run();
        }
    }

    private void updateStatus(String text) {
        if (!finished && statusView != null) {
            statusView.setText(text);
        }
    }

    private void setSyncEnabled(boolean enabled, String label) {
        if (!finished && syncButton != null) {
            syncButton.setEnabled(enabled);
            syncButton.setText(label);
            syncButton.setAlpha(enabled ? 1.0f : 0.6f);
        }
    }

    private void checkLoginState() {
        if (finished || webView == null || syncInProgress) {
            return;
        }
        String currentUrl = webView.getUrl();
        if (currentUrl == null || !currentUrl.startsWith(PORTAL_ORIGIN)) {
            return;
        }
        String js = "(function(){try{" +
            "var t=JSON.parse(localStorage.getItem('pro__Access-Token')||'null');" +
            "var u=JSON.parse(localStorage.getItem('pro__Login_Userinfo')||'null');" +
            "return !!(t&&t.value&&u&&u.value&&u.value.id);" +
            "}catch(e){return false;}})()";
        webView.evaluateJavascript(js, value -> {
            if (finished || syncInProgress) {
                return;
            }
            boolean loggedIn = "true".equals(value);
            if (!loggedIn) {
                sawLoggedOutState = true;
                updateStatus("请在下方登录学生账号，登录后将自动同步");
            } else if (sawLoggedOutState && !autoSyncTriggered) {
                autoSyncTriggered = true;
                updateStatus("检测到已登录，正在自动抓取获奖记录…");
                handler.postDelayed(() -> triggerSync(true), 900);
            } else {
                updateStatus("已检测到登录态，点击右上角「同步获奖」即可更新");
            }
        });
    }

    private void triggerSync(boolean isAuto) {
        if (finished || webView == null || syncInProgress) {
            return;
        }
        String currentUrl = webView.getUrl();
        if (currentUrl == null || !currentUrl.startsWith(PORTAL_ORIGIN)) {
            updateStatus("请先等待省赛平台页面加载完成");
            return;
        }
        syncInProgress = true;
        setSyncEnabled(false, "同步中…");
        updateStatus(isAuto ? "正在自动抓取各年度省赛获奖数据…" : "正在抓取各年度省赛获奖数据…");

        String script = "(async function(){"
            + "function maskName(s){s=String(s||'').trim();if(!s)return '';var a=Array.from(s);if(a.length===1)return '*';if(a.length===2)return a[0]+'*';if(a.length===3)return a[0]+'*'+a[2];return a[0]+a[1]+'*'.repeat(Math.min(3,a.length-3))+a[a.length-1];}"
            + "function maskId(s){s=String(s||'').trim();if(!s)return '';var a=Array.from(s);if(a.length<=4)return '*'.repeat(a.length);return a.slice(0,2).join('')+'****'+a.slice(-2).join('');}"
            + "function maskCert(s){s=String(s||'').trim();if(!s)return null;var a=Array.from(s);if(a.length<=4)return (a[0]||'*')+'***';if(a.length<=7)return a.slice(0,2).join('')+'****'+a.slice(-2).join('');return a.slice(0,4).join('')+'****'+a.slice(-3).join('');}"
            + "try{"
            + "var tokRaw=JSON.parse(localStorage.getItem('pro__Access-Token')||'null');"
            + "var usrRaw=JSON.parse(localStorage.getItem('pro__Login_Userinfo')||'null');"
            + "var token=tokRaw&&tokRaw.value;"
            + "var user=usrRaw&&usrRaw.value;"
            + "if(!token||!user||!user.id){CompHubSyncBridge.onSyncError('未检测到登录态，请先在页面中登录学生账号');return;}"
            + "var hdr={'X-Access-Token':token,'Accept':'application/json'};"
            + "async function getJson(path){var r=await fetch(path,{headers:hdr,credentials:'include'});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json();}"
            + "var rn=maskName(user.realname);var un=maskId(user.username);"
            + "var accountLabel=(rn&&un&&rn!==un)?(rn+' ('+un+')'):(rn||un||'省赛认证同学');"
            + "var yearsResp=await getJson('/provincial/match/competition/selectYearList?_t='+Date.now());"
            + "var years=(yearsResp&&yearsResp.result||[]).map(function(y){return Number(y.name||y.id);}).filter(function(y){return Number.isFinite(y);});"
            + "if(!years.length){var cy=new Date().getFullYear();years=[cy,cy-1,cy-2];}"
            + "var items=[];var itemIds=[];"
            + "for(var yi=0;yi<years.length;yi++){"
            + "  var yr=years[yi];"
            + "  var d=await getJson('/provincial/match/competitionItem/getSignUpItemList?_t='+Date.now()+'&year='+yr+'&studentId='+encodeURIComponent(user.id)+'&column=createTime&order=desc&pageNo=1&pageSize=100');"
            + "  var comps=(d&&Array.isArray(d.result))?d.result:[];"
            + "  for(var ci=0;ci<comps.length;ci++){"
            + "    var c=comps[ci];var list=Array.isArray(c.competitionItemList)?c.competitionItemList:[];"
            + "    for(var ii=0;ii<list.length;ii++){"
            + "      var it=list[ii];if(!it||!it.id)continue;"
            + "      itemIds.push(String(it.id));"
            + "      var legacy=Array.isArray(it.resultsList)&&it.resultsList.length?it.resultsList[0]:null;"
            + "      var legacyName=legacy?(legacy.awardLevelName||legacy.levelName||legacy.awardName||legacy.prizeName||''):'';"
            + "      items.push({competitionId:String(c.id||it.competitionId||''),itemId:String(it.id),year:Number(c.year||yr)||yr,competitionName:String(c.name||''),projectName:String(it.itemName||it.projectName||it.name||'未命名作品'),trackName:it.ruleName?String(it.ruleName):null,finishFlag:Number(c.finishFlag||0),winStatus:Number(it.winStatus||0),legacyAwardName:legacyName?String(legacyName):null,legacyAwardDate:legacy&&legacy.awardDate?String(legacy.awardDate).slice(0,10):null,legacyCertMasked:legacy&&legacy.certificateNo?maskCert(legacy.certificateNo):null,sourceKind:'match'});"
            + "    }"
            + "  }"
            + "}"
            + "var myProjMap={};"
            + "for(var i=0;i<itemIds.length;i+=50){"
            + "  var slice=itemIds.slice(i,i+50);"
            + "  try{"
            + "    var mp=await getJson('/provincial/match/awardWorkflowV2/release/my-projects?itemIds='+encodeURIComponent(slice.join(',')));"
            + "    var recs=mp&&mp.result&&Array.isArray(mp.result.records)?mp.result.records:[];"
            + "    for(var r=0;r<recs.length;r++){var rec=recs[r];myProjMap[String(rec.competitionId)+':'+String(rec.itemId)]=rec;myProjMap[String(rec.itemId)]=rec;}"
            + "  }catch(e){}"
            + "}"
            + "var certRecords=[];"
            + "for(var p=1;p<=10;p++){"
            + "  try{"
            + "    var cr=await getJson('/provincial/match/awardWorkflowV2/release/mine?pageNo='+p);"
            + "    var cRes=cr&&cr.result;"
            + "    if(!cRes||!Array.isArray(cRes.records)||!cRes.records.length)break;"
            + "    for(var j=0;j<cRes.records.length;j++){"
            + "      var rc=cRes.records[j];"
            + "      certRecords.push({competitionId:String(rc.competitionId||''),itemId:String(rc.itemId||''),competitionName:String(rc.competitionName||''),projectName:String(rc.projectName||''),awardLevelName:rc.awardLevelName?String(rc.awardLevelName):null,awardDate:rc.awardDate?String(rc.awardDate).slice(0,10):null,certificateNoMasked:maskCert(rc.certificateNo)});"
            + "    }"
            + "    if(!cRes.hasMore)break;"
            + "  }catch(e){break;}"
            + "}"
            + "try{"
            + "  var aYearsResp=await getJson('/provincial/annual/annual/selectYearList?_t='+Date.now());"
            + "  var aYears=(aYearsResp&&aYearsResp.result||[]).map(function(y){return Number(y.name||y.id);}).filter(function(y){return Number.isFinite(y);});"
            + "  for(var ayi=0;ayi<aYears.length;ayi++){"
            + "    var ayr=aYears[ayi];"
            + "    var ad=await getJson('/provincial/annual/annualItem/getSignUpItemList?_t='+Date.now()+'&year='+ayr+'&studentId='+encodeURIComponent(user.id)+'&column=createTime&order=desc&pageNo=1&pageSize=100');"
            + "    var aComps=(ad&&Array.isArray(ad.result))?ad.result:[];"
            + "    for(var aci=0;aci<aComps.length;aci++){"
            + "      var ac=aComps[aci];var aList=Array.isArray(ac.annualItemList)?ac.annualItemList:(Array.isArray(ac.competitionItemList)?ac.competitionItemList:[]);"
            + "      for(var aii=0;aii<aList.length;aii++){"
            + "        var ait=aList[aii];if(!ait||!ait.id)continue;"
            + "        var aleg=Array.isArray(ait.resultsList)&&ait.resultsList.length?ait.resultsList[0]:null;"
            + "        var alegName=aleg?(aleg.awardLevelName||aleg.levelName||aleg.awardName||''):'';"
            + "        items.push({competitionId:String(ac.id||ait.annualId||''),itemId:String(ait.id),year:Number(ac.year||ayr)||ayr,competitionName:String(ac.name||''),projectName:String(ait.itemName||ait.projectName||ait.name||'未命名项目'),trackName:ait.ruleName?String(ait.ruleName):null,finishFlag:Number(ac.finishFlag||0),winStatus:Number(ait.winStatus||0),legacyAwardName:alegName?String(alegName):null,legacyAwardDate:aleg&&aleg.awardDate?String(aleg.awardDate).slice(0,10):null,legacyCertMasked:aleg&&aleg.certificateNo?maskCert(aleg.certificateNo):null,sourceKind:'annual'});"
            + "      }"
            + "    }"
            + "  }"
            + "}catch(e){}"
            + "var out={accountLabel:accountLabel,yearsScanned:years,items:items,myProjects:myProjMap,certificates:certRecords};"
            + "CompHubSyncBridge.onSyncSuccess(JSON.stringify(out));"
            + "}catch(err){CompHubSyncBridge.onSyncError(String(err&&err.message?err.message:err));}"
            + "})();";

        webView.evaluateJavascript(script, null);
    }

    private void cancelAndFinish() {
        if (finished) return;
        finished = true;
        setResult(Activity.RESULT_CANCELED);
        finish();
    }

    private class SyncJsBridge {
        @JavascriptInterface
        public void onSyncSuccess(String payloadJson) {
            handler.post(() -> {
                if (finished || webView == null) return;
                String currentUrl = webView.getUrl();
                if (currentUrl == null || !currentUrl.startsWith(PORTAL_ORIGIN)) {
                    return;
                }
                finished = true;
                Intent data = new Intent();
                data.putExtra(EXTRA_PAYLOAD_JSON, payloadJson != null ? payloadJson : "");
                setResult(Activity.RESULT_OK, data);
                finish();
            });
        }

        @JavascriptInterface
        public void onSyncError(String message) {
            handler.post(() -> {
                if (finished || webView == null) return;
                String currentUrl = webView.getUrl();
                if (currentUrl == null || !currentUrl.startsWith(PORTAL_ORIGIN)) {
                    return;
                }
                syncInProgress = false;
                setSyncEnabled(true, "同步获奖");
                String cleanMsg = (message != null && !message.isEmpty()) ? message : "同步失败，请确认已登录";
                updateStatus(cleanMsg);
            });
        }
    }

    @Override
    protected void onDestroy() {
        finished = true;
        handler.removeCallbacksAndMessages(null);
        if (webView != null) {
            webView.removeJavascriptInterface("CompHubSyncBridge");
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
