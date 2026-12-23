package io.github.keiranantilles.rezepte;

import android.accounts.Account;
import android.app.PendingIntent;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.auth.api.identity.RevokeAccessRequest;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.util.List;

/**
 * Google-Anmeldung über die Play-Dienste. Google sperrt die Browser-Anmeldung in eingebetteten
 * Ansichten, deshalb braucht die App diesen Weg. Google erkennt die App an Paketname und
 * Signatur (Android-Client in der Google Cloud Console, siehe README).
 */
@CapacitorPlugin(name = "GoogleAuth")
public class GoogleAuthPlugin extends Plugin {

    private ActivityResultLauncher<IntentSenderRequest> launcher;
    private PluginCall waiting;

    @Override
    public void load() {
        launcher = getActivity().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            this::onConsent
        );
    }

    private AuthorizationClient client() {
        return Identity.getAuthorizationClient(getActivity());
    }

    /** interactive=false: nur liefern, wenn keine Rückfrage nötig ist (sonst Code NEEDS_LOGIN). */
    @PluginMethod
    public void authorize(PluginCall call) {
        String scope = call.getString("scope");
        if (scope == null) {
            call.reject("scope fehlt");
            return;
        }
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", false));
        AuthorizationRequest.Builder request = AuthorizationRequest.builder().setRequestedScopes(List.of(new Scope(scope)));
        String email = call.getString("email");
        if (email != null && !email.isEmpty()) request.setAccount(new Account(email, "com.google"));
        client()
            .authorize(request.build())
            .addOnSuccessListener((result) -> {
                PendingIntent consent = result.getPendingIntent();
                if (!result.hasResolution() || consent == null) {
                    finish(call, result);
                } else if (!interactive) {
                    call.reject("Anmeldung nötig", "NEEDS_LOGIN");
                } else {
                    if (waiting != null) waiting.reject("Abgebrochen", "CANCELLED");
                    waiting = call;
                    launcher.launch(new IntentSenderRequest.Builder(consent.getIntentSender()).build());
                }
            })
            .addOnFailureListener((e) -> fail(call, e));
    }

    private void onConsent(ActivityResult r) {
        PluginCall call = waiting;
        waiting = null;
        if (call == null) return;
        try {
            finish(call, client().getAuthorizationResultFromIntent(r.getData()));
        } catch (ApiException e) {
            fail(call, e);
        }
    }

    private void finish(PluginCall call, AuthorizationResult result) {
        String token = result.getAccessToken();
        if (token == null || !result.getGrantedScopes().contains(call.getString("scope"))) {
            call.reject("Zugriff auf Google Drive wurde nicht erlaubt", "NO_SCOPE");
            return;
        }
        call.resolve(new JSObject().put("token", token));
    }

    private void fail(PluginCall call, Exception e) {
        int status = e instanceof ApiException a ? a.getStatusCode() : -1;
        String code = switch (status) {
            case CommonStatusCodes.CANCELED -> "CANCELLED";
            case CommonStatusCodes.DEVELOPER_ERROR -> "NOT_CONFIGURED";
            case CommonStatusCodes.NETWORK_ERROR -> "NETWORK";
            default -> "ERROR";
        };
        call.reject(String.valueOf(e.getMessage()), code, e);
    }

    /** Verfallenes Token aus dem Zwischenspeicher der Play-Dienste werfen. */
    @PluginMethod
    public void clear(PluginCall call) {
        String token = call.getString("token");
        if (token == null) {
            call.resolve();
            return;
        }
        client()
            .clearToken(ClearTokenRequest.builder().setToken(token).build())
            .addOnCompleteListener((t) -> call.resolve());
    }

    /** Abmelden: Erlaubnis zurückgeben. */
    @PluginMethod
    public void revoke(PluginCall call) {
        String email = call.getString("email");
        String scope = call.getString("scope");
        if (email == null || scope == null) {
            call.resolve();
            return;
        }
        RevokeAccessRequest request = RevokeAccessRequest.builder()
            .setAccount(new Account(email, "com.google"))
            .setScopes(List.of(new Scope(scope)))
            .build();
        client().revokeAccess(request).addOnCompleteListener((t) -> call.resolve());
    }
}
