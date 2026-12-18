import * as T from "three";

// Direct normal momentum estimate. One orthographic depth pass from
// upstream excludes surfaces in the wind shadow, even on imported meshes.
export const dynamicPressure = (kmh) => 0.5 * 1.225 * (kmh / 3.6) ** 2;
export function createImpact(renderer, scene) {
  const resolution = 1024;
  const target = new T.WebGLRenderTarget(resolution, resolution, {
    depthTexture: new T.DepthTexture(resolution, resolution),
  });
  const camera = new T.OrthographicCamera(-3.3, 3.3, 3.3, -3.3, 0.1, 9);
  camera.layers.set(1);
  const depth = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    colorWrite: false,
  });
  const uniforms = {
    depthMap: { value: target.depthTexture },
    projection: { value: new T.Matrix4() },
    wind: { value: new T.Vector3() },
    strength: { value: 1 },
    heat: { value: true },
  };
  const surface = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    vertexShader: `
 varying vec3 worldNormal,projected,eye;
 varying float ao;
 attribute float cavity;
 uniform mat4 projection;
 void main(){
 worldNormal=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
 vec4 point=modelMatrix*vec4(position,1.);
 ao=cavity;
 eye=cameraPosition-point.xyz;
 projected=(projection*point).xyz*.5+.5;
 gl_Position=projectionMatrix*viewMatrix*point;
 }`,
    fragmentShader: `
 varying vec3 worldNormal,projected,eye;
 varying float ao;
 uniform vec3 wind;
 uniform sampler2D depthMap;
 uniform float strength;
 uniform bool heat;
 vec3 palette(float t){
 vec3 c=mix(vec3(.13,.22,.55),vec3(.04,.61,.91),smoothstep(0.,.25,t));
 c=mix(c,vec3(.05,.79,.64),smoothstep(.25,.5,t));
 c=mix(c,vec3(1.,.83,.14),smoothstep(.5,.75,t));
 return mix(c,vec3(.91,.12,.055),smoothstep(.75,1.,t));
 }
 void main(){
 vec3 n=normalize(worldNormal)*(gl_FrontFacing?1.:-1.);
 float cosine=abs(dot(n,wind));
 float delta=projected.z-texture2D(depthMap,projected.xy).r;
 float exposed=1.-smoothstep(.001,.003,delta*cosine);
 float p=strength*cosine*cosine*exposed;
 float light=dot(n,normalize(vec3(-.45,.76,.48)));
 vec3 viewDir=normalize(eye);
 vec3 halfDir=normalize(viewDir+normalize(vec3(-.45,.76,.48)));
 float highlight=.15*pow(max(0.,dot(n,halfDir)),32.);
 float rim=pow(1.-abs(dot(n,viewDir)),3.)*.17;
 vec3 clay=vec3(.70,.765,.83)*(.64+.23*n.y+.32*max(0.,light));
 clay=(clay+highlight+rim)*mix(.18,1.,ao);
 vec3 impact=palette(p)*(.9+.12*light)*mix(.76,1.,ao);
 gl_FragColor=vec4(heat?impact:clay,1.);
 }`,
  });
  surface.defaultAttributeValues.cavity = [1];
  const edges = new T.LineBasicMaterial({
    color: 0x0a223f,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
  });
  function setup(object) {
    object.traverse((m) => {
      if (!m.isMesh) return;
      m.layers.enable(1);
      m.material = surface;
      if (!m.userData.wire) {
        const wire = new T.LineSegments(
          new T.WireframeGeometry(m.geometry),
          edges,
        );
        m.add(wire);
        m.userData.wire = true;
      }
    });
  }
  function project(dir) {
    uniforms.wind.value.copy(dir);
    camera.position.copy(dir).multiplyScalar(-4.5);
    camera.up.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.99) camera.up.set(0, 0, 1);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    uniforms.projection.value.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    scene.overrideMaterial = depth;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
  }
  return { setup, project, uniforms, edges };
}
