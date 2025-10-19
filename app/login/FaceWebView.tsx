import React, { useRef, useEffect, useState } from 'react';
import { Modal, View, ActivityIndicator, StyleSheet, Text, Alert } from 'react-native';
import { WebView } from 'react-native-webview';

type Props = {
  visible: boolean;
  idDataUri: string; // data:image/...;base64,...
  selfieDataUri: string;
  // onResult will receive either { idPresent: boolean, selfiePresent: boolean } or { error: string }
  onResult: (result: any) => void;
  onClose: () => void;
  onMountRef?: (ref: any) => void;
};

const HTML = `
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      html,body{height:100%;margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif}
      .wrap{display:flex;align-items:center;justify-content:center;height:100%;}
      .card{padding:18px;border-radius:8px;box-shadow:0 2px 6px rgba(0,0,0,0.1);text-align:center}
      .muted{color:#666;font-size:14px}
    </style>
    <script src="https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js"></script>
  </head>
  <body>
    <div class="wrap"><div class="card"><div id="status">Initializing face checker…</div><div id="detail" class="muted"></div></div></div>
    <script>
      (async function(){
        const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models';
        async function loadModels(){
          try{
            // Only load the tiny face detector for presence checks (lower memory footprint)
            document.getElementById('status').innerText = 'Loading detector model...';
            await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
            window.modelsLoaded = true;
            document.getElementById('status').innerText = 'Detector loaded';
          }catch(e){
            window.modelsLoaded = false;
            document.getElementById('status').innerText = 'Model load failed';
            document.getElementById('detail').innerText = String(e);
            console.error('model load failed', e);
          }
        }

        function parseMsg(ev){
          try{ return typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data }catch(e){return null}
        }

        // Load an image from a data: URI or file:// URI and return an HTMLImageElement
        function loadImg(src){
          return new Promise(function(res, rej){
            try{
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = ()=>res(img);
              img.onerror = (ev)=>{
                // fallback: if direct src failed, try fetching as blob then create object URL
                try {
                  fetch(src).then(r=>r.blob()).then(blob=>{
                    const url = URL.createObjectURL(blob);
                    img.onload = ()=>{ URL.revokeObjectURL(url); res(img); };
                    img.onerror = ()=>{ URL.revokeObjectURL(url); rej(new Error('image load failed (blob fallback)')); };
                    img.src = url;
                  }).catch(e=>{ rej(new Error('image fetch failed')); });
                } catch(e) { rej(new Error('image load failed')); }
              };
              img.src = src;
            }catch(e){ rej(e); }
          });
        }

        // Resize an image to a maximum dimension inside the WebView using canvas to reduce memory
  async function loadAndResize(src, maxDim = 480){
          // load the image
          const img = await loadImg(src);
          try{
            const w = img.naturalWidth || img.width;
            const h = img.naturalHeight || img.height;
            if (!w || !h) return src; // unknown dimensions, let compare attempt to load it
            const maxSide = Math.max(w,h);
            if (maxSide <= maxDim) {
              // still draw into canvas to normalize and avoid exotic formats
              const c = document.createElement('canvas');
              c.width = w; c.height = h;
              const ctx = c.getContext('2d');
              ctx.drawImage(img,0,0);
              return c.toDataURL('image/jpeg', 0.85);
            }
            const scale = maxDim / maxSide;
            const tw = Math.round(w * scale);
            const th = Math.round(h * scale);
            const canvas = document.createElement('canvas');
            canvas.width = tw; canvas.height = th;
            const ctx = canvas.getContext('2d');
            // draw with smoothing
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, tw, th);
            return canvas.toDataURL('image/jpeg', 0.8);
          }catch(e){
            console.error('loadAndResize failed', e);
            return src;
          }
        }

        // Simple presence detection: returns true if a face is found in the image
        async function detectPresence(src){
          try{
            if(!window.modelsLoaded) await loadModels();
            const resized = await loadAndResize(src, 480);
            const img = await loadImg(resized);
            const opt = new faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.5 });
            // Use detectSingleFace without landmarks to reduce memory
            const det = await faceapi.detectSingleFace(img, opt);
            return !!det;
          }catch(e){
            console.error('detectPresence failed', e);
            return false;
          }
        }

        // store incoming data pieces and detect descriptors per-image
        let idData = null;
        let selfieData = null;
        let idDescriptor = null;
        let selfieDescriptor = null;

        async function detectDescriptorFromSrc(src){
          // kept for backward compatibility but not used in presence-only mode
          try{
            const resized = await loadAndResize(src, 480);
            const img = await loadImg(resized);
            const opt = new faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.5 });
            const det = await faceapi.detectSingleFace(img, opt).withFaceLandmarks().withFaceDescriptor();
            return det ? det.descriptor : null;
          }catch(e){
            console.error('detectDescriptorFromSrc failed', e);
            return null;
          }
        }

        function handle(ev){
          const msg = parseMsg(ev);
          if(!msg) return;
          if(msg.type === 'setId' || msg.type === 'setIdUri'){
              idData = msg.id || msg.uri;
              try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ack', which: 'id', uri: idData })); } catch(e){}
              // run face presence detection for the id immediately
              (async () => {
                const present = await detectPresence(idData);
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'face', which: 'id', present: !!present }));
                // if both known, post final result
                if (typeof window._idPresent !== 'undefined' || typeof window._selfiePresent !== 'undefined') {
                  window._idPresent = window._idPresent || present;
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'result', payload: { idPresent: !!window._idPresent, selfiePresent: !!window._selfiePresent } }));
                } else {
                  window._idPresent = present;
                }
              })();
            } else if (msg.type === 'setSelfie' || msg.type === 'setSelfieUri'){
              selfieData = msg.selfie || msg.uri;
              try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ack', which: 'selfie', uri: selfieData })); } catch(e){}
              // run face presence detection for the selfie immediately
              (async () => {
                const present = await detectPresence(selfieData);
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'face', which: 'selfie', present: !!present }));
                if (typeof window._idPresent !== 'undefined' || typeof window._selfiePresent !== 'undefined') {
                  window._selfiePresent = window._selfiePresent || present;
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'result', payload: { idPresent: !!window._idPresent, selfiePresent: !!window._selfiePresent } }));
                } else {
                  window._selfiePresent = present;
                }
              })();
            } else if (msg.type === 'compare'){
              // legacy: respond with per-image presence statuses
              idData = msg.id;
              selfieData = msg.selfie;
              (async () => {
                const idPresent = await detectPresence(idData);
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'face', which: 'id', present: !!idPresent }));
                const selfiePresent = await detectPresence(selfieData);
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'face', which: 'selfie', present: !!selfiePresent }));
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'result', payload: { idPresent: !!idPresent, selfiePresent: !!selfiePresent } }));
              })();
            }
          } else if(msg.type === 'compare'){
            // legacy: accept both in one message and detect both
            idData = msg.id;
            selfieData = msg.selfie;
            (async () => {
              idDescriptor = await detectDescriptorFromSrc(idData);
              if (!idDescriptor) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', message: 'no_face_in_id' })); return; }
              selfieDescriptor = await detectDescriptorFromSrc(selfieData);
              if (!selfieDescriptor) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', message: 'no_face_in_selfie' })); return; }
              maybeCompare();
            })();
          }
        }

        window.addEventListener('message', handle);
        document.addEventListener('message', handle);
        // notify ready to host app; models may still be loading
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));
      })();
    </script>
  </body>
</html>
`;

