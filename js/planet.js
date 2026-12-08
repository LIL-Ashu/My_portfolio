/* Hero centrepiece: a ringed planet drawn in a fragment shader, with the tech stack in orbit.
   It leans toward the pointer and can be dragged to spin.
   Like space.js, this file also runs as a worker: the page moves the logos, the worker paints. */
(function () {
  "use strict";

  var SCALE = 2.2; // half the canvas is this many planet radii

  var VS = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
  var FS =
    "precision highp float;uniform vec2 uRes;uniform float uRot;uniform vec3 uN,uL;" +
    "float h1(float n){return fract(sin(n*127.1)*43758.5453);}" +
    "float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}" +
    "float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}" +
    "float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);" +
    "return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y)," +
    "mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}" +
    "float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+1.7;a*=.5;}return s;}" +
    // ring opacity by radius: fine grooves, one wide gap
    "float ring(float r){float t=(r-1.32)/.76;if(t<0.||t>1.)return 0.;" +
    "float g=.42+.38*n1(r*46.)+.20*n1(r*130.);" +
    "g*=smoothstep(0.,.10,t)*smoothstep(1.,.95,t);" +
    "g*=1.-.92*smoothstep(.018,.0,abs(t-.66)-.030);" +
    "return g*mix(.55,1.,smoothstep(.05,.4,t));}" +
    "void main(){vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.y*" + SCALE.toFixed(2) + ";float px=2.*" + SCALE.toFixed(2) + "/uRes.y;" +
    "float r2=dot(p,p),r=sqrt(r2);vec4 o=vec4(0.);" +
    "float lit2d=dot(p/max(r,.001),uL.xy);" +
    "if(r>1.){float g=exp(-(r-1.)*7.)*clamp(lit2d*.6+.35,0.,1.);o.rgb+=vec3(1.,.55,.26)*g*.34;}" +
    // ring sample at this pixel
    "float zr=-(uN.x*p.x+uN.y*p.y)/uN.z;vec3 q=vec3(p,zr);float rr=length(q);float d=ring(rr);vec3 rc=vec3(0.);" +
    "if(d>0.){float b=dot(q,uL);float sh=1.;if(b<0.){float m=sqrt(max(dot(q,q)-b*b,0.));sh=mix(.06,1.,smoothstep(.90,1.08,m));}" +
    "rc=mix(vec3(.78,.60,.44),vec3(1.,.90,.76),n1(rr*21.))*sh*.86;}" +
    "float zs=r2<1.?sqrt(1.-r2):0.;" +
    "bool front=r2>=1.||zr>zs;" +
    // planet
    "float edge=smoothstep(1.+px,1.-px,r);" +
    "if(edge>0.){float z=sqrt(max(1.-min(r2,1.),0.));vec3 n=vec3(p,z);" +
    "vec3 X=normalize(cross(uN,vec3(0.,0.,1.))),Z=cross(X,uN);" +
    "vec3 m=vec3(dot(n,X),dot(n,uN),dot(n,Z));float c=cos(uRot),s=sin(uRot);m.xz=mat2(c,-s,s,c)*m.xz;" +
    "float t=fbm(vec3(m.x*2.4,m.y*7.,m.z*2.4));float t2=fbm(vec3(m.x*5.,m.y*16.,m.z*5.)+t*2.);" +
    "float v=m.y*5.2+(t-.5)*1.1;" +
    "float b1=n1(v*2.1+20.),b2=n1(v*5.3+60.+t2*.6);" +
    "vec3 col=mix(vec3(.93,.76,.55),vec3(.67,.36,.18),smoothstep(.25,.75,b1));" +
    "col=mix(col,vec3(.40,.20,.12),smoothstep(.55,.95,b2)*.65);" +
    "col=mix(col,vec3(1.,.92,.80),smoothstep(.55,.9,t2)*.40);col*=.86+.28*fbm(vec3(m.x*13.,m.y*34.,m.z*13.)+t*3.);" +
    "vec2 sp=vec2(atan(m.x,m.z)-.4,m.y+.33)*vec2(1.,2.1);float st=length(sp);" +
    "col=mix(col,mix(vec3(.80,.34,.16),vec3(1.,.80,.60),.5+.5*sin(st*46.-t*7.)),smoothstep(.30,.14,st)*.75);" +
    "float dl=dot(n,uL);float lit=smoothstep(-.10,.95,dl);" +
    "col*=lit*mix(.62,1.12,pow(z,.6));" +
    "float tt=-dot(n,uN)/dot(uL,uN);if(tt>0.){col*=1.-.62*ring(length(n+uL*tt));}" +
    "col+=vec3(1.,.58,.30)*pow(1.-z,3.2)*smoothstep(-.15,.7,dl)*.85;" +
    "col+=vec3(.10,.17,.34)*pow(1.-z,4.)*.40;" +
    "o.rgb=mix(o.rgb,col,edge);o.a=edge;}" +
    // ring behind the planet only shows outside the disc; in front it covers it
    "if(d>0.&&front){o.rgb=rc*d+o.rgb*(1.-d);o.a=d+o.a*(1.-d);}" +
    "gl_FragColor=vec4(o.rgb,o.a);}";

  // Returns paint(frame), where frame is { px, rot, n: ring axis, l: light direction }
  function Painter(canvas) {
    var gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
    if (!gl) throw new Error("no webgl");
    var prog = gl.createProgram(), u = {};
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (s) {
      var sh = gl.createShader(s[0]);
      gl.shaderSource(sh, s[1]);
      gl.compileShader(sh);
      gl.attachShader(prog, sh);
    });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link failed");
    gl.useProgram(prog);
    ["uRes", "uRot", "uN", "uL"].forEach(function (n) { u[n] = gl.getUniformLocation(prog, n); });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.clearColor(0, 0, 0, 0);

    var quality = 1, last = 0, n = 0, slow = 0;
    return function paint(f) {
      var now = performance.now(), dt = now - last;
      last = now;
      if (dt < 250) { // ignore pauses
        n++;
        if (dt > f.budget) slow++;
        if (n >= 90) {
          if (slow > 45 && quality > 0.5) quality *= 0.75;
          n = slow = 0;
        }
      }
      var px = Math.max(1, Math.round(f.px * quality));
      if (canvas.width !== px) canvas.width = canvas.height = px;
      gl.viewport(0, 0, px, px);
      gl.uniform2f(u.uRes, px, px);
      gl.uniform1f(u.uRot, f.rot);
      gl.uniform3f(u.uN, f.n[0], f.n[1], f.n[2]);
      gl.uniform3f(u.uL, f.l[0], f.l[1], f.l[2]);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  // ================================================================ worker side
  if (typeof document === "undefined") {
    var paint, next = null;
    self.onmessage = function (e) {
      if (e.data.canvas) {
        try { paint = Painter(e.data.canvas); self.postMessage("ready"); } catch (err) { self.postMessage("failed"); }
      } else if (paint) {
        if (!next) requestAnimationFrame(function () { paint(next); next = null; }); // only the newest frame matters
        next = e.data;
      }
    };
    return;
  }

  // ================================================================ page side
  var stage = document.getElementById("stage");
  var canvas = document.getElementById("planet");
  var src = document.currentScript.src;
  if (!stage || !canvas) return;

  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var lite = window.matchMedia("(max-width: 768px), (hover: none) and (pointer: coarse)").matches;
  var every = lite ? 2 : 1; // phones draw at half rate
  var size = 0, px = 0, send = null;

  function resize() {
    size = stage.clientWidth;
    px = size * Math.min(window.devicePixelRatio || 1, lite ? 1.25 : 1.5);
  }

  var moons = Array.prototype.slice.call(stage.querySelectorAll(".moon")).map(function (el, i, all) {
    var lane = i % 2;
    var perLane = Math.ceil(all.length / 2);
    return { el: el, lane: lane, a: (Math.floor(i / 2) / perLane) * Math.PI * 2 + lane * 0.5 };
  });

  var rot = 0.6, spin = 0.10, orbit = 0, lean = { x: 0, y: 0 }, want = { x: 0, y: 0 };
  function draw(dt) {
    lean.x += (want.x - lean.x) * Math.min(1, dt * 3);
    lean.y += (want.y - lean.y) * Math.min(1, dt * 3);
    if (!drag) spin += (0.10 - spin) * Math.min(1, dt * 0.9);
    rot += spin * dt;
    orbit += spin * 1.7 * dt;

    var tilt = 0.36 + lean.y * 0.12, roll = 0.40 - lean.x * 0.12;
    var ct = Math.cos(tilt), st = Math.sin(tilt);
    var lx = 0.74 + lean.x * 0.25, ly = 0.46 + lean.y * 0.25, lz = 0.50, ll = Math.hypot(lx, ly, lz);
    send({ px: px, rot: rot, n: [-Math.sin(roll) * ct, Math.cos(roll) * ct, st], l: [lx / ll, ly / ll, lz / ll], budget: 34 * every });

    moons.forEach(function (m) {
      var R = size * (m.lane ? 0.47 : 0.40);
      var t = m.lane ? tilt + 0.16 : tilt;
      var ro = m.lane ? -roll * 0.55 : roll;
      var a = m.a + orbit * (m.lane ? -0.62 : 1);
      var x = Math.cos(a) * R, y = Math.sin(a) * R * Math.sin(t), z = Math.sin(a);
      // screen y points down, so a positive roll turns the orbit the same way as the ring
      var c = Math.cos(-ro), s = Math.sin(-ro);
      var sx = x * c - y * s, sy = x * s + y * c;
      var k = (z + 1) / 2;
      m.el.style.transform = "translate(-50%,-50%) translate3d(" + sx.toFixed(1) + "px," + sy.toFixed(1) + "px,0) scale(" + (0.68 + 0.36 * k).toFixed(3) + ")";
      m.el.style.zIndex = z > 0 ? 3 : 1;
      m.el.style.opacity = (0.5 + 0.5 * k).toFixed(2);
    });
  }

  // ---------------------------------------------------------------- loop
  var visible = true, running = false, raf = 0, last = 0, tick = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (++tick % every) return;
    draw(Math.max(0.001, Math.min(0.1, (now - last) / 1000)));
    last = now;
  }
  function play() {
    var should = visible && !document.hidden && !still;
    if (should && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!should) { running = false; cancelAnimationFrame(raf); }
  }

  // ---------------------------------------------------------------- input
  var drag = null;
  function bindInput() {
    window.addEventListener("pointermove", function (e) {
      if (drag) {
        var dx = e.clientX - drag.x;
        drag.x = e.clientX;
        spin = spin * 0.6 + (dx * 0.35) * 0.4;
        return;
      }
      if (e.pointerType !== "mouse") return;
      want.x = (e.clientX / window.innerWidth) * 2 - 1;
      want.y = 1 - (e.clientY / window.innerHeight) * 2;
    }, { passive: true });
    stage.addEventListener("pointerdown", function (e) { drag = { x: e.clientX }; stage.classList.add("dragging"); });
    ["pointerup", "pointercancel"].forEach(function (t) {
      window.addEventListener(t, function () { drag = null; stage.classList.remove("dragging"); });
    });
  }

  function launch() {
    resize();
    draw(0.016);
    stage.classList.add("ready");
    window.addEventListener("resize", function () { resize(); if (!running) draw(0.016); });
    if (still) return;
    bindInput();
    document.addEventListener("visibilitychange", play);
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; play(); }).observe(stage);
    play();
  }

  function start() {
    var worker;
    if (canvas.transferControlToOffscreen && window.Worker) {
      try { worker = new Worker(src); } catch (err) { worker = null; }
    }
    if (worker) {
      worker.onerror = function () { stage.remove(); };
      worker.onmessage = function (e) {
        if (e.data !== "ready") { stage.remove(); return; }
        send = function (f) { worker.postMessage(f); };
        launch();
      };
      var off = canvas.transferControlToOffscreen();
      worker.postMessage({ canvas: off }, [off]);
    } else {
      try { send = Painter(canvas); } catch (err) { stage.remove(); return; }
      launch();
    }
  }

  // On phones the planet sits below the fold: wait until it is nearly in view.
  function whenIdle() {
    var io = new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) return;
      io.disconnect();
      if ("requestIdleCallback" in window) window.requestIdleCallback(start, { timeout: 1200 });
      else setTimeout(start, 200);
    }, { rootMargin: "120px" });
    io.observe(stage);
  }
  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle);
})();
