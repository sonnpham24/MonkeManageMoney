package io.github.sonnpham24.monkemanagemoney;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "ReceiptShare")
public class ReceiptSharePlugin extends Plugin {
    private static volatile ReceiptSharePlugin activeInstance = null;
    private static final List<JSObject> pendingQueue = Collections.synchronizedList(new ArrayList<>());

    @Override
    public void load() {
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
    }

    public static void handleIncomingIntent(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (type == null || !type.startsWith("image/")) return;

        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            @SuppressWarnings("deprecation")
            Uri streamUri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (streamUri != null) {
                uris.add(streamUri);
            }
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            @SuppressWarnings("deprecation")
            ArrayList<Uri> streamUris = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (streamUris != null) {
                uris.addAll(streamUris);
            }
        } else {
            return;
        }

        if (uris.isEmpty() && intent.getClipData() != null) {
            ClipData clip = intent.getClipData();
            for (int i = 0; i < clip.getItemCount(); i++) {
                Uri u = clip.getItemAt(i).getUri();
                if (u != null) uris.add(u);
            }
        }

        if (uris.isEmpty()) return;
        intent.setAction(null);

        Context appCtx = context.getApplicationContext();
        TextRecognizer recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);

        for (Uri uri : uris) {
            try {
                InputImage image;
                try {
                    image = InputImage.fromFilePath(appCtx, uri);
                } catch (Exception fallbackEx) {
                    try (InputStream is = appCtx.getContentResolver().openInputStream(uri)) {
                        Bitmap bmp = BitmapFactory.decodeStream(is);
                        if (bmp == null) continue;
                        image = InputImage.fromBitmap(bmp, 0);
                    }
                }

                recognizer.process(image)
                    .addOnSuccessListener(result -> {
                        String rawText = result.getText() != null ? result.getText() : "";
                        JSObject item = new JSObject();
                        item.put("rawText", rawText);
                        item.put("source", "android_share");

                        ReceiptSharePlugin inst = activeInstance;
                        if (inst != null && inst.hasListeners("receiptShared")) {
                            inst.notifyListeners("receiptShared", item);
                        } else {
                            pendingQueue.add(item);
                        }
                    });
            } catch (Exception ignored) {
                // Skip unreadable URI
            }
        }
    }

    @PluginMethod
    public void drainSharedReceipts(PluginCall call) {
        JSArray arr = new JSArray();
        synchronized (pendingQueue) {
            for (JSObject item : pendingQueue) {
                arr.put(item);
            }
            pendingQueue.clear();
        }
        JSObject ret = new JSObject();
        ret.put("items", arr);
        call.resolve(ret);
    }

    @PluginMethod
    public void ocrImageDataUrl(PluginCall call) {
        String dataUrl = call.getString("dataUrl", "");
        if (dataUrl == null || dataUrl.isEmpty()) {
            call.reject("Missing dataUrl");
            return;
        }

        String base64Part = dataUrl;
        int commaIdx = dataUrl.indexOf(',');
        if (commaIdx >= 0) {
            base64Part = dataUrl.substring(commaIdx + 1);
        }

        byte[] bytes;
        try {
            bytes = Base64.decode(base64Part, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("Invalid base64 image", e);
            return;
        }

        Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        if (bitmap == null) {
            call.reject("Could not decode receipt image");
            return;
        }

        InputImage image = InputImage.fromBitmap(bitmap, 0);
        TextRecognizer recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        recognizer.process(image)
            .addOnSuccessListener(result -> {
                JSObject ret = new JSObject();
                ret.put("rawText", result.getText() != null ? result.getText() : "");
                call.resolve(ret);
            })
            .addOnFailureListener(e -> call.reject("OCR failed: " + e.getMessage(), e));
    }
}

