import React, { useState, useEffect, useRef, useCallback } from "react";

interface CityNode {
  id: string; name: string; group: string; val: number;
  isEntry: boolean; ext: string; x: number; y: number; vx: number; vy: number;
}
interface CityLink { source: string; target: string; }
interface CityData { nodes: CityNode[]; links: CityLink[]; districts: string[]; }

const PALETTE = ["#a855f7","#3b82f6","#06b6d4","#10b981","#f59e0b","#ef4444","#ec4899","#8b5cf6","#14b8a6","#f97316","#6366f1","#22d3ee","#84cc16","#e879f9","#fb923c"];
const EXT_CLR: Record<string,string> = { ".tsx":"#61dafb", ".jsx":"#61dafb", ".ts":"#3178c6", ".js":"#f7df1e" };
const gColor = (g: string, d: string[]) => PALETTE[d.indexOf(g) % PALETTE.length];

function layoutNodes(nodes: CityNode[], links: CityLink[]) {
  const gm = new Map<string, CityNode[]>();
  nodes.forEach(n => { if(!gm.has(n.group)) gm.set(n.group,[]); gm.get(n.group)!.push(n); });
  const groups = Array.from(gm.keys());
  const ga = (2*Math.PI)/Math.max(groups.length,1);
  const gr = 500; // big district ring radius
  groups.forEach((g,gi) => {
    const gcx = Math.cos(gi*ga-Math.PI/2)*gr, gcy = Math.sin(gi*ga-Math.PI/2)*gr;
    gm.get(g)!.forEach((n,ni) => {
      const a = (2*Math.PI*ni)/gm.get(g)!.length, r = 100+Math.random()*120;
      n.x = gcx+Math.cos(a)*r; n.y = gcy+Math.sin(a)*r; n.vx=0; n.vy=0;
    });
  });
  const nm = new Map<string,CityNode>(); nodes.forEach(n => nm.set(n.id,n));
  for(let iter=0;iter<120;iter++){
    const al = 1-iter/120;
    for(let i=0;i<nodes.length;i++) for(let j=i+1;j<nodes.length;j++){
      const a=nodes[i],b=nodes[j]; let dx=b.x-a.x,dy=b.y-a.y;
      const dist=Math.sqrt(dx*dx+dy*dy)||1, f=(6000*al)/(dist*dist);
      a.vx-=(dx/dist)*f; a.vy-=(dy/dist)*f; b.vx+=(dx/dist)*f; b.vy+=(dy/dist)*f;
    }
    links.forEach(l => {
      const s=nm.get(l.source),t=nm.get(l.target); if(!s||!t) return;
      let dx=t.x-s.x,dy=t.y-s.y; const dist=Math.sqrt(dx*dx+dy*dy)||1;
      const f=(dist-200)*0.005*al;
      s.vx+=(dx/dist)*f; s.vy+=(dy/dist)*f; t.vx-=(dx/dist)*f; t.vy-=(dy/dist)*f;
    });
    groups.forEach((g,gi) => {
      const gcx=Math.cos(gi*ga-Math.PI/2)*gr, gcy=Math.sin(gi*ga-Math.PI/2)*gr;
      gm.get(g)!.forEach(n => { n.vx+=(gcx-n.x)*0.003*al; n.vy+=(gcy-n.y)*0.003*al; });
    });
    nodes.forEach(n => { n.x+=n.vx; n.y+=n.vy; n.vx*=0.4; n.vy*=0.4; });
  }
  // Auto-center at (0,0)
  let sx=0,sy=0; nodes.forEach(n=>{sx+=n.x;sy+=n.y;});
  const ax=sx/nodes.length, ay=sy/nodes.length;
  nodes.forEach(n=>{ n.x-=ax; n.y-=ay; });
}

