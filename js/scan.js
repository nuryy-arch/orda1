/* Общий модуль сканирования QR-кода и штрихкода камерой или фото (библиотека ZXing) */
(function () {
  window.SCAN = {
    attach: function (o) {
      var reader = o.reader, camBtn = o.camBtn, stopBtn = o.stopBtn, fileInput = o.fileInput;
      var stream = null, session = 0, canvas = document.createElement("canvas");
      ZXingWASM.prepareZXingModule({ overrides: { locateFile: function (path, prefix) {
        return /\.wasm$/.test(path) ? "js/vendor/" + path : prefix + path;
      } } });
      function decode(source, width, height, crop, maxSide) {
        var sw = width * crop, sh = height * crop, k = Math.min(1, maxSide / Math.max(sw, sh));
        canvas.width = Math.round(sw * k);
        canvas.height = Math.round(sh * k);
        var ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(source, (width - sw) / 2, (height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
        var image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return ZXingWASM.readBarcodes(image, { formats: o.formats, tryHarder: true, tryRotate: true, tryInvert: true, maxNumberOfSymbols: 4 }).then(function (found) {
          var texts = found.filter(function (r) { return r.isValid; }).map(function (r) { return r.text; });
          return o.pick(texts);
        });
      }
      function camera(on) { reader.hidden = !on; stopBtn.hidden = !on; camBtn.disabled = on; fileInput.disabled = on; }
      function stopCamera() {
        session++;
        if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
        stream = null;
        reader.textContent = "";
        camera(false);
        return Promise.resolve();
      }
      camBtn.onclick = function () {
        var mine = ++session, video = document.createElement("video"), frame = 0;
        function failed() { if (mine !== session) return; stopCamera(); o.setStatus(o.noCameraText); }
        camera(true);
        o.setStatus(o.aimText);
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { failed(); return; }
        navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(function (s) {
          if (mine !== session) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
          stream = s;
          var track = s.getVideoTracks()[0], can = track.getCapabilities ? track.getCapabilities() : {};
          if (can.focusMode && can.focusMode.indexOf("continuous") > -1) track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(function () {});
          if (can.zoom && can.zoom.max >= 2) track.applyConstraints({ advanced: [{ zoom: 2 }] }).catch(function () {});
          video.muted = true;
          video.setAttribute("playsinline", "");
          video.srcObject = s;
          reader.appendChild(video);
          return video.play().then(next);
        }).catch(failed);
        function next() {
          if (mine !== session) return;
          if (!video.videoWidth) { setTimeout(next, 100); return; }
          /* состояние на экране: по нему видно, идёт ли распознавание */
          o.setStatus(o.aimText + " 15–25 см. [" + video.videoWidth + "×" + video.videoHeight + " · " + (frame + 1) + "]");
          /* по очереди весь кадр и увеличенная середина */
          decode(video, video.videoWidth, video.videoHeight, frame++ % 2 ? 0.6 : 1, 1600).then(function (text) {
            if (mine !== session) return;
            if (!text) { setTimeout(next, 80); return; }
            stopCamera();
            o.onCode(text);
          }).catch(function (e) {
            if (mine !== session) return;
            stopCamera();
            o.setStatus(o.failText + " (" + (e && e.message || e) + ")");
          });
        }
      };
      stopBtn.onclick = function () { stopCamera(); o.setStatus(""); };
      /* Фото пробуем в разных размерах и с увеличенной серединой */
      function decodePhoto(file) {
        var url = URL.createObjectURL(file), img = new Image();
        var tries = [[1, 1600], [1, 3000], [1, 900], [0.6, 1600], [0.35, 1600], [1, 500]];
        return new Promise(function (ok, fail) { img.onload = ok; img.onerror = fail; img.src = url; }).then(function step(_, i) {
          i = i || 0;
          if (i >= tries.length) return "";
          return decode(img, img.naturalWidth, img.naturalHeight, tries[i][0], tries[i][1]).then(function (text) { return text || step(null, i + 1); });
        }).finally(function () { URL.revokeObjectURL(url); });
      }
      fileInput.onchange = function () {
        var file = fileInput.files[0];
        if (!file) return;
        o.setStatus(o.searchText);
        decodePhoto(file).then(function (text) {
          if (text) o.onCode(text); else o.setStatus(o.failText);
        }).catch(function (e) { o.setStatus(o.failText + " (" + (e && e.message || e) + ")"); });
        fileInput.value = "";
      };
      return { stopCamera: stopCamera };
    }
  };
})();
