/* Interactive deep-space background: raw WebGL, no libraries.
   - a nebula, rendered once to a texture and then cheaply re-drawn with parallax
   - distant stars (a few with telescope-style spikes) and a field you fly through
   - the pointer shifts the camera and bends starlight around it like a lens
   - scrolling fast engages warp; clicking empty space throws shooting stars
   This file runs twice: on the page, where it listens, and as a worker, where it draws.
   That keeps scrolling and hovering smooth while the GPU compiles and renders. */
(function () {
  "use strict";

  var NOISE =
    "float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}" +
    "float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);" +
    "return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}" +
    "float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);" +
    "for(int i=0;i<6;i++){s+=a*noise(p);p=m*p+3.7;a*=.5;}return s;}";

  var QUAD_VS = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

  // Painted once. Colours follow infrared telescope images: rust dust over cold blue gas.
  var NEBULA_FS =
    "precision highp float;uniform vec2 uRes;" + NOISE +
    "void main(){" +
    "vec2 uv=gl_FragCoord.xy/uRes;vec2 p=(uv-.5)*vec2(uRes.x/uRes.y,1.);" +
    "float c=cos(.52),s=sin(.52);vec2 q=mat2(c,-s,s,c)*p;" +
    "vec2 w=vec2(fbm(p*2.1+3.1),fbm(p*2.1+vec2(8.3,1.7)));" +
    "vec2 w2=vec2(fbm(p*3.+w*2.2+1.3),fbm(p*3.+w*2.2+vec2(5.2,9.4)));" +
    "float band=exp(-pow((q.y-.06+(w.x-.5)*.55)*2.5,2.));" +
    "float cloud=fbm(p*2.4+w2*1.7);" +
    "float fine=fbm(p*6.5+w2*3.4);" +
    "float lane=smoothstep(.50,.68,fbm(q*vec2(2.6,6.5)+w2*2.1+11.));" +
    "float side=smoothstep(-.7,.75,p.x+(w.y-.5)*.5);" +
    "vec3 col=vec3(.010,.014,.030);" +
    "col+=vec3(.030,.066,.150)*smoothstep(.25,.85,cloud);" +
    "col+=vec3(.040,.130,.220)*band*smoothstep(.3,.8,fine)*1.15;" +
    "float d=band*smoothstep(.30,.66,cloud)*mix(.22,1.,side);" +
    "col+=vec3(.60,.225,.085)*pow(d,1.35)*(.30+fine)*.95;" +
    "col+=vec3(1.,.66,.36)*pow(max(d*fine*1.5,0.),3.2)*1.5;" +
    "col*=mix(1.,.30,lane*band);" +
    "gl_FragColor=vec4(sqrt(clamp(col,0.,1.)),1.);}";

  var SKY_FS =
    "precision highp float;uniform sampler2D uTex;uniform vec2 uRes,uOff,uMouse;uniform float uDim,uLens,uSeed;" +
    "float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}" +
    "void main(){vec2 uv=gl_FragCoord.xy/uRes,a=vec2(uRes.x/uRes.y,1.);" +
    "vec2 d=(uv-uMouse)*a;float r2=dot(d,d);" +
    "uv-=d/a*uLens*.0016/(r2+.012);" +
    "uv=(uv-.5)*.82+.5+uOff;" +
    "vec3 c=texture2D(uTex,uv).rgb;c*=c;c*=uDim;" +
    "c+=vec3(.05,.07,.11)*uLens*exp(-r2*16.)*.5;" +
    "c+=(h(gl_FragCoord.xy*.01+uSeed)-.5)/200.;" +
    "gl_FragColor=vec4(c,1.);}";

  // Shared by the star points and the warp streaks. aInfo: size, warmth, phase, kind (0 far, 1 flying, 2 spiked)
  var STAR_HEAD =
    "precision highp float;attribute vec3 aPos;attribute vec4 aInfo;" +
    "uniform float uTravel,uTime,uAspect,uDpr,uLens,uScroll,uStreak;uniform vec2 uCam,uMouse;" +
    "vec3 tint(float t){return t<.5?mix(vec3(.62,.77,1.),vec3(1.),t*2.):mix(vec3(1.),vec3(1.,.74,.50),t*2.-1.);}" +
    "vec3 fly(float back){float z=fract(aPos.z-uTravel)*.96+.04;float z2=z+back;" +
    "return vec3((aPos.xy*1.25-uCam*.075)/z2*.62,z);}" +
    "vec2 bend(vec2 p,out float g){vec2 d=(p-uMouse)*vec2(uAspect,1.);float r2=dot(d,d);" +
    "g=uLens*exp(-r2*14.);return p+d/vec2(uAspect,1.)*uLens*.010/(r2+.045);}";

  var STAR_VS = STAR_HEAD +
    "varying vec4 vCol;varying float vSpike;" +
    "void main(){vec2 p;float a=1.,size=aInfo.x;vSpike=0.;" +
    "if(aInfo.w==1.){vec3 f=fly(0.);p=f.xy;a=smoothstep(1.,.7,f.z)*smoothstep(.04,.12,f.z);size*=.55+.34/(f.z+.1);}" +
    "else{float depth=.25+.75*aPos.z;p=aPos.xy*1.2-uCam*.055*depth;p.y=mod(p.y+uScroll*.16*depth+1.2,2.4)-1.2;" +
    "a=.45+.55*aPos.z;if(aInfo.w==2.){vSpike=1.;size*=1.;a=1.;}}" +
    "float g;p=bend(p,g);" +
    "float tw=.72+.28*sin(uTime*(.6+fract(aInfo.z)*2.2)+aInfo.z*6.28);" +
    "vCol=vec4(tint(aInfo.y),a*tw*(1.+g*1.3));" +
    "gl_PointSize=size*uDpr*(1.+g*.5);gl_Position=vec4(p,0.,1.);}";

  var STAR_FS =
    "precision mediump float;varying vec4 vCol;varying float vSpike;" +
    "float ray(vec2 c,vec2 n,float r){return exp(-abs(dot(c,n))*46.)*exp(-r*3.6);}" +
    "void main(){vec2 c=gl_PointCoord*2.-1.;float r=length(c);if(r>1.)discard;float i;" +
    "if(vSpike>.5){i=exp(-r*r*150.)*1.3+exp(-r*r*16.)*.13+" +
    ".62*(ray(c,vec2(0.,1.),r)*.55+ray(c,vec2(.866,.5),r)+ray(c,vec2(.866,-.5),r));i*=1.-r;}" +
    "else{i=exp(-r*r*4.5)-.011;}" +
    "gl_FragColor=vec4(vCol.rgb*i*vCol.a,1.);}";

  var STREAK_VS = STAR_HEAD +
    "attribute float aEnd;varying vec4 vCol;" +
    "void main(){vec3 f=fly(aEnd*uStreak);float a=smoothstep(1.,.7,f.z)*smoothstep(.04,.12,f.z);" +
    "vCol=vec4(tint(aInfo.y),(1.-aEnd)*a*clamp(uStreak*9.,0.,.75));gl_Position=vec4(f.xy,0.,1.);}";
  var FLAT_FS = "precision mediump float;varying vec4 vCol;void main(){gl_FragColor=vec4(vCol.rgb*vCol.a,1.);}";
  var METEOR_VS = "attribute vec3 a;varying vec4 vCol;void main(){vCol=vec4(.86,.93,1.,a.z);gl_Position=vec4(a.xy,0.,1.);}";

  // ================================================================ engine
  function Engine(canvas, opt, report) {
    var still = opt.still, lite = opt.lite;
    var FAR = lite ? 600 : 2200;
    var NEAR = lite ? 260 : 900;
    var gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) throw new Error("no webgl");

    function program(vs, fs) {
      var p = gl.createProgram(), out = { id: p, u: {}, a: {} }, i, n, name;
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) {
        var sh = gl.createShader(s[0]);
        gl.shaderSource(sh, s[1]);
        gl.compileShader(sh);
        gl.attachShader(p, sh);
      });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link failed");
      for (i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        name = gl.getActiveUniform(p, i).name;
        out.u[name] = gl.getUniformLocation(p, name);
      }
      for (i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i < n; i++) {
        name = gl.getActiveAttrib(p, i).name;
        out.a[name] = gl.getAttribLocation(p, name);
      }
      return out;
    }
    function buffer(data) {
      var b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return b;
    }
    function attrib(loc, size, stride, offset) {
      if (loc === undefined) return;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, offset * 4);
    }

    function makeStars() {
      var pts = [], lines = [], rnd = Math.random, i;
      function warmth() { var t = rnd(); return t < 0.6 ? rnd() * 0.5 : 0.45 + rnd() * 0.55; }
      for (i = 0; i < FAR; i++) {
        var mag = Math.pow(rnd(), 5);
        pts.push(rnd() * 2 - 1, rnd() * 2 - 1, rnd(), 1.5 + mag * 4.2, warmth(), rnd() * 10, 0);
      }
      for (i = 0; i < (lite ? 5 : 13); i++) {
        pts.push(rnd() * 2 - 1, rnd() * 2 - 1, rnd(), 34 + rnd() * 46, warmth(), rnd() * 10, 2);
      }
      for (i = 0; i < NEAR; i++) {
        var s = [rnd() * 2 - 1, rnd() * 2 - 1, rnd(), 1.3 + rnd() * 1.5, warmth(), rnd() * 10, 1];
        pts.push.apply(pts, s);
        lines.push.apply(lines, s.concat(0));
        lines.push.apply(lines, s.concat(1));
      }
      buf.stars = buffer(pts);
      buf.starCount = pts.length / 7;
      buf.streaks = buffer(lines);
      buf.streakCount = lines.length / 8;
    }

    // -------------------------------------------------------------- state
    var W = 0, H = 0, dpr = 1, ratio = 1, dprCap = lite ? 1.25 : 1.5, nebulaTex, buf = {};
    var target = { x: 0, y: 0 }, cam = { x: 0, y: 0 }, ptr = { x: 0.5, y: 0.5 }, lens = 0, lensTarget = 0;
    var sy = opt.scroll, lastScroll = opt.scroll, scrollVel = 0;
    var travel = 0, speed = still ? 0 : 1.5;
    var meteors = [], nextMeteor = 3, time = 0, last = 0, running = false, raf = 0;

    function paintNebula() {
      var base = lite ? 512 : 900;
      var nw = W >= H ? base : Math.max(256, Math.round(base * W / H));
      var nh = W >= H ? Math.max(256, Math.round(base * H / W)) : base;
      if (nebulaTex) gl.deleteTexture(nebulaTex);
      nebulaTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, nebulaTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, nw, nh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, nebulaTex, 0);
      gl.viewport(0, 0, nw, nh);
      gl.disable(gl.BLEND);
      gl.useProgram(neb.id);
      gl.uniform2f(neb.u.uRes, nw, nh);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.quad);
      attrib(neb.a.a, 2, 2, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
    }

    function resize(w, h, force) {
      // Mobile browsers resize constantly as the address bar moves: ignore small height changes.
      if (!force && lite && w === W && Math.abs(h - H) < 140) return;
      var repaint = !W || Math.abs(w / h - W / H) > 0.25;
      W = w; H = h;
      dpr = Math.min(ratio, dprCap);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      if (repaint) paintNebula();
      if (still) draw(0.016);
    }

    function addMeteor(x, y, dir) {
      var ang = dir !== undefined ? dir : -0.35 - Math.random() * 0.6 - (Math.random() < 0.5 ? Math.PI * 0.62 : 0);
      var v = 1.0 + Math.random() * 0.9;
      meteors.push({ x: x, y: y, vx: Math.cos(ang) * v / (W / H), vy: Math.sin(ang) * v, age: 0, life: 0.8 + Math.random() * 0.5 });
    }

    function drawMeteors(dt) {
      var data = [];
      meteors = meteors.filter(function (m) { return m.age < m.life; });
      meteors.forEach(function (m) {
        m.age += dt; m.x += m.vx * dt; m.y += m.vy * dt;
        var k = Math.max(0, Math.sin(Math.PI * Math.min(1, m.age / m.life)));
        var len = 0.20 * k, tx = m.x - m.vx * len, ty = m.y - m.vy * len;
        // normal to the direction of travel, in square units, then back to clip space
        var aspect = W / H, sx = m.vx * aspect, sl = Math.hypot(sx, m.vy) || 1, hw = 2.4 / H;
        var nx = -m.vy / sl * hw / aspect, ny = sx / sl * hw;
        data.push(m.x + nx, m.y + ny, k, m.x - nx, m.y - ny, k, tx, ty, 0);
      });
      if (!data.length) return;
      gl.useProgram(meteorProg.id);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.meteor);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
      attrib(meteorProg.a.a, 3, 3, 0);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 3);
    }

    function setStarUniforms(p, streak, scroll) {
      gl.useProgram(p.id);
      gl.uniform1f(p.u.uTravel, travel);
      gl.uniform1f(p.u.uTime, time);
      gl.uniform1f(p.u.uAspect, W / H);
      gl.uniform1f(p.u.uDpr, dpr);
      gl.uniform1f(p.u.uLens, lens);
      gl.uniform1f(p.u.uScroll, scroll);
      gl.uniform1f(p.u.uStreak, streak);
      gl.uniform2f(p.u.uCam, cam.x, cam.y);
      gl.uniform2f(p.u.uMouse, ptr.x * 2 - 1, ptr.y * 2 - 1);
    }

    function draw(dt) {
      var scroll = sy / H;
      scrollVel += ((sy - lastScroll) / Math.max(dt, 0.008) - scrollVel) * Math.min(1, dt * 9);
      lastScroll = sy;

      var ease = 1 - Math.exp(-dt * 3.2);
      cam.x += (target.x - cam.x) * ease;
      cam.y += (target.y - cam.y) * ease;
      lens += (lensTarget - lens) * (1 - Math.exp(-dt * 4));

      var warp = Math.max(-1, Math.min(1, scrollVel / 5200));
      var cruise = still ? 0 : 0.011;
      speed += (cruise + warp * 0.42 - speed) * (1 - Math.exp(-dt * 2.6));
      travel += speed * dt;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.BLEND);
      gl.useProgram(sky.id);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, nebulaTex);
      gl.uniform1i(sky.u.uTex, 0);
      gl.uniform2f(sky.u.uRes, canvas.width, canvas.height);
      gl.uniform2f(sky.u.uOff, cam.x * 0.022 + Math.sin(time * 0.03) * 0.012, cam.y * 0.022 - Math.min(scroll, 7) * 0.008 + 0.02);
      gl.uniform2f(sky.u.uMouse, ptr.x, ptr.y);
      gl.uniform1f(sky.u.uDim, 1 - 0.48 * Math.min(1, scroll / 0.9));
      gl.uniform1f(sky.u.uLens, lens);
      gl.uniform1f(sky.u.uSeed, (time * 7) % 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.quad);
      attrib(sky.a.a, 2, 2, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      var streak = Math.min(0.5, Math.max(0, Math.abs(speed) - 0.02) * 0.32);

      if (streak > 0.003) {
        setStarUniforms(streaks, streak, scroll);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf.streaks);
        attrib(streaks.a.aPos, 3, 8, 0);
        attrib(streaks.a.aInfo, 4, 8, 3);
        attrib(streaks.a.aEnd, 1, 8, 7);
        gl.drawArrays(gl.LINES, 0, buf.streakCount);
        gl.disableVertexAttribArray(streaks.a.aEnd);
      }
      setStarUniforms(stars, streak, scroll);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.stars);
      attrib(stars.a.aPos, 3, 7, 0);
      attrib(stars.a.aInfo, 4, 7, 3);
      gl.drawArrays(gl.POINTS, 0, buf.starCount);

      nextMeteor -= dt;
      if (nextMeteor < 0 && !still) {
        addMeteor(Math.random() * 1.8 - 0.9, 0.35 + Math.random() * 0.6);
        nextMeteor = 3.5 + Math.random() * 5;
      }
      drawMeteors(dt);
    }

    // ---------------------------------------------------------------- loop, with a quality governor
    var slow = 0, frames = 0, every = lite ? 2 : 1, tick = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      tick++;
      if (tick % every) return;
      var dt = Math.max(0.001, Math.min(0.1, (now - last) / 1000));
      last = now;
      time += dt;
      draw(dt);
      frames++;
      if (dt > 0.034 * every) slow++;
      if (frames >= 90) {
        if (slow > 45) {
          if (dprCap > 1) { dprCap = 1; resize(W, H, true); }
          else if (every < 3) every++;
        }
        frames = slow = 0;
      }
    }

    var neb = program(QUAD_VS, NEBULA_FS);
    var sky = program(QUAD_VS, SKY_FS);
    var stars = program(STAR_VS, STAR_FS);
    var streaks = program(STREAK_VS, FLAT_FS);
    var meteorProg = program(METEOR_VS, FLAT_FS);
    buf.quad = buffer([-1, -1, 3, -1, -1, 3]);
    buf.meteor = gl.createBuffer();
    makeStars();
    canvas.addEventListener("webglcontextlost", function () { api.play(false); report("lost"); });

    var api = {
      size: function (w, h, r) { ratio = r; resize(w, h); },
      scroll: function (y) { sy = y; if (still) draw(0.016); },
      pointer: function (x, y, isMouse) {
        target.x = x * 2 - 1;
        target.y = y * 2 - 1;
        ptr.x = x;
        ptr.y = y;
        lensTarget = isMouse ? 1 : 0;
      },
      tilt: function (x, y) { target.x = x; target.y = y; },
      leave: function () { lensTarget = 0; target.x = target.y = 0; },
      burst: function (x, y) { for (var i = 0; i < 5; i++) addMeteor(x * 2 - 1, y * 2 - 1, Math.random() * Math.PI * 2); },
      play: function (on) {
        if (still || on === running) return;
        running = on;
        last = performance.now();
        if (on) raf = requestAnimationFrame(frame);
        else cancelAnimationFrame(raf);
      }
    };
    api.size(opt.w, opt.h, opt.ratio);
    draw(0.016);
    report("ready");
    api.play(true);
    return api;
  }

  // ================================================================ worker side
  if (typeof document === "undefined") {
    var engine;
    self.onmessage = function (e) {
      var m = e.data;
      if (m.canvas) {
        try { engine = Engine(m.canvas, m, function (s) { self.postMessage(s); }); } catch (err) { self.postMessage("failed"); }
      } else if (engine) {
        engine[m[0]].apply(null, m.slice(1));
      }
    };
    return;
  }

  // ================================================================ page side
  var canvas = document.getElementById("space");
  var src = document.currentScript.src;
  if (!canvas) return;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var lite = window.matchMedia("(max-width: 768px), (hover: none) and (pointer: coarse)").matches;

  function onReport(s) {
    if (s === "failed") canvas.remove(); // the CSS gradient behind the canvas is the fallback
    else canvas.classList.toggle("ready", s === "ready");
  }

  function start() {
    var opt = { still: still, lite: lite, w: window.innerWidth, h: window.innerHeight, ratio: window.devicePixelRatio || 1, scroll: window.scrollY };
    var send, worker, direct;
    if (canvas.transferControlToOffscreen && window.Worker) {
      try { worker = new Worker(src); } catch (err) { worker = null; }
    }
    if (worker) {
      worker.onmessage = function (e) { onReport(e.data); };
      worker.onerror = function () { onReport("failed"); };
      opt.canvas = canvas.transferControlToOffscreen();
      worker.postMessage(opt, [opt.canvas]);
      send = function () { worker.postMessage(Array.prototype.slice.call(arguments)); };
    } else {
      try { direct = Engine(canvas, opt, onReport); } catch (err) { onReport("failed"); return; }
      send = function (name) { direct[name].apply(null, Array.prototype.slice.call(arguments, 1)); };
    }

    var timer;
    window.addEventListener("resize", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { send("size", window.innerWidth, window.innerHeight, window.devicePixelRatio || 1); }, 120);
    });
    window.addEventListener("scroll", function () { send("scroll", window.scrollY); }, { passive: true });
    if (still) return;

    var at = function (e) { return [e.clientX / window.innerWidth, 1 - e.clientY / window.innerHeight]; };
    window.addEventListener("pointermove", function (e) {
      var p = at(e);
      send("pointer", p[0], p[1], e.pointerType === "mouse");
    }, { passive: true });
    document.documentElement.addEventListener("mouseleave", function () { send("leave"); });
    document.addEventListener("pointerdown", function (e) {
      if (e.target.closest("a, button, .card, .stage, p, h1, h2, h3, li")) return;
      var p = at(e);
      send("burst", p[0], p[1]);
    });
    if (lite && "DeviceOrientationEvent" in window) {
      window.addEventListener("deviceorientation", function (e) {
        if (e.gamma === null) return;
        send("tilt", Math.max(-1, Math.min(1, e.gamma / 30)), Math.max(-1, Math.min(1, (45 - e.beta) / 40)));
      });
    }
    document.addEventListener("visibilitychange", function () { send("play", !document.hidden); });
  }

  function whenIdle() {
    if ("requestIdleCallback" in window) window.requestIdleCallback(start, { timeout: 1200 });
    else setTimeout(start, 200);
  }
  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle);
})();
