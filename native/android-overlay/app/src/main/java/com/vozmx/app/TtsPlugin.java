package com.vozmx.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import android.view.WindowManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Puente al motor TextToSpeech de Android:
 *  - speak/stop con eventos (start, range, done) para resaltar lo que se lee
 *  - synthToFile: genera WAV (base64) que la parte web convierte a MP3
 *  - openOutput/writeOutput/closeOutput: guarda el MP3 en Descargas/VozMX
 */
@CapacitorPlugin(name = "VozTts")
public class TtsPlugin extends Plugin {

    private TextToSpeech tts;
    private volatile boolean ready = false;
    private int counter = 0;
    private final Map<String, PluginCall> synthCalls = new ConcurrentHashMap<>();
    private final Map<String, File> synthFiles = new ConcurrentHashMap<>();
    private final Map<String, Out> outputs = new HashMap<>();

    private static class Out {
        Uri uri;
        OutputStream os;
        String path;
    }

    @PluginMethod
    public void init(final PluginCall call) {
        if (tts != null && ready) {
            call.resolve(info());
            return;
        }
        if (tts != null) {
            call.reject("El motor de voz se está iniciando");
            return;
        }
        tts = new TextToSpeech(getContext(), status -> {
            if (status == TextToSpeech.SUCCESS) {
                ready = true;
                setupListener();
                try { tts.setLanguage(new Locale("es", "MX")); } catch (Exception ignored) { }
                call.resolve(info());
            } else {
                tts = null;
                call.reject("No se pudo iniciar el motor de voz de Android");
            }
        });
    }

    private JSObject info() {
        JSObject o = new JSObject();
        o.put("ready", true);
        try { o.put("engine", tts.getDefaultEngine()); } catch (Exception ignored) { }
        return o;
    }

