import { useEffect, useRef } from 'react';
import { AmbientLight, BackSide, BufferGeometry, DirectionalLight, Group, Line, LineBasicMaterial, Material, Mesh, MeshBasicMaterial, MeshPhongMaterial, PerspectiveCamera, PointLight, QuadraticBezierCurve3, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, WebGLRenderer } from 'three';

function pointOnGlobe(latitude:number,longitude:number,radius:number){
 const phi=(90-latitude)*Math.PI/180;const theta=(longitude+180)*Math.PI/180;
 return new Vector3(-radius*Math.sin(phi)*Math.cos(theta),radius*Math.cos(phi),radius*Math.sin(phi)*Math.sin(theta));
}

export default function OrbitalAtlas(){
 const rootRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const root=rootRef.current;if(!root)return;
  let frame=0;let renderer:WebGLRenderer|undefined;let observer:IntersectionObserver|undefined;let resizeObserver:ResizeObserver|undefined;let pointerCleanup=()=>{};
  try{
   const width=Math.max(1,root.clientWidth),height=Math.max(1,root.clientHeight);
   const scene=new Scene();const camera=new PerspectiveCamera(34,width/height,.1,40);camera.position.set(0,0,8.25);
   renderer=new WebGLRenderer({alpha:true,antialias:window.devicePixelRatio<2,powerPreference:'low-power'});
   renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.setSize(width,height);renderer.setClearColor(0x000000,0);renderer.outputColorSpace=SRGBColorSpace;
   renderer.domElement.className='atlas-webgl-canvas';renderer.domElement.setAttribute('aria-hidden','true');root.appendChild(renderer.domElement);root.parentElement?.setAttribute('data-webgl-ready','true');
   scene.add(new AmbientLight(0xc4e2be,1.65));
   const key=new DirectionalLight(0xd7ffad,2.8);key.position.set(-4,5,6);scene.add(key);
   const blueFill=new PointLight(0x718bff,4,20);blueFill.position.set(4,-1,3);scene.add(blueFill);
   const atlas=new Group();scene.add(atlas);
   const globe=new Mesh(new SphereGeometry(2.05,72,56),new MeshPhongMaterial({color:0x173222,specular:0x344b3d,shininess:8}));atlas.add(globe);
   const atmosphere=new Mesh(new SphereGeometry(2.105,64,48),new MeshBasicMaterial({color:0xb8ff65,transparent:true,opacity:.055,side:BackSide,depthWrite:false}));atlas.add(atmosphere);
   const gridMaterial=new LineBasicMaterial({color:0xb8ff65,transparent:true,opacity:.16,depthWrite:false});
   for(let latitude=-75;latitude<=75;latitude+=15){const points:Vector3[]=[];for(let longitude=0;longitude<=360;longitude+=3)points.push(pointOnGlobe(latitude,longitude,2.058));atlas.add(new Line(new BufferGeometry().setFromPoints(points),gridMaterial));}
   for(let longitude=0;longitude<180;longitude+=15){const points:Vector3[]=[];for(let latitude=-90;latitude<=90;latitude+=3)points.push(pointOnGlobe(latitude,longitude,2.058));atlas.add(new Line(new BufferGeometry().setFromPoints(points),gridMaterial));}
   const places=[[-18,-132],[35,-94],[54,-2],[40,15],[22,82],[-24,135],[8,38]] as const;
   const nodeGeometry=new SphereGeometry(.045,12,10);const limeNode=new MeshBasicMaterial({color:0xb8ff65});const blueNode=new MeshBasicMaterial({color:0x91a2ff});
   places.forEach(([latitude,longitude],index)=>{const node=new Mesh(nodeGeometry,index%3===0?blueNode:limeNode);node.position.copy(pointOnGlobe(latitude,longitude,2.09));atlas.add(node);});
   const routeMaterial=new MeshBasicMaterial({color:0xb8ff65,transparent:true,opacity:.58});const routeBlue=new MeshBasicMaterial({color:0x718bff,transparent:true,opacity:.55});
   const routes:[number,number,Material][]=[[0,3,routeMaterial],[2,4,routeBlue],[1,5,routeMaterial],[6,2,routeBlue]];
   routes.forEach(([from,to,material])=>{const a=pointOnGlobe(places[from][0],places[from][1],2.07);const b=pointOnGlobe(places[to][0],places[to][1],2.07);const control=a.clone().add(b).normalize().multiplyScalar(2.72);const curve=new QuadraticBezierCurve3(a,control,b);atlas.add(new Mesh(new TubeGeometry(curve,48,.008,5,false),material));});
   const orbitA=new Mesh(new TorusGeometry(2.58,.006,5,180),new MeshBasicMaterial({color:0xb8ff65,transparent:true,opacity:.27}));orbitA.rotation.set(.78,.18,-.32);atlas.add(orbitA);
   const orbitB=new Mesh(new TorusGeometry(2.78,.005,5,180),new MeshBasicMaterial({color:0x718bff,transparent:true,opacity:.23}));orbitB.rotation.set(1.14,-.4,.43);atlas.add(orbitB);
   const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;let visible=true,dragging=false,lastX=0,lastY=0,dirty=true;
   const onDown=(event:PointerEvent)=>{dragging=true;lastX=event.clientX;lastY=event.clientY;renderer?.domElement.setPointerCapture(event.pointerId);};
   const onMove=(event:PointerEvent)=>{if(!dragging)return;atlas.rotation.y+=(event.clientX-lastX)*.006;atlas.rotation.x+=(event.clientY-lastY)*.004;atlas.rotation.x=Math.max(-.75,Math.min(.75,atlas.rotation.x));lastX=event.clientX;lastY=event.clientY;dirty=true;};
   const onUp=()=>{dragging=false;};
   renderer.domElement.addEventListener('pointerdown',onDown);renderer.domElement.addEventListener('pointermove',onMove);renderer.domElement.addEventListener('pointerup',onUp);renderer.domElement.addEventListener('pointercancel',onUp);
   pointerCleanup=()=>{renderer?.domElement.removeEventListener('pointerdown',onDown);renderer?.domElement.removeEventListener('pointermove',onMove);renderer?.domElement.removeEventListener('pointerup',onUp);renderer?.domElement.removeEventListener('pointercancel',onUp);};
   const resize=()=>{if(!renderer||!root.clientWidth||!root.clientHeight)return;const w=root.clientWidth,h=root.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true;};
   resizeObserver=new ResizeObserver(resize);resizeObserver.observe(root);
   observer=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;});observer.observe(root);
   const draw=()=>{frame=requestAnimationFrame(draw);if(!visible||!renderer)return;if(!reduced&&!dragging){atlas.rotation.y+=.00045;orbitA.rotation.z+=.00012;orbitB.rotation.z-=.0001;dirty=true;}if(dirty){renderer.render(scene,camera);dirty=false;}};
   renderer.render(scene,camera);dirty=false;frame=requestAnimationFrame(draw);
  }catch{
   root.parentElement?.removeAttribute('data-webgl-ready');root.parentElement?.setAttribute('data-webgl-fallback','true');
  }
  return()=>{cancelAnimationFrame(frame);pointerCleanup();observer?.disconnect();resizeObserver?.disconnect();if(renderer){renderer.dispose();renderer.domElement.remove();}root.parentElement?.removeAttribute('data-webgl-ready');};
 },[]);
 return <div className="hero-atlas-scene" ref={rootRef} role="img" aria-label="Interactive orbital globe illustration. Locations are conceptual and do not represent live university records."/>;
}