export default function FaceWebView({ visible, idDataUri, selfieDataUri, onResult, onClose, onMountRef }: Props) {
  const wvRef = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [statusText, setStatusText] = useState<string>('Initializing...');
  const timeoutRef = useRef<any>(null);
  const readyWatchRef = useRef<any>(null);
  const fakeRef = useRef<any>(null);




  useEffect(() => {
    if (!visible) return;
    // Reset status and start timeout
    setStatusText('Waiting for webview...');
    setReady(false);
    // give webview a moment to initialize, then post compare
  // expose the webview ref to parent so it can stream images progressively
  try { if (onMountRef) onMountRef(wvRef.current); } catch (e) {}
    // If parent provided both id/selfie base64 props (legacy), send them after a short delay.
    const toPost = setTimeout(() => {
      try {
        if (idDataUri && selfieDataUri) {
          setStatusText('Sending images to comparer...');
          wvRef.current?.postMessage(JSON.stringify({ type: 'compare', id: idDataUri, selfie: selfieDataUri }));
        } else {
          // No props provided; assume parent will stream via onMountRef -> postMessage
          setStatusText('Waiting for images...');
        }
      } catch (e: any) {
        setStatusText('Failed to send images');
        onResult({ error: String(e) });
      }
    }, 900);

    // overall timeout to avoid hanging on slow networks/models
    timeoutRef.current = setTimeout(() => {
      setStatusText('Timeout while comparing. Please try again.');
      onResult({ error: 'timeout' });
    }, 20000);

    // watchdog: if webview doesn't report ready within 8s, abort early
    readyWatchRef.current = setTimeout(() => {
      if (!ready) {
        setStatusText('Comparator not responding');
        try { onResult({ error: 'webview_unresponsive' }); } catch (e) {}
      }
    }, 8000);

      // No fake success — rely on face-api.js comparator running inside the WebView.

    return () => { clearTimeout(toPost); if (timeoutRef.current) clearTimeout(timeoutRef.current); if (fakeRef.current) clearTimeout(fakeRef.current); };
  }, [visible, idDataUri, selfieDataUri]);

  const handleMessage = (e: any) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg.type === 'result') {
        setStatusText('Comparison finished');
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        setReady(true);
        onResult(msg.payload);
      } else if (msg.type === 'error') {
        setStatusText('Error from comparator');
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        // map common errors to friendly messages
        const code = String(msg.message || 'error');
        let userMsg = 'Face check failed. Please try again.';
        if (code === 'no_face_in_selfie') userMsg = 'No face detected in selfie. Please retake.';
        else if (code === 'no_face_in_id') userMsg = 'No face detected in ID image. Please pick a clear ID photo.';
        else if (code === 'selfie_too_large' || code === 'id_too_large') userMsg = 'Image too large. Please retake at a lower resolution.';
        else if (code === 'webview_unresponsive') userMsg = 'Face comparator not responding. Try again.';
        else if (code === 'timeout') userMsg = 'Comparison timed out. Try again.';
        try { Alert.alert('Face verification', userMsg); } catch (e) {}
        onResult({ error: msg.message });
      } else if (msg.type === 'ack') {
        // ack from webview that it received an image chunk
        try {
          if (msg.which === 'id') setStatusText(`ID received (${msg.size || 0} bytes)`);
          else if (msg.which === 'selfie') setStatusText(`Selfie received (${msg.size || 0} bytes)`);
        } catch (e) {
          setStatusText('Image received');
        }
      } else if (msg.type === 'ready') {
        setReady(true);
        setStatusText('Comparator ready');
      }
    } catch (err: any) {
      try { Alert.alert('Face verification', 'Comparator error'); } catch (e) {}
      onResult({ error: String(err) });
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Hidden WebView runs the comparison; keep it tiny/transparent so it doesn't show a blank page */}
        <WebView
          ref={wvRef}
          originWhitelist={["*"]}
          source={{ html: HTML }}
          onMessage={handleMessage}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.warn('[FaceWebView] onError', nativeEvent);
            setStatusText('WebView error');
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            if (readyWatchRef.current) clearTimeout(readyWatchRef.current);
            onResult({ error: 'webview_error' });
          }}
          onHttpError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.warn('[FaceWebView] onHttpError', nativeEvent);
            setStatusText('WebView HTTP error');
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            if (readyWatchRef.current) clearTimeout(readyWatchRef.current);
            onResult({ error: 'webview_http_error' });
          }}
          onLoadEnd={() => {
            // clear ready watchdog when load finishes
            if (readyWatchRef.current) { clearTimeout(readyWatchRef.current); readyWatchRef.current = null; }
          }}
          javaScriptEnabled
          domStorageEnabled
          style={{ width: 1, height: 1, opacity: 0 }}
        />

        {/* Native UI for status so user always sees feedback instead of a blank WebView */}
        <View style={styles.statusCard}>
          <ActivityIndicator size="large" />
          <View style={{ height: 12 }} />
          <View style={{ alignItems: 'center' }}>
            <Text>{statusText}</Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  indicator: { position: 'absolute', top: 16, right: 16 },
  statusCard: { position: 'absolute', top: '40%', left: 24, right: 24, padding: 20, backgroundColor: '#fff', borderRadius: 8, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 6, elevation: 4 }
});
 
