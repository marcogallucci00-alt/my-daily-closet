package app.mydailycloset;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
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
        String b64 = call.getString("image");
        if (b64 == null) { call.reject("Immagine non valida"); return; }
        try {
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (bmp == null) { call.reject("Immagine non leggibile"); return; }
            segmenter().process(InputImage.fromBitmap(bmp, 0))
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
        } catch (Exception e) {
            call.reject("Ritaglio non riuscito: " + e.getMessage());
        }
    }
}