    private void setupListener() {
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { emit("start", id, -1, -1); }
            @Override public void onDone(String id) {
                if (id.startsWith("s")) finishSynth(id, null); else emit("done", id, -1, -1);
            }
            @Override public void onError(String id) { onError(id, -1); }
            @Override public void onError(String id, int code) {
                if (id.startsWith("s")) finishSynth(id, "Error de síntesis (" + code + ")"); else emit("error", id, -1, -1);
            }
            @Override public void onStop(String id, boolean interrupted) {
                if (id.startsWith("s")) finishSynth(id, "Síntesis interrumpida");
            }
            @Override public void onRangeStart(String id, int start, int end, int frame) { emit("range", id, start, end); }
        });
    }

    private void emit(String type, String id, int start, int end) {
        if (id == null || !id.startsWith("c")) return;
        JSObject o = new JSObject();
        o.put("type", type);
        o.put("id", id.substring(1));
        o.put("start", start);
        o.put("end", end);
        notifyListeners("tts", o);
    }

    private void applyVoice(String name) {
        if (name == null || name.isEmpty() || tts == null) return;
        try {
            Set<Voice> voices = tts.getVoices();
            if (voices == null) return;
            for (Voice v : voices) {
                if (v.getName().equals(name)) { tts.setVoice(v); return; }
            }
        } catch (Exception ignored) { }
    }

    @PluginMethod
    public void getVoices(PluginCall call) {
        if (!ready) { call.reject("Motor no listo"); return; }
        JSArray arr = new JSArray();
        try {
            Set<Voice> voices = tts.getVoices();
            if (voices != null) {
                for (Voice v : voices) {
                    Set<String> f = v.getFeatures();
                    if (f != null && f.contains("notInstalled")) continue;
                    JSObject o = new JSObject();
                    o.put("name", v.getName());
                    o.put("locale", v.getLocale().toLanguageTag());
                    o.put("quality", v.getQuality());
                    o.put("network", v.isNetworkConnectionRequired());
                    arr.put(o);
                }
            }
        } catch (Exception ignored) { }
        JSObject ret = new JSObject();
        ret.put("voices", arr);
        call.resolve(ret);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        if (!ready) { call.reject("Motor no listo"); return; }
        JSArray items = call.getArray("items");
        float rate = call.getFloat("rate", 1f);
        float pitch = call.getFloat("pitch", 1f);
        float volume = call.getFloat("volume", 1f);
        boolean flush = Boolean.TRUE.equals(call.getBoolean("flush", false));
        applyVoice(call.getString("voice"));
        tts.setSpeechRate(rate);
        tts.setPitch(pitch);
        try {
            for (int i = 0; i < items.length(); i++) {
                JSONObject it = items.getJSONObject(i);
                String id = it.getString("id");
                String text = it.getString("text");
                int pause = it.optInt("pause", 0);
                Bundle b = new Bundle();
                b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume);
                int mode = (flush && i == 0) ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                tts.speak(text, mode, b, "c" + id);
                if (pause > 0) tts.playSilentUtterance(pause, TextToSpeech.QUEUE_ADD, "p" + id);
            }
        } catch (JSONException e) {
            call.reject("Datos inválidos: " + e.getMessage());
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) tts.stop();
        call.resolve();
    }

    @PluginMethod
    public void synthToFile(PluginCall call) {
        if (!ready) { call.reject("Motor no listo"); return; }
        String text = call.getString("text");
        if (text == null || text.trim().isEmpty()) { call.reject("Texto vacío"); return; }
        applyVoice(call.getString("voice"));
        tts.setSpeechRate(call.getFloat("rate", 1f));
        tts.setPitch(call.getFloat("pitch", 1f));
        int n = ++counter;
        String id = "s" + n;
        File f = new File(getContext().getCacheDir(), "vozmx_" + n + ".wav");
        synthCalls.put(id, call);
        synthFiles.put(id, f);
        int r = tts.synthesizeToFile(text, new Bundle(), f, id);
        if (r != TextToSpeech.SUCCESS) {
            synthCalls.remove(id);
            synthFiles.remove(id);
            call.reject("No se pudo sintetizar el texto");
        }
    }

    private void finishSynth(String id, String error) {
        PluginCall call = synthCalls.remove(id);
        File f = synthFiles.remove(id);
        if (call == null) return;
        try {
            if (error != null) { call.reject(error); return; }
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            try (FileInputStream in = new FileInputStream(f)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            }
            JSObject ret = new JSObject();
            ret.put("data", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP));
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo leer el audio: " + e.getMessage());
        } finally {
            if (f != null) f.delete();
        }
    }

    @PluginMethod
    public void openOutput(PluginCall call) {
        String name = call.getString("name", "audio.mp3");
        String folder = call.getString("folder", "");
        try {
            ContentResolver r = getContext().getContentResolver();
            String rel = Environment.DIRECTORY_DOWNLOADS + "/VozMX" + (folder.isEmpty() ? "" : "/" + folder);
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, "audio/mpeg");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, rel);
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri uri = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) { call.reject("No se pudo crear el archivo en Descargas"); return; }
            Out o = new Out();
            o.uri = uri;
            o.os = r.openOutputStream(uri, "w");
            o.path = "Descargas/VozMX" + (folder.isEmpty() ? "" : "/" + folder) + "/" + name;
            String id = "o" + (++counter);
            synchronized (outputs) { outputs.put(id, o); }
            JSObject ret = new JSObject();
            ret.put("id", id);
            ret.put("path", o.path);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo abrir el archivo: " + e.getMessage());
        }
    }

    @PluginMethod
    public void writeOutput(PluginCall call) {
        Out o;
        synchronized (outputs) { o = outputs.get(call.getString("id")); }
        if (o == null) { call.reject("Archivo no abierto"); return; }
        try {
            o.os.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo escribir: " + e.getMessage());
        }
    }

    @PluginMethod
    public void closeOutput(PluginCall call) {
        Out o;
        synchronized (outputs) { o = outputs.remove(call.getString("id")); }
        if (o == null) { call.resolve(); return; }
        boolean discard = Boolean.TRUE.equals(call.getBoolean("discard", false));
        ContentResolver r = getContext().getContentResolver();
        try { o.os.close(); } catch (Exception ignored) { }
        try {
            if (discard) {
                r.delete(o.uri, null, null);
            } else {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                r.update(o.uri, v, null, null);
            }
        } catch (Exception ignored) { }
        JSObject ret = new JSObject();
        ret.put("uri", o.uri.toString());
        ret.put("path", o.path);
        call.resolve(ret);
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        try {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("audio/mpeg");
            i.putExtra(Intent.EXTRA_STREAM, Uri.parse(call.getString("uri")));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(i, "Compartir audio"));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void openFile(PluginCall call) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(Uri.parse(call.getString("uri")), "audio/mpeg");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(i, "Reproducir con"));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void openTtsSettings(PluginCall call) {
        try {
            Intent i = new Intent("com.android.settings.TTS_SETTINGS");
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception e) {
            try {
                Intent i = new Intent(Settings.ACTION_SETTINGS);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
            } catch (Exception ignored) { }
        }
        call.resolve();
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            try { tts.stop(); tts.shutdown(); } catch (Exception ignored) { }
        }
        super.handleOnDestroy();
    }
}