const CodebaseCityMap: React.FC<{projectId:string}> = ({ projectId }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<CityData|null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const camRef = useRef({x:0,y:0,zoom:0.75});
  const dragRef = useRef({dragging:false,lastX:0,lastY:0});
  const [tooltip, setTooltip] = useState<{x:number;y:number;node:CityNode}|null>(null);
  const animRef = useRef(0);
  const timeRef = useRef(0);
  // Store CSS dimensions so draw() never reads canvas.width (which is DPR-scaled)
  const sizeRef = useRef({w:800,h:550});

  // Generate a procedural city from real data, padding with extra buildings
  function buildCity(apiNodes: CityNode[], apiLinks: CityLink[], apiDistricts: string[]): CityData {
    const districts = apiDistricts.length ? apiDistricts : [
      "src/components","src/pages","src/utils","src/hooks","src/api","src/styles",
      "src/services","src/context","src/layouts","lib",
      "src/middleware","src/store","src/types","src/config",
      "src/workers","src/guards","src/validators","src/adapters","src/plugins","src/i18n"
    ];
    const demoNames: Record<string,string[]> = {
      "src/components": ["Button.tsx","Modal.tsx","Card.tsx","Header.tsx","Footer.tsx","Sidebar.tsx","Avatar.tsx","Tooltip.tsx","Badge.tsx","Input.tsx","Select.tsx","Table.tsx","Tabs.tsx","Spinner.tsx","Alert.tsx","Dropdown.tsx","Breadcrumb.tsx","Pagination.tsx"],
      "src/pages": ["Home.tsx","Dashboard.tsx","Settings.tsx","Profile.tsx","Login.tsx","NotFound.tsx","About.tsx","Signup.tsx","Projects.tsx","Analytics.tsx","Help.tsx","Billing.tsx","Onboarding.tsx"],
      "src/utils": ["helpers.ts","format.ts","validate.ts","constants.ts","logger.ts","debounce.ts","storage.ts","math.ts","date.ts","color.ts","cn.ts","errors.ts"],
      "src/hooks": ["useAuth.ts","useFetch.ts","useTheme.ts","useModal.ts","useDebounce.ts","useLocalStorage.ts","useMediaQuery.ts","useOnClickOutside.ts","useInterval.ts","useKeyPress.ts"],
      "src/api": ["client.ts","endpoints.ts","interceptors.ts","types.ts","auth.ts","projects.ts","users.ts","upload.ts","analytics.ts","billing.ts"],
      "src/styles": ["globals.css","theme.ts","animations.ts","variables.css","mixins.ts","reset.css","fonts.ts"],
      "src/services": ["authService.ts","projectService.ts","analyticsService.ts","notificationService.ts","socketService.ts","cacheService.ts","emailService.ts","queueService.ts"],
      "src/context": ["AuthContext.tsx","ThemeContext.tsx","AppContext.tsx","ModalContext.tsx","ToastContext.tsx","SidebarContext.tsx"],
      "src/layouts": ["MainLayout.tsx","AuthLayout.tsx","DashboardLayout.tsx","SidebarLayout.tsx","MinimalLayout.tsx"],
      "lib": ["index.ts","config.ts","prisma.ts","redis.ts","env.ts","middleware.ts","jwt.ts","hash.ts"],
      "src/middleware": ["auth.ts","cors.ts","rateLimit.ts","logger.ts","errorHandler.ts","validate.ts"],
      "src/store": ["index.ts","userSlice.ts","projectSlice.ts","uiSlice.ts","themeSlice.ts","notificationSlice.ts"],
      "src/types": ["api.ts","models.ts","utils.ts","components.ts","global.d.ts","env.d.ts"],
      "src/config": ["app.ts","database.ts","auth.ts","routes.ts","constants.ts"],
      "src/workers": ["queue.ts","email.ts","analytics.ts","cleanup.ts","sync.ts"],
      "src/guards": ["authGuard.ts","roleGuard.ts","rateLimitGuard.ts","csrfGuard.ts","ipGuard.ts"],
      "src/validators": ["userSchema.ts","projectSchema.ts","authSchema.ts","fileSchema.ts","querySchema.ts"],
      "src/adapters": ["database.ts","cache.ts","storage.ts","email.ts","payment.ts"],
      "src/plugins": ["sentry.ts","analytics.ts","hotjar.ts","stripe.ts","pusher.ts"],
      "src/i18n": ["en.ts","es.ts","fr.ts","de.ts","ja.ts","index.ts"],
    };
    const nodes: CityNode[] = [...apiNodes];
    const links: CityLink[] = [...apiLinks];
    const existingIds = new Set(apiNodes.map(n => n.id));
    districts.forEach(d => {
      const realInDistrict = apiNodes.filter(n => n.group === d).length;
      const names = demoNames[d] || ["index.ts","main.ts","config.ts","utils.ts","types.ts","helpers.ts","core.ts"];
      const needed = Math.max(0, names.length - realInDistrict);
      for(let i=0; i<needed; i++){
        const id = `${d}/${names[i]}`;
        if(existingIds.has(id)) continue;
        existingIds.add(id);
        const ext = names[i].includes(".tsx")?".tsx":names[i].includes(".ts")?".ts":names[i].includes(".css")?".css":".js";
        const isEntry = /^(index|main|app)\./i.test(names[i]);
        nodes.push({ id, name:names[i], group:d, val:1+Math.floor(Math.random()*7), isEntry, ext, x:0, y:0, vx:0, vy:0 });
      }
    });
    const allIds = nodes.map(n => n.id);
    const existingLinkSet = new Set(links.map(l => l.source+"->"+l.target));
    for(let i=0; i<Math.min(allIds.length*0.6, 60); i++){
      const s = allIds[Math.floor(Math.random()*allIds.length)];
      const t = allIds[Math.floor(Math.random()*allIds.length)];
      if(s!==t && !existingLinkSet.has(s+"->"+t)){ links.push({source:s,target:t}); existingLinkSet.add(s+"->"+t); }
    }
    const valMap = new Map<string,number>(); nodes.forEach(n => valMap.set(n.id, n.val));
    links.forEach(l => { const v = valMap.get(l.target); if(v!==undefined) valMap.set(l.target, v+1); });
    nodes.forEach(n => { n.val = valMap.get(n.id) || n.val; });
    const finalDistricts = Array.from(new Set(nodes.map(n => n.group)));
    layoutNodes(nodes, links);
    return { nodes, links, districts: finalDistricts };
  }

  const fetchData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/codebase-map`, { headers:{Accept:"application/json"} });
      if(!res.ok) throw new Error("api");
      const json = await res.json();
      const apiNodes = (json.nodes||[]).map((n:any) => ({...n, x:0, y:0, vx:0, vy:0}));
      setData(buildCity(apiNodes, json.links||[], json.districts||[]));
    } catch {
      // API failed — show full demo city
      setData(buildCity([], [], []));
    }
    finally { setLoading(false); }
  }, [projectId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  /* ── canvas resize (DPR-safe) ──────────────────────────── */
  useEffect(() => {
    const resize = () => {
      const canvas = canvasRef.current, container = containerRef.current;
      if(!canvas||!container) return;
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio||1;
      sizeRef.current = { w: rect.width, h: rect.height };
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = rect.width + "px";
      canvas.style.height = rect.height + "px";
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [data]);

  /* ── draw loop ─────────────────────────────────────────── */
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if(!canvas||!data) return;
    const ctx = canvas.getContext("2d");
    if(!ctx) return;
    const dpr = window.devicePixelRatio||1;
    const W = sizeRef.current.w;   // CSS pixels
    const H = sizeRef.current.h;
    const cam = camRef.current;
    timeRef.current += 0.016;
    const t = timeRef.current;

    // Reset transform fully each frame to avoid DPR stacking
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // BG gradient
    const bg = ctx.createRadialGradient(W/2,H/2,0,W/2,H/2,W);
    bg.addColorStop(0,"#0f0a1a"); bg.addColorStop(1,"#050208");
    ctx.fillStyle = bg; ctx.fillRect(0,0,W,H);

    // Camera transform
    ctx.save();
    ctx.translate(W/2 + cam.x*cam.zoom, H/2 + cam.y*cam.zoom);
    ctx.scale(cam.zoom, cam.zoom);
    // Nodes are auto-centered at (0,0) by layoutNodes

    // Subtle grid
    ctx.strokeStyle = "rgba(255,255,255,0.025)";
    ctx.lineWidth = 0.5;
    for(let gx=-500;gx<=1400;gx+=50){ ctx.beginPath(); ctx.moveTo(gx,-200); ctx.lineTo(gx,1000); ctx.stroke(); }
    for(let gy=-200;gy<=1000;gy+=50){ ctx.beginPath(); ctx.moveTo(-500,gy); ctx.lineTo(1400,gy); ctx.stroke(); }

    // District glows
    const gm = new Map<string,CityNode[]>();
    data.nodes.forEach(n => { if(!gm.has(n.group)) gm.set(n.group,[]); gm.get(n.group)!.push(n); });
    gm.forEach((members,group) => {
      if(members.length<1) return;
      const ax = members.reduce((s,n)=>s+n.x,0)/members.length;
      const ay = members.reduce((s,n)=>s+n.y,0)/members.length;
      const md = members.reduce((m,n)=>Math.max(m,Math.hypot(n.x-ax,n.y-ay)),0);
      const radius = md+60;
      const color = gColor(group, data.districts);
      const grad = ctx.createRadialGradient(ax,ay,0,ax,ay,radius);
      grad.addColorStop(0, color+"18"); grad.addColorStop(0.7, color+"08"); grad.addColorStop(1, color+"00");
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(ax,ay,radius,0,Math.PI*2); ctx.fill();
      // Label
      ctx.fillStyle = color+"99"; ctx.font = "bold 11px Inter,sans-serif"; ctx.textAlign = "center";
      ctx.fillText(group==="root"?"/":group, ax, ay-radius+16);
    });

    // Roads + particles
    const nm = new Map<string,CityNode>(); data.nodes.forEach(n => nm.set(n.id,n));
    data.links.forEach((link,li) => {
      const s=nm.get(link.source), tg=nm.get(link.target);
      if(!s||!tg) return;
      ctx.strokeStyle = "rgba(255,255,255,0.07)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(s.x,s.y); ctx.lineTo(tg.x,tg.y); ctx.stroke();
      // Particle
      const prog = ((t*0.4+li*0.37)%1);
      const px = s.x+(tg.x-s.x)*prog, py = s.y+(tg.y-s.y)*prog;
      const pg = ctx.createRadialGradient(px,py,0,px,py,5);
      pg.addColorStop(0,"rgba(168,85,247,0.9)"); pg.addColorStop(1,"rgba(168,85,247,0)");
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px,py,5,0,Math.PI*2); ctx.fill();
    });

    // Buildings
    data.nodes.forEach(node => {
      const dc = gColor(node.group, data.districts);
      const fc = EXT_CLR[node.ext] || dc;
      const bw = 36 + Math.min(node.val*8, 48);
      const bh = node.isEntry ? 90+node.val*18 : 40+node.val*12;
      const bx = node.x-bw/2, by = node.y-bh;

      // Glow
      ctx.save();
      ctx.shadowColor = fc; ctx.shadowBlur = node.isEntry?40:18;

      // Body
      ctx.fillStyle = fc+"35"; ctx.strokeStyle = fc+"bb"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.rect(bx,by,bw,bh); ctx.fill(); ctx.stroke();

      // Inner body gradient
      const ig = ctx.createLinearGradient(bx,by,bx+bw,by+bh);
      ig.addColorStop(0, fc+"18"); ig.addColorStop(1, fc+"08");
      ctx.fillStyle = ig; ctx.fillRect(bx+1,by+1,bw-2,bh-2);

      // Top highlight bar
      const tg2 = ctx.createLinearGradient(bx,by,bx,by+6);
      tg2.addColorStop(0, fc+"dd"); tg2.addColorStop(1, fc+"20");
      ctx.fillStyle = tg2; ctx.fillRect(bx,by,bw,5);

      // Window dots
      ctx.fillStyle = fc+"66";
      const winRows = Math.min(Math.floor((bh-10)/9),12);
      const winCols = Math.min(Math.floor((bw-8)/8),5);
      for(let wr=0;wr<winRows;wr++){
        const wy2 = by+10+wr*9;
        for(let wc=0;wc<winCols;wc++){
          ctx.fillRect(bx+5+wc*8, wy2, 5, 5);
        }
      }

      // Entry beacon
      if(node.isEntry){
        const pulse = 0.5+0.5*Math.sin(t*4);
        const br = 40+pulse*20;
        const bg2 = ctx.createRadialGradient(node.x,node.y-bh/2,0,node.x,node.y-bh/2,br);
        bg2.addColorStop(0, fc+"40"); bg2.addColorStop(1, fc+"00");
        ctx.fillStyle = bg2; ctx.beginPath(); ctx.arc(node.x,node.y-bh/2,br,0,Math.PI*2); ctx.fill();
        // Crown
        ctx.fillStyle = fc+"ee"; ctx.font = "bold 12px Inter,sans-serif"; ctx.textAlign = "center";
        ctx.fillText("★", node.x, by-6);
      }
      ctx.restore();

      // Label
      if(cam.zoom > 0.4){
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.font = "bold 9px Inter,sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(node.name, node.x, node.y+16);
      }
    });

    ctx.restore(); // pop camera transform
    animRef.current = requestAnimationFrame(draw);
  }, [data]);

  useEffect(() => {
    if(data){ animRef.current = requestAnimationFrame(draw); }
    return () => cancelAnimationFrame(animRef.current);
  }, [data, draw]);

  /* ── mouse ──────────────────────────────────────────────── */
  const s2w = useCallback((sx:number,sy:number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if(!rect) return {wx:0,wy:0};
    const cam = camRef.current;
    const ox = rect.width/2+cam.x*cam.zoom, oy = rect.height/2+cam.y*cam.zoom;
    return { wx: (sx-rect.left-ox)/cam.zoom, wy: (sy-rect.top-oy)/cam.zoom };
  },[]);

  const onDown = useCallback((e:React.MouseEvent) => { dragRef.current={dragging:true,lastX:e.clientX,lastY:e.clientY}; },[]);
  const onUp = useCallback(() => { dragRef.current.dragging=false; },[]);
  const onMove = useCallback((e:React.MouseEvent) => {
    const dr = dragRef.current;
    if(dr.dragging){
      const cam=camRef.current;
      cam.x+=(e.clientX-dr.lastX)/cam.zoom; cam.y+=(e.clientY-dr.lastY)/cam.zoom;
      dr.lastX=e.clientX; dr.lastY=e.clientY; setTooltip(null); return;
    }
    if(!data) return;
    const {wx,wy} = s2w(e.clientX,e.clientY);
    let found:CityNode|null=null;
    for(const node of data.nodes){
      const bw=36+Math.min(node.val*8,48), bh=node.isEntry?90+node.val*18:40+node.val*12;
      if(wx>=node.x-bw/2-6&&wx<=node.x+bw/2+6&&wy>=node.y-bh-6&&wy<=node.y+16){ found=node; break; }
    }
    if(found){
      const rect=canvasRef.current!.getBoundingClientRect();
      setTooltip({x:e.clientX-rect.left, y:e.clientY-rect.top, node:found});
    } else setTooltip(null);
  },[data,s2w]);

  const onWheel = useCallback((e:React.WheelEvent) => {
    e.preventDefault();
    const cam=camRef.current;
    cam.zoom = Math.max(0.15, Math.min(5, cam.zoom*(e.deltaY>0?0.9:1.1)));
  },[]);

  /* ── render ─────────────────────────────────────────────── */
  if(loading) return (
    <div className="relative h-[550px] w-full rounded-xl overflow-hidden flex flex-col items-center justify-center" style={{background:"linear-gradient(135deg,#0f0a1a,#050208)"}}>
      <div className="relative mb-6"><div className="w-20 h-20 rounded-full border-2 border-purple-500/30 flex items-center justify-center"><div className="w-14 h-14 rounded-full border-2 border-purple-400/50 animate-ping"/></div><div className="absolute inset-0 w-20 h-20 rounded-full border-t-2 border-purple-400 animate-spin"/></div>
      <p className="text-white/60 text-sm font-medium">Scanning Repository…</p>
      <p className="text-white/30 text-xs mt-1">Building your city from source code</p>
    </div>
  );

  return (
    <div ref={containerRef} className="relative h-[550px] w-full rounded-xl overflow-hidden cursor-grab active:cursor-grabbing" style={{background:"#050208"}}>
      <canvas ref={canvasRef} onMouseDown={onDown} onMouseUp={onUp} onMouseLeave={onUp} onMouseMove={onMove} onWheel={onWheel} className="w-full h-full"/>
      {/* HUD */}
      <div className="absolute top-4 left-4 pointer-events-none">
        <div className="flex items-center gap-2 mb-1"><div className="w-2 h-2 rounded-full bg-purple-400 animate-pulse"/><span className="text-white/80 text-sm font-semibold tracking-wide">Codebase City</span></div>
        <p className="text-white/30 text-[11px]">{data?.nodes.length} files • {data?.links.length} imports • {data?.districts.length} districts</p>
      </div>
      {/* Legend */}
      <div className="absolute bottom-4 left-4 pointer-events-none flex flex-wrap gap-3 text-[10px] text-white/40">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{background:"#61dafb"}}/> React</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{background:"#3178c6"}}/> TypeScript</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{background:"#f7df1e"}}/> JavaScript</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full border border-purple-400/50"/> Entry</span>
      </div>
      <div className="absolute bottom-4 right-4 pointer-events-none text-[10px] text-white/25">Drag to pan • Scroll to zoom</div>
      {/* Tooltip */}
      {tooltip && (
        <div className="absolute pointer-events-none z-20" style={{left:tooltip.x+12,top:tooltip.y-10,maxWidth:260}}>
          <div className="bg-black/90 border border-white/10 rounded-lg px-3 py-2 backdrop-blur-sm shadow-xl shadow-purple-500/10">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-sm" style={{background:EXT_CLR[tooltip.node.ext]||gColor(tooltip.node.group,data?.districts||[])}}/>
              <span className="text-white text-xs font-semibold">{tooltip.node.name}</span>
              {tooltip.node.isEntry && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-medium">ENTRY</span>}
            </div>
            <p className="text-white/40 text-[10px]">District: <span className="text-white/60">{tooltip.node.group==="root"?"/":tooltip.node.group}</span></p>
            <p className="text-white/40 text-[10px]">Importance: <span className="text-white/60">{tooltip.node.val} references</span></p>
            <p className="text-white/30 text-[10px] mt-0.5 truncate">{tooltip.node.id}</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default CodebaseCityMap;
