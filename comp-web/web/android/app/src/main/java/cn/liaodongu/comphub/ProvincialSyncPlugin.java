package cn.liaodongu.comphub;

import android.app.Activity;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.webkit.CookieManager;
import android.webkit.WebStorage;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ProvincialSync")
public class ProvincialSyncPlugin extends Plugin {

    @PluginMethod
    public void openLoginAndSync(PluginCall call) {
        boolean clearSession = Boolean.TRUE.equals(call.getBoolean("clearSession", false));
        Intent intent = new Intent(getContext(), ProvincialLoginActivity.class);
        intent.putExtra(ProvincialLoginActivity.EXTRA_CLEAR_SESSION, clearSession);
        startActivityForResult(call, intent, "handleSyncResult");
    }

    @ActivityCallback
    private void handleSyncResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            String err = result.getData().getStringExtra(ProvincialLoginActivity.EXTRA_ERROR);
            if (err != null && !err.isEmpty()) {
                call.reject(err);
                return;
            }
            String payloadJson = result.getData().getStringExtra(ProvincialLoginActivity.EXTRA_PAYLOAD_JSON);
            JSObject ret = new JSObject();
            ret.put("cancelled", false);
            ret.put("payloadJson", payloadJson != null ? payloadJson : "");
            call.resolve(ret);
            return;
        }

        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearProvincialSession(PluginCall call) {
        new Handler(Looper.getMainLooper()).post(() -> {
            try {
                CookieManager cm = CookieManager.getInstance();
                cm.removeAllCookies(null);
                cm.flush();
                WebStorage.getInstance().deleteOrigin(ProvincialLoginActivity.PORTAL_ORIGIN);
            } catch (Exception ignored) {
                // Ignore WebView storage cleanup edge cases
            }
            call.resolve();
        });
    }
}
