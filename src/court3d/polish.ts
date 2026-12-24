import * as THREE from 'three';

// A polished floor. What stands on the court is drawn a second time from under it, small and soft, and laid faintly
// over the boards. The crowd is left out: it would cost a lot and hardly show.

/** Things that show in the floor are on this layer as well as the usual one. */
const shiny = 1;
export const reflects = (...items: THREE.Object3D[]) => items.forEach(item => item.traverse(part => part.layers.enable(shiny)));

/** Varnish shines where a lamp is mirrored in it, not evenly all over: an even shine is a haze that turns black paint grey. */
export function varnished(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular *= .22;\nreflectedLight.indirectSpecular *= .4;');
}

export class Polish {
  on = true;
  private readonly target = new THREE.WebGLRenderTarget(1024, 560, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private readonly under = new THREE.PerspectiveCamera();
  private readonly uniforms = { mirror: { value: this.target.texture }, onto: { value: new THREE.Matrix4() }, gloss: { value: 0 } };
  constructor() { this.under.layers.set(shiny); this.under.matrixAutoUpdate = false; }

  /** Adds the reflection to a floor's own material. */
  apply(material: THREE.MeshStandardMaterial) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 onto;\nvarying vec4 vMirror;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvMirror = onto * modelMatrix * vec4(transformed, 1.);');
      varnished(shader);
      // The other lamps would wash the shadows out. On the real thing they stay clear, so the boards take less light there.
      shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
        .replace('#include <opaque_fragment>', 'outgoingLight *= mix(.68, 1., getShadowMask());\n#include <opaque_fragment>').replace('#include <common>', '#include <common>\nuniform sampler2D mirror;\nuniform float gloss;\nvarying vec4 vMirror;')
        .replace('#include <opaque_fragment>', `
          if (gloss > 0.) {
            vec2 at = vMirror.xy / vMirror.w;
            float steep = 1. - abs(dot(normalize(vViewPosition), normal));
            // Boards are not glass: the picture is soft, and strongest when seen from low down.
            vec4 seen = texture2D(mirror, at, 1.) * .6 + texture2D(mirror, at, 2.8) * .4;
            float strength = gloss * mix(.13, .6, steep * steep * steep);
            outgoingLight = outgoingLight * (1. - seen.a * strength) + min(seen.rgb, vec3(1.5)) * strength;
          }
          #include <opaque_fragment>`);
    };
    return material;
  }

  /** Draw what the floor sees. Costs nothing when switched off or when the camera looks straight down. */
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, wanted: boolean) {
    this.uniforms.gloss.value = this.on && wanted ? 1 : 0;
    if (!this.on || !wanted) return;
    const { under } = this;
    camera.updateMatrixWorld();
    // The same camera, upside down below the floor. Its picture is a mirror image, so it is read back by place, not by pixel.
    under.position.copy(camera.position).setY(-camera.position.y);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    under.up.set(up.x, -up.y, up.z);
    under.lookAt(under.position.x + forward.x, under.position.y - forward.y, under.position.z + forward.z);
    under.updateMatrix();
    under.updateMatrixWorld(true);
    under.projectionMatrix.copy(camera.projectionMatrix);
    under.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.uniforms.onto.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(under.projectionMatrix).multiply(under.matrixWorldInverse);
    const shadows = renderer.shadowMap.autoUpdate, { background } = scene;
    renderer.shadowMap.autoUpdate = false;
    scene.background = null;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, under);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = shadows;
    scene.background = background;
  }
  dispose() { this.target.dispose(); }
}
