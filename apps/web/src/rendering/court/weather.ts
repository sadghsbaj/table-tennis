import {
  Fog,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type DirectionalLight,
  type Scene,
} from "three";

import { randomSource } from "./hall";
import { createLake, reflectionLayer, type Lake } from "./lake";
import { createValley } from "./valley";

const skies = {
  Sunny: {
    sky: 0xffffff,
    mist: 0xc2ecfc,
    distance: 84,
    sun: 0xfff3d9,
    power: 2.84,
    fill: 0xe5f2ff,
    ambient: 1.98,
    shadow: 0.93,
    blur: 2.5,
  },
  Cloudy: {
    sky: 0xd9e8ef,
    mist: 0xc8d7e1,
    distance: 63,
    sun: 0xe3f1ff,
    power: 1.27,
    fill: 0xf4f8ff,
    ambient: 2.3,
    shadow: 0.61,
    blur: 5,
  },
  Rain: {
    sky: 0x9caecd,
    mist: 0x90abc0,
    distance: 41,
    sun: 0xb4dcff,
    power: 1.15,
    fill: 0xc8dcf4,
    ambient: 2.23,
    shadow: 0.49,
    blur: 6,
  },
  Snow: {
    sky: 0xf3fcff,
    mist: 0xf2f9ff,
    distance: 48,
    sun: 0xf3faff,
    power: 1.65,
    fill: 0xe6f4ff,
    ambient: 2.44,
    shadow: 0.58,
    blur: 5,
  },
};

export type Weather = keyof typeof skies;

interface WeatherEffect {
  change(weather: Weather): void;
  advance(seconds: number): void;
}

// A single draw outside the hall. Each seed falls in world space, then
// the camera-facing quad stretches into a streak or a soft snowflake.
function precipitation(scene: Scene): WeatherEffect {
  const count = 4200;
  const seeds = new Float32Array(count * 3);
  const random = randomSource(49);
  for (let i = 0; i < count; i++) {
    const angle = random() * 2 * Math.PI;
    const r = 7.1 + random() * 11;
    seeds.set([Math.cos(angle) * r, random() * 9, Math.sin(angle) * r], i * 3);
  }
  const time = { value: 0 };
  const snow = { value: false };
  const material = new ShaderMaterial({
    uniforms: { time, snow },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 origin;
      uniform float time;
      uniform bool snow;
      varying vec2 quad;
      varying float opacity;
      void main(){
        vec3 p=origin;
        float seed=fract(dot(p.xz,vec2(2.31,5.17)));
        float age=time*(snow?0.79:7.7)*(1.0+seed*0.42);
        p.y=mod(p.y-age,9.0)-1.5;
        p.x+=snow?0.39*sin(age+seed*6.28):0.115*(3.0-p.y);
        vec4 v=modelViewMatrix*vec4(p,1.0);
        vec2 size=snow?vec2(0.048):vec2(0.012,0.28);
        v.xy+=position.xy*size;
        if(!snow) v.x-=position.y*0.032*viewMatrix[0].x;
        quad=uv-0.5;
        opacity=(snow?0.92:0.48)*(1.0-smoothstep(12.0,22.0,-v.z));
        gl_Position=projectionMatrix*v;
      }
    `,
    fragmentShader: `
      varying vec2 quad;
      varying float opacity;
      void main(){
        gl_FragColor=vec4(0.92,0.98,1.0,opacity*(1.0-smoothstep(0.18,0.5,length(quad))));
        #include <colorspace_fragment>
      }
    `,
  });
  const shape = new InstancedBufferGeometry();
  const quad = new PlaneGeometry();
  shape.setIndex(quad.index);
  shape.setAttribute("position", quad.getAttribute("position"));
  shape.setAttribute("uv", quad.getAttribute("uv"));
  shape.setAttribute("origin", new InstancedBufferAttribute(seeds, 3));
  shape.instanceCount = count;
  const drops = new Mesh(shape, material);
  // The shader moves the entire ring beyond the unit quad's bounds.
  drops.frustumCulled = false;
  scene.add(drops);
  return {
    change(weather) {
      snow.value = weather === "Snow";
      drops.visible = snow.value || weather === "Rain";
    },
    advance(seconds) {
      if (drops.visible)
        time.value += seconds;
    },
  };
}

export interface Environment extends WeatherEffect {
  reflect: Lake["reflect"];
}

export function createEnvironment(scene: Scene, sun: DirectionalLight): Environment {
  const ambient = new HemisphereLight(0xffffff, 0xffdebc);
  scene.add(ambient);
  ambient.layers.enable(reflectionLayer);
  sun.layers.enable(reflectionLayer);
  // Depth-test the distant scenery against the opaque court first.
  const outside = new Group();
  outside.renderOrder = 1;
  scene.add(outside);
  const valley = createValley(outside);
  const lake = createLake(scene, outside);
  const weather = precipitation(scene);
  const fog = new Fog(0xffffff, 7, 84);
  scene.fog = fog;
  sun.position.set(-12, 7.3, 0.34);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, far: 25 });
  sun.shadow.camera.updateProjectionMatrix();
  return {
    change(mode) {
      const light = skies[mode];
      sun.color.setHex(light.sun);
      sun.intensity = light.power;
      sun.shadow.intensity = light.shadow;
      sun.shadow.radius = light.blur;
      ambient.color.setHex(light.fill);
      ambient.intensity = light.ambient;
      fog.color.setHex(light.mist);
      fog.far = light.distance;
      lake.change(light.sky, mode === "Snow");
      valley(light.sky, mode === "Snow");
      weather.change(mode);
    },
    reflect: lake.reflect,
    advance(seconds) {
      lake.advance(seconds);
      weather.advance(seconds);
    },
  };
}
