import * as T from "three";
import { field } from "./field.js";

export function createFlow(scene) {
  const rows = 17,
    cols = 9,
    length = 301,
    total = rows * cols * length;
  const geometry = new T.BufferGeometry();
  const positions = new Float32Array(total * 3),
    change = new Float32Array(total),
    phase = new Float32Array(total),
    indices = [];
  for (let i = 0; i < total; i++) if (i % length) indices.push(i - 1, i);
  geometry.setIndex(indices);
  for (const [key, array, n] of [
    ["position", positions, 3],
    ["deviation", change, 1],
    ["phase", phase, 1],
  ])
    geometry.setAttribute(key, new T.BufferAttribute(array, n));
  const uniforms = {
    time: { value: 0 },
    lines: { value: 1 },
    fluid: { value: 0 },
    dots: { value: 1 },
  };
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,

    vertexShader: `
 attribute float deviation,phase;
 varying float v,offset,fade;
 void main(){
 v=deviation;offset=phase;
 vec4 p=modelViewMatrix*vec4(position,1.);
 fade=(1.-smoothstep(6.,10.,length(position)))*mix(.115,1.,smoothstep(-1.35,-.12,-p.z-length(cameraPosition)));
 gl_Position=projectionMatrix*p;
 }`,
    fragmentShader: `
 uniform float time,lines,dots,fluid;
 varying float v,offset,fade;
 void main(){
 vec3 color=mix(vec3(.12,.43,.77),vec3(0.,.68,.62),smoothstep(.015,.18,v));
 color=mix(color,vec3(1.,.55,.035),smoothstep(.18,.45,v));
 color=mix(color,vec3(.88,.05,.21),smoothstep(.45,.85,v));
 float pulse=fract(offset-time);
 float alpha=lines*(.26+.49*smoothstep(.015,.32,v))+dots*pow(pulse,10.)*.84;
 if(fluid>.5)alpha=.47+.36*smoothstep(.015,.32,v)+.22*sin(6.283*pulse);
 gl_FragColor=vec4(color,alpha*fade);
 }`,
  });
  const stream = new T.LineSegments(geometry, mat);
  stream.frustumCulled = false;
  scene.add(stream);
  const dir = new T.Vector3(),
    right = dir.clone(),
    up = dir.clone(),
    p = dir.clone(),
    v = dir.clone(),
    half = dir.clone();
  let grid;
  function trace(angle, elevation, directionOnly) {
    const a = (-angle * Math.PI) / 180,
      e = (elevation * Math.PI) / 180;
    dir.set(Math.sin(a) * Math.cos(e), -Math.sin(e), Math.cos(a) * Math.cos(e));
    uniforms.fluid.value = Number(directionOnly);
    right.set(Math.cos(a), 0, -Math.sin(a));
    up.crossVectors(dir, right);
    if (!directionOnly) {
      grid.orient(dir);
      integrate(grid.sample);
    }
    return dir;
  }
  // Both solvers use the same inlet, integration step and velocity scale.
  function integrate(sample) {
    let i = 0;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        p.copy(dir)
          .multiplyScalar(-10)
          .addScaledVector(up, (r - 8) * 0.23 + 0.023 * Math.sin(c * 17))
          .addScaledVector(right, (c - 4) * 0.44);
        let t = Math.sin(17 * r + 7 * c) * 4;
        for (let j = 0; j < length; j++, i++) {
          sample(p, dir, v);
          half.copy(p).addScaledVector(v, 0.035 / Math.max(v.length(), 0.05));
          sample(half, dir, v);
          const m = v.length();
          p.toArray(positions, i * 3);
          change[i] = v.distanceTo(dir);
          phase[i] = t;
          t += 0.0294 / Math.max(0.2, m);
          if (m > 0.05) p.addScaledVector(v, 0.07 / m);
        }
      }
    for (const attr of Object.values(geometry.attributes))
      attr.needsUpdate = true;
  }
  return {
    integrate,
    setModel(object) {
      grid = field(object);
    },
    trace,
    uniforms,
    stream,
  };
}
