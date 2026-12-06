<script lang="ts">
  /**
   * The companion in 3D: a round body with the parts of its species, tinted like the sprite, that
   * breathes, hops or droops with its mood and turns towards the pointer. `three` is loaded only
   * when this component appears; if WebGL fails, `onfail` lets the caller show the flat sprite.
   * What moves and how is in `pet3d.ts` (tested); this only draws it.
   */
  import type { Mood, Species, Stage } from '@2tamago/core';
  import { poseAt, SPECIES_FEATURES, STAGE_LOOK } from '#lib/pet3d.ts';
  import { t } from '#lib/i18n/index.svelte.ts';

  interface Props {
    species: Species;
    stage: Stage;
    color: number;
    mood: Mood;
    size?: number;
    onfail: () => void;
    /** Called when the player strokes the pet long enough (pointer moves on it). */
    oncaress?: () => void;
  }
  let { species, stage, color, mood, size = 220, onfail, oncaress }: Props = $props();

  let host = $state<HTMLDivElement>();
  let loading = $state(true);

  // The animation loop reads these through plain getters, so a change needs no new scene.
  const live = $derived({ species, stage, color, mood });
  let turn = 0;
  let stroke = 0;
  let lastX: number | null = null;

  function onMove(event: PointerEvent) {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    turn = ((event.clientX - box.left) / box.width - 0.5) * 1.2;
    if (lastX !== null && oncaress) {
      stroke += Math.abs(event.clientX - lastX);
      if (stroke > 160) {
        stroke = 0;
        oncaress();
      }
    }
    lastX = event.clientX;
  }

  $effect(() => {
    const element = host;
    if (!element) return;
    let stop = () => {};
    let cancelled = false;
    import('three')
      .then((THREE) => {
        if (cancelled) return;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.setSize(size, size);
        element.appendChild(renderer.domElement);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
        camera.position.set(0, 0.6, 6.5);
        camera.lookAt(0, 0.1, 0);
        scene.add(new THREE.HemisphereLight(0xffffff, 0xaaaaee, 1.6));
        const sun = new THREE.DirectionalLight(0xffffff, 1.4);
        sun.position.set(2, 4, 5);
        scene.add(sun);

        const geometry = {
          sphere: new THREE.SphereGeometry(1, 32, 24),
          cone: new THREE.ConeGeometry(1, 1, 16),
        };
        const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x222233 });
        const eyeGeometry = new THREE.SphereGeometry(0.11, 12, 12);
        const materials: Record<
          'body' | 'shade',
          InstanceType<typeof THREE.MeshStandardMaterial>
        > = {
          body: new THREE.MeshStandardMaterial({ roughness: 0.7 }),
          shade: new THREE.MeshStandardMaterial({ roughness: 0.7 }),
        };

        const pet = new THREE.Group();
        const body = new THREE.Mesh(geometry.sphere, materials.body);
        pet.add(body);
        const eyes = [-0.32, 0.32].map((x) => {
          const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
          eye.position.set(x, 0.2, 0.92);
          pet.add(eye);
          return eye;
        });
        const parts = new THREE.Group();
        pet.add(parts);
        scene.add(pet);

        let builtFor: Species | null = null;
        function build(next: Species) {
          parts.clear();
          for (const feature of SPECIES_FEATURES[next]) {
            const mesh = new THREE.Mesh(geometry[feature.shape], materials[feature.tone ?? 'body']);
            mesh.position.set(...feature.position);
            mesh.scale.set(...feature.scale);
            mesh.rotation.z = feature.tilt ?? 0;
            parts.add(mesh);
          }
          builtFor = next;
        }

        let frame = 0;
        const started = performance.now();
        function tick(now: number) {
          const { species: sp, stage: st, color: hue, mood: m } = live;
          if (builtFor !== sp) build(sp);
          const sat = st === 'elder' ? 0.35 : m === 'sick' ? 0.25 : 0.7;
          materials.body.color.setHSL(hue / 360, sat, 0.78);
          materials.shade.color.setHSL(hue / 360, sat, 0.62);
          const look = STAGE_LOOK[st];
          const pose = poseAt(m, (now - started) / 1000);
          pet.scale.set(
            look.size * look.wide,
            look.size * look.tall * pose.squash,
            look.size * look.wide,
          );
          pet.position.y = -0.3 + pose.y * look.size;
          pet.rotation.y += (turn - pet.rotation.y) * 0.08;
          pet.rotation.z = pose.sway;
          for (const eye of eyes) eye.scale.y = Math.max(0.12, pose.eyeOpen);
          renderer.render(scene, camera);
          frame = requestAnimationFrame(tick);
        }
        frame = requestAnimationFrame(tick);
        loading = false;
        stop = () => {
          cancelAnimationFrame(frame);
          geometry.sphere.dispose();
          geometry.cone.dispose();
          eyeGeometry.dispose();
          eyeMaterial.dispose();
          materials.body.dispose();
          materials.shade.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };
      })
      .catch(() => {
        if (!cancelled) onfail();
      });
    return () => {
      cancelled = true;
      stop();
    };
  });
</script>

<div
  class="pet3d"
  role="img"
  aria-label={t('pet3d.label')}
  style="width: {size}px; height: {size}px"
  bind:this={host}
  onpointermove={onMove}
  onpointerleave={() => ((lastX = null), (turn = 0))}
>
  {#if loading}<span class="muted">…</span>{/if}
</div>

<style>
  .pet3d {
    display: grid;
    place-items: center;
    touch-action: pan-y;
  }
</style>
