import React, { useRef, useEffect } from 'react';
import { Modal, View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { WebView } from 'react-native-webview';

type Props = {
  visible: boolean;
  imageDataUri?: string; // data:image/...;base64,... (fallback)
  imageUri?: string; // prefer a local file:// or content:// URI when available
  onResult: (result: any) => void;
  onClose: () => void;
};

const TEMPLATE = (imageSource: string) => `
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>html,body{height:100%;margin:0;padding:0;background:#fff;font-family:Arial,Helvetica,sans-serif} .wrap{display:flex;align-items:center;justify-content:center;height:100%;}</style>
    <script src="https://unpkg.com/jsqr/dist/jsQR.js"></script>
  </head>
  <body>
    <div class="wrap"><div id="status">Decoding QR…</div></div>
    <!-- data: URIs do not require crossorigin; setting it can taint the canvas in some WebView implementations -->
  <!-- keep the image in the DOM and off-screen so WebView will load it reliably -->
  <img id="src" src="${imageSource}" style="width:1px;height:1px;opacity:0;position:absolute;left:-9999px;" />
    <script>
      (function(){
        function post(payload){ try{ window.ReactNativeWebView.postMessage(JSON.stringify(payload)); }catch(e){} }
        function ensureJsQR(cb){ try{ if (typeof jsQR !== 'undefined') return cb(); var s=document.createElement('script'); s.src='https://unpkg.com/jsqr/dist/jsQR.js'; s.onload=cb; s.onerror=function(){ post({ type:'result', payload:{ error:'jsqr_load_failed' } }); }; document.head.appendChild(s); }catch(e){ post({ type:'result', payload:{ error:'jsqr_load_error:'+String(e) } }); } }
        function decodeImage(img){ try{
          var NATW = img.naturalWidth || img.width || 0;
          var NATH = img.naturalHeight || img.height || 0;
          if (!NATW || !NATH) { post({ type:'result', payload:{ error: 'image_empty_dimensions' } }); return; }
          var MAX_DIM = 1200;
          // Try multiple scales (including upscales for small images) to improve chance of detection
          var scales = [1, 1.5, 2];
          var rotations = [0, 90, 180, 270];
          var attempts = [];

          function createCanvas(w,h){ var c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
          function preprocessImageData(imgData){
            // convert to grayscale and slightly increase contrast
            var d = imgData.data;
            for(var i=0;i<d.length;i+=4){
              var r=d[i], g=d[i+1], b=d[i+2];
              // luminance
              var l = (0.299*r + 0.587*g + 0.114*b);
              // increase contrast around mid (simple) - scale factor
              var factor = 1.1;
              var v = (l - 128) * factor + 128;
              var vv = Math.max(0, Math.min(255, v));
              d[i]=d[i+1]=d[i+2]=vv;
            }
            return imgData;
          }
          function invertImageData(imgData){
            var d = imgData.data;
            for(var i=0;i<d.length;i+=4){
              // invert luminance value
              d[i] = 255 - d[i];
              d[i+1] = 255 - d[i+1];
              d[i+2] = 255 - d[i+2];
            }
            return imgData;
          }

          for(var si=0; si<scales.length; si++){
            var scale = scales[si];
            var w = Math.max(1, Math.floor(Math.min(MAX_DIM, NATW * scale)));
            var h = Math.max(1, Math.floor(Math.min(MAX_DIM, NATH * scale)));
            attempts.push({ w:w, h:h, scale: scale, type: 'full' });
            // also add a center-crop attempt (useful when QR occupies center of photo)
            attempts.push({ w:w, h:h, scale: scale, type: 'center-crop' });
          }

          for(var aIdx=0; aIdx<attempts.length; aIdx++){
            var a = attempts[aIdx];
            try{
              var canvas = createCanvas(a.w, a.h);
              var ctx = canvas.getContext('2d');
              if (a.type === 'center-crop'){
                // draw center crop scaled to canvas
                var sx = Math.max(0, Math.floor((NATW - NATW * 0.6) / 2));
                var sy = Math.max(0, Math.floor((NATH - NATH * 0.6) / 2));
                var sw = Math.max(1, Math.floor(NATW * 0.6));
                var sh = Math.max(1, Math.floor(NATH * 0.6));
                ctx.drawImage(img, sx, sy, sw, sh, 0, 0, a.w, a.h);
              } else {
                ctx.drawImage(img, 0, 0, a.w, a.h);
              }
              var imgd = ctx.getImageData(0,0,a.w,a.h);
              // first try raw data
              var code = jsQR(imgd.data, a.w, a.h);
              if(code && code.data){ post({ type:'result', payload:{ data: code.data, debug: { attempt: a, rotation:0 } } });
                try{ img.src=''; canvas.width=0; canvas.height=0; canvas=null; }catch(_e){}
                try{ post({ type:'done' }); }catch(_e){}
                return; }
              // then try preprocessing (grayscale/contrast)
              try{
                var pd = preprocessImageData(imgd);
                var codeP = jsQR(pd.data, a.w, a.h);
                if(codeP && codeP.data){ post({ type:'result', payload:{ data: codeP.data, debug: { attempt: a, rotation:0, preprocessed:true } } });
                  try{ img.src=''; canvas.width=0; canvas.height=0; canvas=null; }catch(_e){}
                  try{ post({ type:'done' }); }catch(_e){}
                  return; }
              }catch(epp){ /* ignore preprocess errors */ }
              // try inverted image (useful when QR is light-on-dark or low-contrast)
              try{
                var id = invertImageData(ctx.createImageData(imgd.width, imgd.height));
                // copy pixels from imgd to id then invert
                id.data.set(imgd.data);
                id = invertImageData(id);
                var codeI = jsQR(id.data, a.w, a.h);
                if(codeI && codeI.data){ post({ type:'result', payload:{ data: codeI.data, debug: { attempt: a, rotation:0, inverted:true } } });
                  try{ img.src=''; canvas.width=0; canvas.height=0; canvas=null; }catch(_e){}
                  try{ post({ type:'done' }); }catch(_e){}
                  return; }
              }catch(ei){ /* ignore invert errors */ }
              // try rotations for this scale
              for(var rI=0;rI<rotations.length;rI++){
                var rot = rotations[rI];
                if(rot === 0) continue;
                try{
                  var cw = (rot % 180 === 0) ? a.w : a.h;
                  var ch = (rot % 180 === 0) ? a.h : a.w;
                  var canvas2 = createCanvas(cw, ch);
                  var ctx2 = canvas2.getContext('2d');
                  // rotate about center and draw
                  ctx2.translate(cw/2, ch/2);
                  ctx2.rotate(rot * Math.PI / 180);
                  ctx2.drawImage(img, -a.w/2, -a.h/2, a.w, a.h);
                  var imgd2 = ctx2.getImageData(0,0,cw,ch);
                  var code2 = jsQR(imgd2.data, cw, ch);
                  if(code2 && code2.data){ post({ type:'result', payload:{ data: code2.data, debug: { attempt: a, rotation:rot } } });
                    try{ img.src=''; canvas2.width=0; canvas2.height=0; canvas2=null; }catch(_e){}
                    try{ post({ type:'done' }); }catch(_e){}
                    return; }
                  try{ var pd2 = preprocessImageData(imgd2); var code2p = jsQR(pd2.data, cw, ch); if(code2p && code2p.data){ post({ type:'result', payload:{ data: code2p.data, debug:{ attempt: a, rotation:rot, preprocessed:true } } }); try{ img.src=''; canvas2.width=0; canvas2.height=0; canvas2=null; }catch(_e){} try{ post({ type:'done' }); }catch(_e){} return; } } catch(e2p){}
                    // try invert on rotated image
                    try{ var id2 = invertImageData(ctx2.createImageData(imgd2.width, imgd2.height)); id2.data.set(imgd2.data); id2 = invertImageData(id2); var code2i = jsQR(id2.data, cw, ch); if(code2i && code2i.data){ post({ type:'result', payload:{ data: code2i.data, debug:{ attempt: a, rotation:rot, inverted:true } } }); try{ img.src=''; canvas2.width=0; canvas2.height=0; canvas2=null; }catch(_e){} try{ post({ type:'done' }); }catch(_e){} return; } } catch(e2i){}
                }catch(eRot){ /* ignore rotation errors for this attempt */ }
              }
            }catch(e){ /* canvas or read error for this attempt; try next */ }
          }

          post({ type:'result', payload:{ error: 'no_qr_found', details: { width: NATW, height: NATH, attempts: attempts } } });
        } catch(e){ post({ type:'result', payload:{ error: String(e) } }); } }
        var img = document.getElementById('src');
        if(!img){ post({ type:'result', payload:{ error:'no_image' } }); return; }
        var startDecode = function(){ if(img.complete && img.naturalWidth){ setTimeout(function(){ decodeImage(img); }, 30); } else { img.addEventListener('load', function(){ setTimeout(function(){ decodeImage(img); }, 30); }); img.addEventListener('error', function(){ post({ type:'result', payload:{ error:'image_load_failed' } }); }); } };
        ensureJsQR(startDecode);
        // safety timeout
        setTimeout(function(){ post({ type:'result', payload:{ error:'timeout' } }); }, 20000);
      })();
    </script>
  </body>
</html>
`;

export default function QRWebView({ visible, imageDataUri, imageUri, onResult, onClose }: Props) {
  const wvRef = useRef<any>(null);

  useEffect(() => {
    if (!visible) return;
    // nothing required here; the embedded HTML decodes on image load
    const to2 = setTimeout(() => { onResult({ error: 'timeout' }); }, 22000);
    return () => { clearTimeout(to2); };
  }, [visible, imageDataUri, imageUri]);

  const handleMessage = (e: any) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg.type === 'done') {
        onResult({ type: 'done' });
        return;
      }
      if (msg.type === 'result') {
        const payload = msg.payload || {};
        // log full payload so Metro/device logs contain the debug info
        // eslint-disable-next-line no-console
        console.warn('[QRWebView] message', payload);
        if (payload.data) {
          // include debug info in a log but not in the success return
          onResult({ data: payload.data });
        } else {
          const details = payload.details || payload.debug || {};
          const errStr = (payload.error ? String(payload.error) : 'no_qr') + ' ' + JSON.stringify(details || {});
          onResult({ error: errStr });
        }
      }
    } catch (err:any) {
      // include parse error in logs
      // eslint-disable-next-line no-console
      console.warn('[QRWebView] message parse error', err, e?.nativeEvent?.data);
      onResult({ error: String(err) });
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center' }}>
        <WebView
          ref={wvRef}
          originWhitelist={["*"]}
    source={{ html: TEMPLATE(imageDataUri || imageUri || '') }}
          onMessage={handleMessage}
          javaScriptEnabled
          domStorageEnabled
          style={{ width: 1, height: 1, opacity: 0 }}
        />
        <ActivityIndicator size="large" />
        <View style={{ height: 12 }} />
        <Text>Decoding QR from photo…</Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({});
