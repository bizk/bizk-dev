import * as T from "three";

// Cache the static city separately so moving subjects can read its depth
// without redrawing every building on every simulation tick.
export function focusRange(distance) {
  // Leave room for a skyline even when the orbit target is a few metres away.
  return [Math.hypot(distance * 1.06, 5.5), Math.hypot(distance * 1.89, 24)];
}
export function cityDepth(renderer, scene, camera) {
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  });
  const preview = target.clone();
  let lastSurface = target;
  const size = new T.Vector2(),
    previous = new T.Matrix4();
  const clear = new T.Color().setRGB(12 / 255, 17 / 255, 23 / 255);
  const uniforms = {
    cityColor: { value: target.texture },
    cityDepth: { value: target.depthTexture },
    pixels: { value: size },
    band: { value: new T.Vector2() },
    slope: { value: new T.Vector3() },
    planes: { value: new T.Vector2(camera.near, camera.far) },
  };
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 tex;
   void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 tex;
   uniform sampler2D cityColor,cityDepth;
   uniform vec2 pixels,band,planes;
   uniform vec3 slope;
   void main(){
     float raw=texture2D(cityDepth,tex).r;
     float rayDown=slope.y-(2.*tex.y-1.)*slope.z;
     float ground=slope.x/max(.00001,rayDown);
     float depth=raw<1.?planes.x*planes.y/(planes.y-raw*(planes.y-planes.x)):ground;
     float farMix=smoothstep(band.x,band.y,depth);
     vec3 c=texture2D(cityColor,tex).rgb;
     if(farMix>.005){
       vec2 offset=vec2(1.05)*farMix/pixels;
       vec2 other=vec2(offset.x,-offset.y);
       c=(c*4.+texture2D(cityColor,tex+offset).rgb+texture2D(cityColor,tex-offset).rgb+
         texture2D(cityColor,tex+other).rgb+texture2D(cityColor,tex-other).rgb)*.125;
       c=mix(c,vec3(.05,.075,.1),farMix*.16);
     }
     // Far terrain and the sky approach the same color at the horizon.
     float lowAngle=1.-smoothstep(.28,.88,slope.y);
     vec3 haze=vec3(.10,.16,.22);
     float mist=smoothstep(band.x*.9,band.y*1.22,depth);
     c=mix(c,haze,lowAngle*mist*.85);
     if(raw>=1. && rayDown<=0.){
       vec3 sky=mix(haze,vec3(.04,.06,.08),smoothstep(0.,.26,-rayDown));
       c=mix(c,sky,lowAngle*smoothstep(0.,.015,-rayDown));
     }
     // Mantener las calles y los edificios en tonos de acero.
     float luma=dot(c,vec3(.21,.72,.07));
     vec3 steel=vec3(.7,.95,1.19)*luma;
     c=mix(c,steel,.57*smoothstep(.065,.18,luma)*(1.-smoothstep(.0,.08,c.g-c.b)));
     gl_FragColor=vec4(c,1.);
   }`,
    }),
  );
  quad.frustumCulled = false;
  quad.renderOrder = -100;
  quad.layers.set(2);
  // La composición estática se reutiliza entre cuadros de la simulación.
  const composite = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const copy = new T.Mesh(
    quad.geometry,
    new T.ShaderMaterial({
      uniforms: { source: { value: composite.texture } },
      vertexShader: quad.material.vertexShader,
      fragmentShader:
        "varying vec2 tex;uniform sampler2D source;void main(){gl_FragColor=texture2D(source,tex);}",
      depthTest: false,
      depthWrite: false,
    }),
  );
  copy.renderOrder = -100;
  copy.frustumCulled = false;
  scene.add(quad, copy);
  let cached = false;
  function cache(root) {
    root.traverse((o) => {
      if (o.material) o.layers.set(2);
    });
  }
  function invalidate() {
    cached = false;
  }
  const markerScale = { value: 1 };
  const materials = new Set();
  function shade(root) {
    root.traverse((object) => {
      const mat = object.material;
      if (!mat || materials.has(mat)) return;
      materials.add(mat);
      mat.depthTest = false;
      mat.customProgramCacheKey = () =>
        [
          object.layers.mask,
          object.geometry.type,
          !!object.userData.station,
        ].join("_");
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        if (object.layers.isEnabled(2))
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <colorspace_fragment>",
            "gl_FragColor=sRGBTransferOETF(gl_FragColor);",
          );
        if (object.isInstancedMesh && object.userData.station) {
          shader.uniforms.markerScale = markerScale;
          shader.vertexShader =
            "uniform float markerScale;\n" +
            shader.vertexShader.replace(
              "#include <begin_vertex>",
              "#include <begin_vertex>\ntransformed*=markerScale;",
            );
        }
        if (object.geometry.type === "TubeGeometry") {
          shader.uniforms.markerScale = markerScale;
          shader.uniforms.radius = { value: object.geometry.parameters.radius };
          shader.vertexShader =
            "uniform float markerScale,radius;\n" +
            shader.vertexShader.replace(
              "#include <begin_vertex>",
              "#include <begin_vertex>\ntransformed+=normal*radius*(markerScale-1.);",
            );
        }
        shader.fragmentShader =
          "uniform sampler2D cityDepth; uniform vec2 pixels,band;\n" +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `
       float surface=texture2D(cityDepth,gl_FragCoord.xy/pixels).r;
       float hidden=step(surface+0.00000035,gl_FragCoord.z);
       float fade=smoothstep(band.x,band.y,1./gl_FragCoord.w);
       diffuseColor.a*=mix(1.,.15,hidden)*(1.-fade);
       #include <opaque_fragment>`,
          );
      };
    });
  }
  const forward = new T.Vector3();
  function clipTarget(buffer, clip) {
    const { width, height } = buffer;
    // Margen para el muestreo del desenfoque cerca de los bordes.
    buffer.scissorTest = true;
    buffer.scissor.set(
      Math.floor(clip.x * width) - 4,
      Math.floor(clip.y * height) - 4,
      Math.ceil(clip.z * width) + 8,
      Math.ceil(clip.w * height) + 8,
    );
  }
  function render(view, distance, lowResolution, clip) {
    renderer.getDrawingBufferSize(size);
    const surface = lowResolution ? preview : target;
    const width = Math.round(size.x * (lowResolution ? 0.68 : 1)),
      height = Math.round(size.y * (lowResolution ? 0.68 : 1));
    if (
      lastSurface !== surface ||
      surface.width !== width ||
      surface.height !== height ||
      !previous.equals(view)
    ) {
      markerScale.value = T.MathUtils.clamp(distance / 32, 1, 4);
      cached = false;
      previous.copy(view);
      lastSurface = surface;
      surface.setSize(width, height);
      uniforms.cityColor.value = surface.texture;
      uniforms.cityDepth.value = surface.depthTexture;
      const down = -camera.getWorldDirection(forward).y;
      uniforms.slope.value.set(
        camera.position.y,
        down,
        Math.sqrt(Math.max(0, 1 - down * down)) /
          camera.projectionMatrix.elements[5],
      );
      uniforms.band.value.set(...focusRange(distance));
      camera.layers.set(1);
      scene.background = clear;
      clipTarget(surface, clip);
      renderer.setRenderTarget(surface);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      camera.layers.set(0);
      scene.background = null;
    }
    if (!cached) {
      composite.setSize(size.x, size.y);
      camera.layers.set(2);
      clipTarget(composite, clip);
      renderer.setRenderTarget(composite);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      camera.layers.set(0);
      cached = true;
    }
    renderer.render(scene, camera);
  }
  return { shade, render, cache, invalidate };
}
