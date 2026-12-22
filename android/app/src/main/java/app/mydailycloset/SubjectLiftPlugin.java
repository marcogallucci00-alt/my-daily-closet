package app.mydailycloset;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.common.moduleinstall.ModuleInstall;
import com.google.android.gms.common.moduleinstall.ModuleInstallClient;
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.segmentation.subject.SubjectSegmentation;
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenter;
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenterOptions;

import java.io.ByteArrayOutputStream;

// Ritaglio del capo con ML Kit (gratuito, sul dispositivo; il modello lo gestisce Google Play Services).
@CapacitorPlugin(name = "SubjectLift")
public class SubjectLiftPlugin extends Plugin {
    private SubjectSegmenter segmenter;

    private SubjectSegmenter segmenter() {
        if (segmenter == null) {
            segmenter = SubjectSegmentation.getClient(
                new SubjectSegmenterOptions.Builder().enableForegroundBitmap().build());
        }
        return segmenter;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void cutout(final PluginCall call) {
        final String b64 = call.getString("image");
        if (b64 == null) { call.reject("Immagine non valida"); return; }
        try {
            final SubjectSegmenter seg = segmenter();
            final ModuleInstallClient client = ModuleInstall.getClient(getContext());
            // il modello di Google si scarica una volta sola da Play Services: se manca lo si richiede e si aspetta
            client.areModulesAvailable(seg)
                .addOnSuccessListener(avail -> {
                    if (avail.areModulesAvailable()) {
                        process(call, b64, seg);
                    } else {
                        client.installModules(ModuleInstallRequest.newBuilder().addApi(seg).build())
                            .addOnSuccessListener(res -> process(call, b64, seg))
                            .addOnFailureListener(e -> call.reject("Modello Google non scaricabile: " + e.getMessage()));
                    }
                })
                .addOnFailureListener(e -> process(call, b64, seg));
        } catch (Throwable t) {
            call.reject("Ritaglio non riuscito: " + t.getMessage());
        }
    }

    private void process(final PluginCall call, String b64, SubjectSegmenter seg) {
        try {
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (bmp == null) { call.reject("Immagine non leggibile"); return; }
            seg.process(InputImage.fromBitmap(bmp, 0))
                .addOnSuccessListener(result -> {
                    Bitmap fg = result.getForegroundBitmap();
                    if (fg == null) { call.reject("Nessun soggetto trovato"); return; }
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    fg.compress(Bitmap.CompressFormat.PNG, 100, out);
                    JSObject ret = new JSObject();
                    ret.put("image", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
                    call.resolve(ret);
                })
                .addOnFailureListener(e -> call.reject("Ritaglio non riuscito: " + e.getMessage()));
        } catch (Throwable t) {
            call.reject("Ritaglio non riuscito: " + t.getMessage());
        }
    }
}
