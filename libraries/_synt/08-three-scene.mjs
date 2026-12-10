/* Three.js animated thinking scene. */
/* ===== three.js scene ===== */
{
const cores = new WeakMap();

function createThinkingCore(canvas){

  if(cores.has(canvas)) return;

  const scene = new globalThis.__bigBrainModules.THREE.Scene();

  const camera = new globalThis.__bigBrainModules.THREE.PerspectiveCamera(36,1,.1,100);
  camera.position.z = 5.4;

  const renderer = new globalThis.__bigBrainModules.THREE.WebGLRenderer({
    canvas,
    alpha:true,
    antialias:false
  });

  renderer.setPixelRatio(1);
  renderer.setSize(72,72,false);
  renderer.setClearColor(0x000000,0);

  const root = new globalThis.__bigBrainModules.THREE.Group();
  scene.add(root);

  // Main metallic navy sphere
  const sphere = new globalThis.__bigBrainModules.THREE.Mesh(
    new globalThis.__bigBrainModules.THREE.SphereGeometry(1,48,48),
    new globalThis.__bigBrainModules.THREE.MeshPhysicalMaterial({
      color:0x0a2463,
      metalness:.78,
      roughness:.23,
      clearcoat:1,
      clearcoatRoughness:.08,
      emissive:0x071b46,
      emissiveIntensity:.35
    })
  );

  root.add(sphere);

  // 1,150 tiny multicoloured neural lights
  const neuralCount=1150;
  const neuralPositions=[];
  const neuralColors=[];

  const palette=[
    0x38bdf8,0xa855f7,0xf472b6,
    0x34d399,0xfbbf24,0x60a5fa,
    0xc084fc,0x2dd4bf,0xfb7185
  ];

  for(let i=0;i<neuralCount;i++){
    const y=1-2*(i+.5)/neuralCount;
    const radius=Math.sqrt(1-y*y);
    const angle=Math.PI*(3-Math.sqrt(5))*i;

    neuralPositions.push(
      Math.cos(angle)*radius*1.008,
      y*1.008,
      Math.sin(angle)*radius*1.008
    );

    const color=new globalThis.__bigBrainModules.THREE.Color(
      palette[i%palette.length]
    );

    neuralColors.push(color.r,color.g,color.b);
  }

  const neuralGeometry=new globalThis.__bigBrainModules.THREE.BufferGeometry();
  neuralGeometry.setAttribute(
    'position',
    new globalThis.__bigBrainModules.THREE.Float32BufferAttribute(neuralPositions,3)
  );
  neuralGeometry.setAttribute(
    'color',
    new globalThis.__bigBrainModules.THREE.Float32BufferAttribute(neuralColors,3)
  );

  const neuralLights=new globalThis.__bigBrainModules.THREE.Points(
    neuralGeometry,
    new globalThis.__bigBrainModules.THREE.PointsMaterial({
      size:.025,
      vertexColors:true,
      sizeAttenuation:true,
      transparent:true,
      opacity:.95,
      blending:globalThis.__bigBrainModules.THREE.AdditiveBlending
    })
  );

  root.add(neuralLights);

  // Silver glitter particles
  const glitterPositions=[];

  for(let i=0;i<1600;i++){
    const y=1-2*Math.random();
    const radius=Math.sqrt(1-y*y);
    const angle=Math.random()*Math.PI*2;

    glitterPositions.push(
      Math.cos(angle)*radius*1.012,
      y*1.012,
      Math.sin(angle)*radius*1.012
    );
  }

  const glitterGeometry=new globalThis.__bigBrainModules.THREE.BufferGeometry();
  glitterGeometry.setAttribute(
    'position',
    new globalThis.__bigBrainModules.THREE.Float32BufferAttribute(glitterPositions,3)
  );

  const glitter=new globalThis.__bigBrainModules.THREE.Points(
    glitterGeometry,
    new globalThis.__bigBrainModules.THREE.PointsMaterial({
      color:0xe2e8f0,
      size:.013,
      transparent:true,
      opacity:.9,
      sizeAttenuation:true
    })
  );

  root.add(glitter);

  // Nine actual 3D orbital tracks
  const trackColors=[
    0x38bdf8,0xa855f7,0xf472b6,
    0x34d399,0xfbbf24,0x60a5fa,
    0xc084fc,0x2dd4bf,0xfb7185
  ];

  const tracks=[];

  trackColors.forEach((color,i)=>{

    const orbit=new globalThis.__bigBrainModules.THREE.Group();

    const geometry=new globalThis.__bigBrainModules.THREE.TorusGeometry(
      1.12,
      .012,
      6,
      100
    );

    const material=new globalThis.__bigBrainModules.THREE.MeshBasicMaterial({
      color,
      transparent:true,
      opacity:.72
    });

    const ring=new globalThis.__bigBrainModules.THREE.Mesh(geometry,material);

    orbit.add(ring);

    // Individual travelling light bead
    const bead=new globalThis.__bigBrainModules.THREE.Mesh(
      new globalThis.__bigBrainModules.THREE.SphereGeometry(.045,10,10),
      new globalThis.__bigBrainModules.THREE.MeshBasicMaterial({
        color:0xffffff
      })
    );

    orbit.add(bead);

    const glow=new globalThis.__bigBrainModules.THREE.PointLight(color,1.2,1.5);
    bead.add(glow);

    orbit.rotation.set(
      .35+i*.37,
      .2+i*.51,
      i*.42
    );

    root.add(orbit);

    tracks.push({
      orbit,
      bead,
      speed:1.2+i*.05,
      phase:i*.7
    });
  });

  // Two counter-rotating corona rings
  const corona=[];

  [0x38bdf8,0xa855f7].forEach((color,i)=>{

    const geometry=new globalThis.__bigBrainModules.THREE.TorusGeometry(
      1.48+i*.12,
      .009,
      5,
      120
    );

    const ring=new globalThis.__bigBrainModules.THREE.Mesh(
      geometry,
      new globalThis.__bigBrainModules.THREE.MeshBasicMaterial({
        color,
        transparent:true,
        opacity:.6
      })
    );

    ring.rotation.set(
      i===0?1.05:.45,
      i===0?.3:1.1,
      0
    );

    scene.add(ring);

    corona.push(ring);
  });

  // Lighting
  scene.add(new globalThis.__bigBrainModules.THREE.AmbientLight(0x182b4d,2));

  const key=new globalThis.__bigBrainModules.THREE.DirectionalLight(0xe0f2fe,3);
  key.position.set(3,4,5);
  scene.add(key);

  const rim=new globalThis.__bigBrainModules.THREE.PointLight(0x38bdf8,3,8);
  rim.position.set(-3,-2,-3);
  scene.add(rim);

  const violet=new globalThis.__bigBrainModules.THREE.PointLight(0xa855f7,2,7);
  violet.position.set(-2,2,3);
  scene.add(violet);

  // Small diamond unlock
  const diamond=new globalThis.__bigBrainModules.THREE.Mesh(
    new globalThis.__bigBrainModules.THREE.OctahedronGeometry(.48,0),
    new globalThis.__bigBrainModules.THREE.MeshPhysicalMaterial({
      color:0xe0f2fe,
      emissive:0x7dd3fc,
      emissiveIntensity:2,
      metalness:.4,
      roughness:.08,
      transparent:true,
      opacity:0
    })
  );

  root.add(diamond);

  // Small central flash
  const flash=new globalThis.__bigBrainModules.THREE.PointLight(0x7dd3fc,0,4);
  root.add(flash);

  const clock=new globalThis.__bigBrainModules.THREE.Clock();

  const state={frame:0};
  cores.set(canvas,state);

  function animate(){

    if(!canvas.isConnected){
      renderer.dispose(); try{renderer.forceContextLoss();}catch(_){}
      cores.delete(canvas);
      return;
    }

    const nowMs=performance.now();
    if(document.hidden||nowMs-(state.last||0)<40){state.frame=requestAnimationFrame(animate);return;}   // ~24 fps, paused in background tabs
    state.last=nowMs;
    const elapsed=clock.getElapsedTime();
    const t=elapsed%28;

    // Idle 0–10 seconds
    let spin=.12;
    let scale=.9;

    if(t<10){
      spin=.12;
      scale=.9+.1*(t/10);
    }

    // Acceleration 10–15 seconds
    else if(t<15){
      const p=(t-10)/5;
      spin=.12+2.8*p;
      scale=1;
    }

    // Diamond unlock 15–18 seconds
    else if(t<18){
      const p=(t-15)/3;
      spin=2.9*(1-p)+.8;
      scale=1;
      diamond.material.opacity=Math.sin(p*Math.PI)*.95;
      diamond.scale.setScalar(
        .15+Math.sin(p*Math.PI)*.85
      );
      diamond.rotation.x+=.035;
      diamond.rotation.y+=.05;
      flash.intensity=Math.sin(p*Math.PI)*8;
    }

    // Recovery 18–28 seconds
    else{
      const p=(t-18)/10;
      spin=.8*(1-p);
      scale=1-.1*p;
      diamond.material.opacity=0;
      flash.intensity=0;
    }

    root.scale.setScalar(scale);

    root.rotation.y+=spin*.012;
    root.rotation.x=Math.sin(elapsed*.45)*.08;

    neuralLights.rotation.y=-elapsed*.06;
    glitter.rotation.y=elapsed*.08;

    tracks.forEach((track,i)=>{
      track.orbit.rotation.z+=.008*track.speed;
      const angle=elapsed*track.speed+track.phase;

      track.bead.position.set(
        Math.cos(angle)*1.12,
        Math.sin(angle)*1.12,
        0
      );
    });

    corona[0].rotation.z+=.005;
    corona[1].rotation.z-=.004;

    // Brief diamond reveal and flash
    if(t<15||t>=18){
      diamond.material.opacity=0;
      flash.intensity=0;
    }

    renderer.render(scene,camera);

    state.frame=requestAnimationFrame(animate);
  }

  animate();
}

// Automatically initialise canvases created by SPIN()
function scan(){

  document.querySelectorAll(
    'canvas.thinking-core'
  ).forEach(createThinkingCore);

}

let scanQueued=false;
const observer=new MutationObserver(()=>{ if(scanQueued) return; scanQueued=true; requestAnimationFrame(()=>{ scanQueued=false; scan(); }); });

observer.observe(document.body,{
  childList:true,
  subtree:true
});

scan();

}
