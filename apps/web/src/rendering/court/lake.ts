import {
  Color,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  ShaderMaterial,
  WebGLRenderTarget,
  type Group,
  type Scene,
  type WebGLRenderer,
} from "three";

export const water = -1.12;
export const reflectionLayer = 1;

type ReflectionRenderer = Pick<WebGLRenderer, "getRenderTarget" | "setRenderTarget" | "render">
& {
  shadowMap: { needsUpdate: boolean };
};

export interface Lake {
  change(tint: number, snow: boolean): void;
  advance(seconds: number): void;
  reflect(renderer: ReflectionRenderer, camera: PerspectiveCamera): void;
}

// Reflect the landscape, leaving the indoor scene and precipitation out of the pass.
// Flipping camera-local Y as well as world Y preserves triangle winding.
export function createLake(scene: Scene, outside: Group): Lake {
  const target = new WebGLRenderTarget(640, 384);
  const mirror = new PerspectiveCamera();
  mirror.matrixAutoUpdate = false;
  mirror.layers.set(reflectionLayer);
  const flip = new Matrix4().makeScale(1, -1, 1);
  const plane = flip.clone().setPosition(0, 2 * water, 0);
  const previous = new Matrix4();
  const projection = new Matrix4();
  const time = { value: 0 };
  const tint = { value: new Color() };
  const ice = { value: false };
  let dirty = true;

  const material = new ShaderMaterial({
    uniforms: {
      time,
      tint,
      ice,
      reflection: { value: target.texture },
      projection: { value: projection },
    },
    vertexShader: `
      uniform mat4 projection;
      varying vec4 reflected;
      varying vec3 world;
      void main(){
        vec4 p = modelMatrix * vec4(position,1.0);
        world = p.xyz;
        reflected = projection * p;
        gl_Position = projectionMatrix * viewMatrix * p;
      }
    `,
    fragmentShader: `
      uniform sampler2D reflection;
      uniform vec3 tint;
      uniform bool ice;
      uniform float time;
      varying vec4 reflected;
      varying vec3 world;

      float hash(vec2 p){
        vec3 q = fract(p.xyx * vec3(0.1031,0.1030,0.0973));
        q += dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i = floor(p);
        vec2 s = fract(p);
        s = s*s*(3.0-2.0*s);
        return mix(mix(hash(i),hash(i+vec2(1,0)),s.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.0),s.x),s.y);
      }
      void main(){
        vec2 p = world.xz;
        float t = time*0.23;
        float swell = noise(p*0.72+vec2(t,-t));
        vec2 wind = mat2(0.82,0.57,-0.57,0.82)*p;
        float ripples = noise(wind*vec2(2.5,8.0)+vec2(t,2.0*t)+swell);
        float fine = noise(wind.yx*vec2(4.0,12.0)-t+2.0*ripples);
        float chop = mix(ripples,fine,0.34)-0.5;
        float detail = 1.0-smoothstep(0.12,0.66,length(fwidth(p)));
        chop *= 0.45+detail*0.55;
        vec2 uv = 0.5+0.5*reflected.xy/reflected.w;
        uv += vec2(chop*0.012, (chop+0.30*(swell-0.5))*0.039);
        vec3 image = texture2D(reflection,uv).rgb;
        float bank = smoothstep(13.0,30.0,length(p)+swell);
        float fresnel = max(0.0,1.0-normalize(cameraPosition-world).y);
        vec3 pool = mix(vec3(0.038,0.47,0.46),vec3(0.018,0.24,0.33),bank);
        pool *= 0.85+0.22*swell+0.25*chop;
        vec3 color = mix(pool*tint, image, 0.14+0.49*pow(fresnel,4.0));
        float glint = smoothstep(0.73,0.95,0.7*ripples+0.3*fine);
        color += glint*(0.06+0.74*detail)*vec3(0.24,0.34,0.36)*tint;
        if(ice) color=mix(color,vec3(0.58,0.76,0.85),0.72+0.1*swell);
        gl_FragColor=vec4(color,1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const lake = new Mesh(new PlaneGeometry(76, 76), material);
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = water;
  lake.renderOrder = 1;
  material.addEventListener("dispose", () => target.dispose());
  outside.add(lake);

  return {
    change(sky, snow) {
      tint.value.setHex(sky);
      ice.value = snow;
      dirty = true;
    },
    advance(seconds) {
      if (!ice.value)
        time.value += seconds;
    },
    reflect(renderer, camera) {
      camera.updateMatrixWorld();
      if (
        !dirty &&
        !renderer.shadowMap.needsUpdate &&
        previous.equals(camera.matrixWorld) &&
        mirror.projectionMatrix.equals(camera.projectionMatrix)
      )
        return;
      dirty = true;
      previous.copy(camera.matrixWorld);
      mirror.matrix.multiplyMatrices(plane, previous).multiply(flip);
      mirror.updateMatrixWorld(true);
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      projection.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
      const oldTarget = renderer.getRenderTarget();
      const shadows = renderer.shadowMap.needsUpdate;
      renderer.shadowMap.needsUpdate = false;
      try {
        renderer.setRenderTarget(target);
        renderer.render(scene, mirror);
        dirty = false;
      } finally {
        renderer.setRenderTarget(oldTarget);
        renderer.shadowMap.needsUpdate = shadows;
      }
    },
  };
}
