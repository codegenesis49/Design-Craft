import { DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, Background, BackgroundVariant, Connection, Edge, EdgeChange, Node, NodeChange, NodeResizer, getNodesBounds, useNodesInitialized, useNodesState, useEdgesState, useReactFlow, useViewport } from '@xyflow/react';
import { Link2, MessageSquarePlus, Plus, Trash2 } from 'lucide-react';
import { ArtifactData, ModuleId, PROJECT_BRIEF, SavedRecord } from '../types';
import { validateLayout, layoutChecklistPassed } from '../logic/validateLayout';
import { useHistory } from '../hooks/useHistory';
import { BuilderToolbar, ChecklistPanel } from './builderShared';
import { WireframeNode, WireGlyph, WireKind, WIRE_HINTS, WIRE_KINDS, WIRE_LABELS, WIRE_SIZE } from './WireframeNode';
import { MatchHandle, noteEdgeTypes } from './annotationLinks';
import { canMatch, matchNote, tidyMatches } from '../logic/annotations';
import { DesignAsset, assetUrl, assetsFor, getAsset } from './designAssets';

type LayoutModule = Extract<ModuleId,'visualisation'|'wireframe'>;
type Kind = 'panel'|'heading'|'text'|'image'|'annotation'|'colour'|'input'|'button'|'nav';
const LABELS: Record<Kind,string> = {
  panel:'Page or section', heading:'Page heading', text:'Text area', image:'Image placeholder', annotation:'Annotation',
  colour:'Colour / theme', input:'Input field', button:'Button', nav:'Navigation / help',
};
const VIS_KINDS: Kind[] = ['panel','heading','text','image','input','button','colour','annotation'];
const VIS_SIZE: Record<Kind,{w:number;h:number}> = {
  panel:{w:400,h:560}, heading:{w:300,h:64}, text:{w:260,h:90}, image:{w:220,h:150}, annotation:{w:220,h:64},
  colour:{w:200,h:50}, input:{w:260,h:54}, button:{w:150,h:50}, nav:{w:170,h:48},
};
/** Plain names a pupil can also write in an annotation. */
const FONTS: Record<string,string> = {
  Arial:"Arial, 'Liberation Sans', Helvetica, sans-serif",
  Verdana:"Verdana, 'DejaVu Sans', Geneva, sans-serif",
  Georgia:"Georgia, 'DejaVu Serif', 'Times New Roman', serif",
  Impact:"Impact, 'Arial Black', 'Anton', sans-serif",
  'Comic Sans':"'Comic Sans MS', 'Comic Neue', 'Chalkboard SE', cursive",
};
const SIZES: Record<string,[string,number]> = { s:['Small',13], m:['Medium',17], l:['Large',26], xl:['Extra large',38] };
const COLOURS: [string,string][] = [['White','#ffffff'],['Yellow','#ffd34d'],['Orange','#f58a1f'],['Red','#d6203f'],['Pink','#f48fb1'],['Purple','#6a3ab8'],['Blue','#17468f'],['Light blue','#cfe0fd'],['Green','#2f7d3b'],['Light green','#cfecc5'],['Grey','#d9dce3'],['Black','#1d2130']];
/** Dark or light text, whichever can be read on this colour. */
export function inkOn(colour:string){
  const m=/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour);
  if(!m)return undefined;
  const [r,g,b]=m.slice(1).map(x=>{const v=parseInt(x,16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
  return .2126*r+.7152*g+.0722*b>.35?'#1d2130':'#ffffff';
}

export function LayoutNode({data,selected}:{data:any;selected?:boolean}) {
  const kind = data.kind as Kind;
  const asset = kind==='image' ? getAsset(data.asset) : undefined;
  const fill = String(data.colour || '');
  const label = String(data.label || LABELS[kind]);
  const plain = asset || kind==='panel';
  return (
    <div className={`layout-node layout-${kind}${asset?' has-picture':''}${fill?' is-filled':''}`}
      style={{background:fill||undefined,color:String(data.ink||'')||(fill?inkOn(fill):undefined),fontFamily:FONTS[String(data.font)],fontSize:SIZES[String(data.size)]?.[1]}}>
      <NodeResizer isVisible={!!selected} minWidth={kind==='image'?30:60} minHeight={kind==='image'?30:36} keepAspectRatio={!!asset&&asset.group!=='Backgrounds'} lineClassName="fc-resize-line" handleClassName="fc-resize-handle" />
      <MatchHandle kind={kind} />
      {asset && <img src={assetUrl(asset)} alt={label} draggable={false} className={asset.group==='Backgrounds'?'is-cover':undefined}/>}
      {kind === 'image' && !asset && <div className="image-cross" aria-hidden="true" />}
      {kind === 'colour' && <span className="swatch-dot" aria-hidden="true" />}
      {!plain && <span>{label}</span>}
    </div>
  );
}
const nodeTypes = { layout: LayoutNode };
const wireNodeTypes = { layout: WireframeNode };

/** Rows of elements by their real size, so large wireframe parts never overlap. */
function shelfLayout(ns:Node[]):Node[]{
  const gap=36, maxW=960;let x=0,y=0,rowH=0;
  return ns.map(n=>{
    const w=n.width??n.measured?.width??220, h=n.height??n.measured?.height??80;
    if(x>0&&x+w>maxW){x=0;y+=rowH+gap;rowH=0;}
    const pos={x,y:y+24};x+=w+gap;rowH=Math.max(rowH,h+24);
    return {...n,position:pos};
  });
}
const isNote=(n?:Node)=>n?.data.kind==='annotation';
/** Pages, panels and background pictures sit behind everything else. */
const goesBehind=(kind:string,asset?:DesignAsset)=>kind==='section'||kind==='panel'||asset?.group==='Backgrounds';
const DRAG='application/designcraft-kind', DRAG_ASSET='application/designcraft-asset';
const PAD=36;

function Pictures({brief,pick,drag,title}:{brief:string;pick:(a:DesignAsset)=>void;drag?:boolean;title:string}) {
  const {suited,others}=useMemo(()=>assetsFor(brief),[brief]);
  const grid=(list:DesignAsset[])=><div className="asset-grid">{list.map(a=>
    <button key={a.id} type="button" className="asset-tile" title={a.name} aria-label={`${title}: ${a.name}`} draggable={drag} onClick={()=>pick(a)}
      onDragStart={drag?e=>{e.dataTransfer.setData(DRAG_ASSET,a.id);e.dataTransfer.effectAllowed='copy';}:undefined}><img src={assetUrl(a)} alt="" draggable={false} loading="lazy"/></button>)}</div>;
  return <>
    {suited.length>0&&grid(suited)}
    <details className="asset-more" open={suited.length===0}><summary>{suited.length?'More pictures':'All pictures'}</summary>{grid(others)}</details>
  </>;
}

/**
 * `page`: the canvas grows with the design and the page scrolls, so nothing is
 * hidden inside a small box. Otherwise the editor keeps a fixed height.
 */
export default function LayoutBuilder({moduleId,record,update,onStatus,page=false}:{moduleId:LayoutModule;record:SavedRecord;update:(p:Partial<SavedRecord>)=>void;onStatus:(s:{nodeCount:number;passed:boolean})=>void;page?:boolean}) {
  const initial = record.artifactData ?? {nodes:[],edges:[]};
  const [nodes,setNodes,onNodesChange] = useNodesState(initial.nodes as Node[]);
  const [allEdges,setEdges,onEdgesChange] = useEdgesState(initial.edges as Edge[]);
  // A match goes with its annotation or its element, whichever is deleted.
  const edges = useMemo(()=>tidyMatches(nodes,allEdges),[nodes,allEdges]);
  const [selected,setSelected] = useState<string|null>(null);
  const [matching,setMatching] = useState<string|null>(null);
  const [saveState,setSaveState] = useState<'saved'|'saving'|'idle'>('idle');
  const canvas = useRef<HTMLDivElement>(null);
  const {screenToFlowPosition,fitView,setViewport} = useReactFlow();
  const history = useHistory<ArtifactData>();
  const wire = moduleId === 'wireframe';
  const brief = record.customBrief ?? PROJECT_BRIEF;
  const results = useMemo(()=>validateLayout({nodes:nodes as any,edges:edges as any},moduleId,!!record.customBrief),[nodes,edges,moduleId,record.customBrief]);
  const selectedNode = nodes.find(n=>n.id===selected);
  const kinds: (Kind|WireKind)[] = wire ? WIRE_KINDS : VIS_KINDS;
  const snapshot=():ArtifactData=>({nodes:nodes as any,edges:edges as any});
  const commit=()=>history.commit(snapshot());
  const resizing = useRef(false);
  const onChange = (changes:NodeChange[])=>{
    if(changes.some(c=>c.type==='dimensions'&&c.resizing===true)&&!resizing.current){resizing.current=true;commit();}
    if(changes.some(c=>c.type==='dimensions'&&c.resizing===false))resizing.current=false;
    onNodesChange(changes);
  };

  // ---------------------------------------------------------------- names
  const nameOf=useCallback((n:Node)=>{
    const kind=String(n.data.kind);
    const base=(wire?WIRE_LABELS[kind as WireKind]:LABELS[kind as Kind])??'Element';
    const label=String(n.data.label??'').trim();
    const same=nodes.filter(m=>m.data.kind===n.data.kind&&String(m.data.label??'').trim()===label);
    return (label&&label!==base?`${label} (${base.toLowerCase()})`:base)+(same.length>1?` ${same.indexOf(n)+1}`:'');
  },[nodes,wire]);

  // ------------------------------------------------------------- the view
  /** Fits the width of the design; its height decides the height of the canvas. */
  const fitWidth=useCallback((ns:Node[])=>{
    const W=canvas.current?.clientWidth??0;
    if(!W)return;
    if(!ns.length){void setViewport({x:PAD,y:PAD,zoom:1});return;}
    const b=getNodesBounds(ns);
    const zoom=Math.min(1,Math.max(.35,(W-2*PAD)/Math.max(1,b.width)));
    void setViewport({x:(W-b.width*zoom)/2-b.x*zoom,y:PAD-b.y*zoom,zoom});
  },[setViewport]);
  const fit=(ns:Node[]=nodes)=>page?fitWidth(ns):void fitView({padding:.15});
  const ready=useNodesInitialized();
  const latest=useRef(nodes);latest.current=nodes;
  const [width,setWidth]=useState(0);
  useEffect(()=>{
    const el=canvas.current;
    if(!el||typeof ResizeObserver==='undefined')return;
    const ro=new ResizeObserver(()=>setWidth(el.clientWidth));
    ro.observe(el);
    return()=>ro.disconnect();
  },[]);
  // One finger scrolls the page on a phone; two still zoom and move the canvas.
  const [touch]=useState(()=>typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches);
  const measured=ready||nodes.length===0;
  useEffect(()=>{
    if(!width||!measured)return;
    if(page)fitWidth(latest.current);else void fitView({padding:.15});
  // A new element does not move the view; a new size of the page does.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[width,page,measured&&true]);
  const view=useViewport();
  /** After a drag past the top or a side, brings the whole design back. */
  const keepInView=()=>{
    const W=canvas.current?.clientWidth??0, b=getNodesBounds(latest.current);
    const x=view.x+b.x*view.zoom, y=view.y+b.y*view.zoom;
    if(x<0||y<0||y>200||x+b.width*view.zoom>W)fitWidth(latest.current);
  };
  const dragging=useRef(false), tallest=useRef(0);
  const height=useMemo(()=>{
    if(!page||!nodes.length)return 0;
    const b=getNodesBounds(nodes);
    const top=Math.min(200,Math.max(PAD,view.y+b.y*view.zoom));
    const h=Math.round(top+b.height*view.zoom+120);
    // The canvas may grow while something is dragged, and only shrinks after.
    tallest.current=dragging.current?Math.max(tallest.current,h):h;
    return tallest.current;
  },[page,nodes,view]);

  // ------------------------------------------------------------- elements
  const behind=(n:Node)=>goesBehind(String(n.data.kind),getAsset(n.data.asset));
  /**
   * Where a clicked element goes: the first gap down the middle of the page
   * from what is on screen, so elements never land on top of each other.
   */
  const freeSpot=(w:number,h:number)=>{
    const r=canvas.current?.getBoundingClientRect();
    if(!r)return {x:0,y:0};
    const see=screenToFlowPosition({x:r.left+r.width/2,y:Math.max(r.top,90)+30});
    const sheet=nodes.find(behind);
    const b=sheet?getNodesBounds([sheet]):null;
    const taken=nodes.filter(n=>!behind(n)).map(n=>getNodesBounds([n]));
    const x=Math.round((b?b.x+b.width/2:see.x)-w/2);
    const gap=(from:number,to:number)=>{
      for(let y=from;y+h<=to;y+=8)if(!taken.some(t=>x<t.x+t.width+8&&x+w+8>t.x&&y<t.y+t.height+16&&y+h+16>t.y))return y;
      return null;
    };
    const top=b?b.y+24:see.y, end=b?b.y+b.height-16:Infinity;
    return {x,y:Math.round(gap(Math.max(top,see.y),end)??gap(top,end)??gap(Math.max(top,see.y),1e5)??see.y)};
  };
  const right=(ns:Node[])=>{const b=getNodesBounds(ns);return b.x+b.width;};
  const add=(kind:Kind|WireKind,pos?:{x:number;y:number},asset?:DesignAsset)=>{
    commit();
    const id=`layout-${Date.now()}-${Math.random()}`;
    let {w,h}=wire?WIRE_SIZE[kind as WireKind]:VIS_SIZE[kind as Kind];
    if(asset){const k=(asset.group==='Backgrounds'?400:asset.group==='Pictures'?240:asset.group==='Logos'?110:56)/asset.w;w=Math.round(asset.w*k);h=Math.round(asset.h*k);}
    const label=asset?asset.name:wire?(kind==='button'?'Submit':kind==='annotation'?'Explain a design choice here':WIRE_LABELS[kind as WireKind]):kind==='annotation'?'Explain a design choice here':LABELS[kind as Kind];
    // An annotation made while an element is selected is about that element.
    const about=kind==='annotation'&&selectedNode&&!isNote(selectedNode)&&!pos?selectedNode:undefined;
    const notes=nodes.filter(isNote);
    // Annotations go in a column beside the design, level with their element.
    const design=nodes.filter(n=>!isNote(n));
    const at=pos??(goesBehind(kind,asset)?freeSpot(w,0):kind==='annotation'&&design.length?{x:Math.max(right(design)+50,...notes.map(n=>n.position.x)),y:about?.position.y??getNodesBounds(design).y+36}:freeSpot(w,h));
    if(kind==='annotation'&&!pos)while(notes.some(n=>{const o=getNodesBounds([n]);return at.y<o.y+o.height+12&&at.y+h+12>o.y&&at.x<o.x+o.width;}))at.y+=12;
    const node:Node={id,type:'layout',position:at,selected:true,data:{kind,label,...(asset?{asset:asset.id}:{}),...(kind==='colour'?{colour:'#dbe4ff'}:{})},width:w,height:h};
    const next=nodes.map(n=>n.selected?{...n,selected:false}:n);
    setNodes(goesBehind(kind,asset)?[...next.filter(behind),node,...next.filter(n=>!behind(n))]:[...next,node]);
    setSelected(id);
    if(about)setEdges(es=>matchNote(es,id,about.id) as Edge[]);
    // In case it is past the side of the canvas.
    const r=canvas.current?.getBoundingClientRect();
    if(page&&r&&screenToFlowPosition({x:r.right,y:r.top}).x<at.x+w)fitWidth([...nodes,node]);
    setMatching(kind==='annotation'&&!about&&nodes.some(n=>!isNote(n))?id:null);
  };
  const onDragStart=(e:DragEvent,kind:Kind|WireKind)=>{e.dataTransfer.setData(DRAG,kind);e.dataTransfer.effectAllowed='copy';};
  const onDrop=(e:DragEvent)=>{
    e.preventDefault();
    const pos=screenToFlowPosition({x:e.clientX,y:e.clientY});
    const asset=getAsset(e.dataTransfer.getData(DRAG_ASSET));
    const k=e.dataTransfer.getData(DRAG) as Kind|WireKind;
    if(asset)add('image',pos,asset);else if(k)add(k,pos);
  };
  const updateSelected=(patch:any)=>setNodes(ns=>ns.map(n=>n.id===selected?{...n,data:{...n.data,...patch}}:n));
  const choose=(patch:any)=>{commit();updateSelected(patch);};
  const setPicture=(a:DesignAsset)=>{
    const old=getAsset(selectedNode?.data.asset);
    const label=String(selectedNode?.data.label??'');
    choose({asset:a.id,...(label===LABELS.image||label===old?.name?{label:a.name}:{})});
  };
  const remove=()=>{if(!selected)return;commit();setNodes(ns=>ns.filter(n=>n.id!==selected));setSelected(null);setMatching(null);};

  // ------------------------------------------------------------- matching
  const match=(note:string,target:string|null)=>{commit();setEdges(matchNote(edges,note,target) as Edge[]);setMatching(null);};
  const onConnect=(c:Connection)=>{if(canMatch(nodes,c.source,c.target))match(c.source,c.target);};
  useEffect(()=>{
    if(!matching)return;
    const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setMatching(null);};
    window.addEventListener('keydown',esc);
    return()=>window.removeEventListener('keydown',esc);
  },[matching]);
  const target=edges.find(e=>e.source===selected)?.target;
  const notesHere=edges.filter(e=>e.target===selected).map(e=>nodes.find(n=>n.id===e.source)).filter((n):n is Node=>!!n);

  // --------------------------------------------------------------- saving
  const save=useCallback(()=>{
    setSaveState('saving');
    update({artifactData:{nodes:nodes as any,edges:edges as any}});
    setTimeout(()=>setSaveState('saved'),180);
  },[nodes,edges,update]);
  useEffect(()=>{save();},[save]);
  useEffect(()=>onStatus({nodeCount:nodes.length,passed:layoutChecklistPassed(results)}),[nodes.length,results,onStatus]);
  const reset=()=>{if(confirm('Start this design again? Your current layout will be cleared.')){commit();setNodes([]);setEdges([]);setMatching(null);update({artifactData:{nodes:[],edges:[]}})}};
  const restore=(s:ArtifactData)=>{setNodes(s.nodes as any);setEdges(s.edges as any);setMatching(null);};
  const arrange=()=>{commit();const next=wire?shelfLayout(nodes):nodes.map((n,i)=>({...n,position:{x:80+(i%3)*300,y:70+Math.floor(i/3)*150}}));setNodes(next);setTimeout(()=>fit(next),50);};

  const kind=String(selectedNode?.data.kind??'');
  const styled=!wire&&kind!=='annotation'&&!getAsset(selectedNode?.data.asset);
  const written=styled&&kind!=='panel'&&kind!=='image';
  const canAnnotate=selectedNode&&!isNote(selectedNode);
  return <>
    <BuilderToolbar moduleId={moduleId} undo={()=>{const s=history.undo(snapshot());if(s)restore(s)}} redo={()=>{const s=history.redo(snapshot());if(s)restore(s)}} canUndo={history.canUndo} canRedo={history.canRedo}
      onAutoLayout={arrange} onFit={()=>fit()}
      onSave={save} onReset={reset} nodes={nodes} saveState={saveState}
      helpText={(wire?'Drag a component from the left. Select it to change its label, and drag its corners to resize it.':'Drag an element or a picture from the left, then select it to change its words, colour and font. Drag its corners to resize it.')+' Drag the dot on an annotation to the element it is about.'} />
    <div className={'builder layout-builder'+(page?' is-page':'')}>
      <aside className="builder-left">
        <div className="builder-brief"><div className="panel-h">Project brief</div><p className="small">{brief}</p></div>
        <div className="panel-h">Elements</div>
        <div className="palette-list">{kinds.map(k=>wire
          ?<button key={k} className="palette-item" draggable onDragStart={e=>onDragStart(e,k)} onClick={()=>add(k)} data-tip={WIRE_HINTS[k as WireKind]} aria-label={`Add ${WIRE_LABELS[k as WireKind]}: ${WIRE_HINTS[k as WireKind]}`}><WireGlyph kind={k as WireKind}/><span>{WIRE_LABELS[k as WireKind]}</span></button>
          :<button key={k} className="palette-item" draggable onDragStart={e=>onDragStart(e,k)} onClick={()=>add(k)}><Plus size={15}/><span>{LABELS[k as Kind]}</span></button>)}</div>
        {!wire&&<><div className="panel-h">Pictures</div><p className="small muted asset-hint">Drag one onto your design.</p><Pictures brief={brief} pick={a=>add('image',undefined,a)} drag title="Add picture"/></>}
        <div className="note small">{wire?'Wireframes show layout only: wavy lines for text, a box with a cross for images, no colour. Use each label to say what the element is for.':'Show how the finished product will look. Add annotations that explain your size, position, font and colour choices, and match each one to its element.'}</div>
      </aside>
      <div className={'builder-canvas'+(matching?' is-matching':'')} ref={canvas} style={height?{minHeight:height}:undefined} onDrop={onDrop} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'}}>
        {matching&&<div className="match-layer"><div className="match-banner" role="status"><Link2 size={16} aria-hidden="true"/><span>Click the element this annotation is about.</span><button type="button" className="btn btn-secondary btn-sm" onClick={()=>setMatching(null)}>Not now</button></div></div>}
        <ReactFlow nodes={nodes} edges={edges} onNodesChange={onChange} onEdgesChange={(c:EdgeChange[])=>onEdgesChange(c)} nodeTypes={wire?wireNodeTypes:nodeTypes} edgeTypes={noteEdgeTypes} elevateNodesOnSelect={false}
          onConnect={onConnect} isValidConnection={c=>canMatch(nodes,c.source??null,c.target??null)} connectionRadius={4}
          onNodeClick={(_,n)=>{if(matching&&canMatch(nodes,matching,n.id))match(matching,n.id);}}
          onBeforeDelete={async x=>{commit();return x;}}
          onSelectionChange={({nodes:s})=>setSelected(s[0]?.id??null)}
          onNodeDragStart={()=>{dragging.current=true;commit();}} onNodeDragStop={()=>{dragging.current=false;setNodes(ns=>[...ns]);if(page)setTimeout(keepInView,0);}}
          {...(page?{zoomOnScroll:false,preventScrolling:false,autoPanOnNodeDrag:false,panOnDrag:!touch,minZoom:.35}:{})}
          proOptions={{hideAttribution:true}}>
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#d8dce8"/>
        </ReactFlow>
      </div>
      <aside className="builder-right"><div className="builder-right-in">
        <div className="panel-h">Properties</div>
        {selectedNode ? <>
          {(wire||kind!=='annotation')&&<p className="small muted" style={{marginBottom:4}}>{(wire?WIRE_LABELS[kind as WireKind]:LABELS[kind as Kind])??'Element'}</p>}
          <label className="field-label" htmlFor="layout-label">{kind==='annotation'?'Annotation text':kind==='button'?'Button label':wire?'Label (what it is for)':kind==='image'||kind==='panel'?'What it shows':'Words'}</label>
          <textarea id="layout-label" className="text-input" rows={3} value={String(selectedNode.data.label??'')} onFocus={commit} onChange={e=>updateSelected({label:e.target.value})}/>
          {wire&&kind!=='button'&&kind!=='annotation'&&<p className="small muted">The label appears above the element. Text on the page itself is drawn as wavy lines.</p>}
          {kind==='annotation'&&<>
            <label className="field-label" htmlFor="layout-match">This annotation is about</label>
            <select id="layout-match" className="text-input" value={target??''} onChange={e=>match(selectedNode.id,e.target.value||null)}>
              <option value="">Choose an element</option>
              {nodes.filter(n=>!isNote(n)).map(n=><option key={n.id} value={n.id}>{nameOf(n)}</option>)}
            </select>
            <button type="button" className="btn btn-secondary btn-sm match-btn" onClick={()=>setMatching(selectedNode.id)} disabled={!nodes.some(n=>!isNote(n))}><Link2 size={14}/> Pick it on the canvas</button>
          </>}
          {canAnnotate&&<div className="match-box">
            {notesHere.length>0&&<p className="small">{notesHere.length===1?'1 annotation is':`${notesHere.length} annotations are`} matched to this element.</p>}
            <button type="button" className="btn btn-secondary btn-sm match-btn" onClick={()=>add('annotation')}><MessageSquarePlus size={14}/> Annotate this element</button>
          </div>}
          {styled&&<>
            <div className="field-label">{kind==='panel'||kind==='image'?'Colour':'Background colour'}</div>
            <div className="colour-row" role="group" aria-label="Background colour">{COLOURS.map(([name,c])=><button key={c} type="button" title={name} aria-label={name} aria-pressed={selectedNode.data.colour===c} style={{background:c}} onClick={()=>choose({colour:c})}/>)}
              <input type="color" aria-label="Another colour" value={String(selectedNode.data.colour||'#ffffff')} onFocus={commit} onChange={e=>updateSelected({colour:e.target.value})}/></div>
            {!!selectedNode.data.colour&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>choose({colour:''})}>No colour</button>}
          </>}
          {written&&<div className="type-row">
            <label className="field-label">Font<select className="text-input" value={String(selectedNode.data.font??'')} onChange={e=>choose({font:e.target.value||undefined})}><option value="">Standard</option>{Object.keys(FONTS).map(f=><option key={f}>{f}</option>)}</select></label>
            <label className="field-label">Text size<select className="text-input" value={String(selectedNode.data.size??'')} onChange={e=>choose({size:e.target.value||undefined})}><option value="">Standard</option>{Object.entries(SIZES).map(([k,[n]])=><option key={k} value={k}>{n}</option>)}</select></label>
            <label className="field-label">Text colour<input type="color" value={String(selectedNode.data.ink||(selectedNode.data.colour&&inkOn(String(selectedNode.data.colour)))||'#1d2130')} onFocus={commit} onChange={e=>updateSelected({ink:e.target.value})}/></label>
          </div>}
          {!wire&&kind==='image'&&<><div className="field-label">Picture</div><Pictures brief={brief} pick={setPicture} title="Use picture"/>
            {!!selectedNode.data.asset&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>choose({asset:undefined})}>Use an empty placeholder</button>}</>}
          <button className="btn btn-danger btn-sm" style={{marginTop:12}} onClick={remove}><Trash2 size={14}/> Delete element</button>
        </>:<p className="small muted">Select an element to edit it.</p>}
        {record.supportLevel!=='independent'&&<><div className="panel-h">Live checklist</div><ChecklistPanel results={results} compact/></>}
      </div></aside>
    </div>
  </>;
}
