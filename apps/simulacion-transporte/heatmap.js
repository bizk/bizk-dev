import * as T from "three";
import city from "./caba.json";
import { stops, profile } from "./flows.js";

export function createHeatmap(scene, walkers, invalidate) {
  // Clip the overlay with the CABA outline once. Only a 64 KiB density
  // texture changes on subsequent frames, independent of camera zoom.
  const boundary = new T.Shape(
    city.border.map(([x, z]) => new T.Vector2(x, -z)),
  );
  const geometry = new T.ShapeGeometry(boundary);
  const texture = new T.DataTexture(
    new Uint8Array(256 * 256),
    256,
    256,
    T.RedFormat,
  );
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.generateMipmaps = false;
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { density: { value: texture } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 cell;
      void main(){
        cell=(vec2(position.x,-position.y)+vec2(144.,108.))/256.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `varying vec2 cell;
      uniform sampler2D density;
      void main(){
        float a=texture2D(density,cell).r;
        vec3 rgb=vec3((a-.29)*640.,255.-max(0.,a-.62)*570.,max(20.,255.-a*350.));
        gl_FragColor=vec4(clamp(rgb/255.,0.,1.),min(245.,410.*a)*(.82/255.));
        #include <colorspace_fragment>
      }`,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.08;
  mesh.renderOrder = 2;
  mesh.visible = false;
  scene.add(mesh);
  const worker = new Worker(new URL("./heatmap-worker.js", import.meta.url), {
    type: "module",
  });
  // Share each street once, excluding buildings unrelated to these walks.
  const paths = new Map();
  const people = walkers.map(
    ({ r, duration, offset, threshold, first, last, approach }) => {
      if (!paths.has(r))
        paths.set(r, { central: r.central, points: r.points, ends: r.ends });
      return {
        r: paths.get(r),
        m: 3,
        duration,
        offset,
        threshold,
        first,
        last,
        approach,
      };
    },
  );
  worker.postMessage({ people, stops, profile });
  let latest = -1,
    shown = -1,
    spare = new Uint8Array(256 * 256);
  function update(minute) {
    latest = minute;
    if (!mesh.visible || minute === shown || !spare) return;
    worker.postMessage({ minute, pixels: spare }, [spare.buffer]);
    spare = null;
  }
  worker.onmessage = ({ data: { minute, pixels } }) => {
    // Never build a queue while scrubbing or playing at 60×.
    if (minute === latest && mesh.visible) {
      spare = texture.image.data;
      texture.image.data = pixels;
      texture.needsUpdate = true;
      shown = minute;
      invalidate();
    } else {
      spare = pixels;
      update(latest);
    }
  };
  return { mesh, update };
}
