import { useWorkspace } from '../../data/workspace';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { StepProps } from '../Journey';
import { mindmapLearnTabs, LearnTab } from '../../content/mindmap';
import { flowchartLearnTabs } from '../../content/flowchart';
import { FlowchartSequenceExample, FlowchartSymbolGuide } from '../FlowchartLearnVisuals';
import { visualisationLearnTabs, wireframeLearnTabs } from '../../content/layoutTools';
import { LearningResources } from '../LearningResources';
import { GlossaryContent } from '../Glossary';
import { ExamPractice } from '../ExamPractice';

export default function LearnStep({ moduleId, setCanContinue }: StepProps) {
  const { storage: localStorage } = useWorkspace();
  const tabs: LearnTab[] =
    moduleId === 'mindmap' ? mindmapLearnTabs :
    moduleId === 'flowchart' ? flowchartLearnTabs :
    moduleId === 'visualisation' ? visualisationLearnTabs : wireframeLearnTabs;
  const [active, setActive] = useState(tabs[0].id);
  const [visited, setVisited] = useState<Set<string>>(() => {try {const saved=JSON.parse(localStorage.getItem(`designcraft.read.v1.${moduleId}`)||'[]');return new Set([tabs[0].id,...(Array.isArray(saved)?saved.filter(x=>typeof x==='string'):[])]);}catch{return new Set([tabs[0].id]);}});
  const [readError,setReadError] = useState(false);

  useEffect(() => { setCanContinue(true); }, [setCanContinue]);

  const tab = tabs.find((t) => t.id === active)!;
  return (
    <div className="card card-pad">
      <div className="eyebrow"><BookOpen size={12} style={{ verticalAlign: '-1px' }} /> Read and Learn</div>
      <h2>{moduleId === 'mindmap' ? 'Mind maps' : moduleId === 'flowchart' ? 'Flowcharts' : moduleId === 'visualisation' ? 'Visualisation diagrams' : 'Wireframes'}: what, when and why</h2>
      <p className="muted small">Work through each section below. Short sections, no walls of text — take what you need into the builder.</p>
      <div className="tabs" role="tablist" aria-label="Learning sections">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === active}
            className={`tab ${t.id === active ? 'active' : ''}`}
            onClick={() => { setActive(t.id); const next=new Set(visited).add(t.id);setVisited(next);try{localStorage.setItem(`designcraft.read.v1.${moduleId}`,JSON.stringify([...next]));setReadError(false);}catch{setReadError(true);} }}
          >
            {t.title}{visited.has(t.id) && t.id !== active ? ' ✓' : ''}
          </button>
        ))}
      </div>
      {moduleId === 'mindmap' && ['definition','components','comparison'].includes(active) &&
        <MapPractice key={active} problem={active === 'comparison'} />}
      <GlossaryContent><div role="tabpanel" aria-label={tab.title}>
        {tab.blocks.map((b, i) => (
          <div key={i}>
            {b.heading && <h3>{b.heading}</h3>}
            {b.text && <p>{b.text}</p>}
            {b.bullets && <ul>{b.bullets.map((x, j) => <li key={j}>{x}</li>)}</ul>}
            {b.visual === 'flowchart-symbols' && <FlowchartSymbolGuide />}
            {b.visual === 'flowchart-sequence' && <FlowchartSequenceExample />}
            {b.note && <div className="note">{b.note}</div>}
          </div>
        ))}
      </div></GlossaryContent>
      <p className="small muted" style={{ marginTop: 8, marginBottom: 0 }}>
        Sections read: {visited.size} of {tabs.length}
      </p>
      {readError && <p className="feedback bad" role="alert">Reading progress could not be saved on this browser.</p>}
      <LearningResources key={moduleId} tool={moduleId} />
      <details className="read-more"><summary>Check this topic: five R050-style MCQs</summary><ExamPractice key={moduleId} tool={moduleId}/></details>
    </div>
  );
}

const maps = [
  [['Sports day website'], ['Events','Sprint','Relay','Long jump'], ['Location','Map','Address','Directions'],
   ['Timetable','Start time','Breaks','Finish time'], ['Participants','Students','Teachers','Parents']],
  [['Reduce queues at sports day'], ['Before arrival','Online sign-up','Send tickets','Share a map'],
   ['At the gate','Scan tickets','Add a gate','Separate lanes'], ['Stagger entry','Assign slots','Text reminders','Group by year'],
   ['Guide visitors','Add signs','Train helpers','Mark routes']]
];
const roles = ['Central idea','Main node','Sub-node'];
const fills = ['#214ed4','#dcfce7','#fff1bd'];
const borders = ['#214ed4','#15803d','#b45309'];
const choices = ['Central theme','Linking line','Placeholder','Sub-node'];
const correct = ['Linking line','Sub-node','Central theme'];

function MapPractice({problem}: {problem:boolean}) {
  const {projects} = useWorkspace();
  const navigate = useNavigate();
  const [mode, change] = useState(problem ? 1 : 0);
  const [stage, reveal] = useState(1);
  const [labels, show] = useState(false);
  const [quiz, test] = useState(false);
  const [answers, answer] = useState(['','','']);
  const [marked, mark] = useState(false);
  const [feedback, tell] = useState('');
  const [error, warn] = useState('');
  const [root,...groups] = maps[mode];
  const title = root[0];
  const brief = mode ? 'Explore different ways to reduce queues. Add an action to one possible solution.' :
    'Organise the content of a sports day website. Add a detail to one section.';
  const items = [{id:'central',parent:'',label:title,x:540,y:268,k:0}];
  groups.forEach(([label,...details],i)=>{
    const id = 'main'+i;
    const y = i%2 ? 404 : 132;
    items.push({id,parent:'central',label,x:i<2?305:775,y,k:1});
    details.forEach((name,j)=>items.push({id:id+'-'+j,parent:id,label:name,x:i<2?96:984,y:y+(j-1)*76,k:2}));
  });
  function edit() {
    try {
      const p = projects.create(title,'mindmap',brief);
      projects.save({...p,record:{...p.record,selectedMindMapType:mode?'tunnel':'library',
        artifactData:{
          nodes:items.map(({id,label,k,x,y})=>({id,type:'mind',position:{x:x*1.4,y:y*1.5},
            data:{label,kind:['central','main','sub'][k],color:borders[k],icon:null}})),
          edges:items.slice(1).map(n=>({id:'edge-'+n.id,source:n.parent,target:n.id}))
        }}});
      navigate('/projects/'+p.id);
    } catch {warn('Could not save this copy. Check browser storage and My Projects before retrying.');}
  }
  const visible = items.filter(n=>n.k<=stage);
  const score = answers.filter((a,i)=>a===correct[i]).length;
  return <section className="card card-pad" aria-label="Explore a mind map">
    <style>{`
      .map-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
      .map-paper{overflow:auto;background:radial-gradient(#dbe1ec 1px, transparent 1px) 0 0/20px 20px,#fff;margin:14px 0}
      .map-paper svg{display:block;min-width:900px;width:100%}
      .map-paper g[role=button]{cursor:pointer}
      .map-paper g[role=button]:focus rect{stroke:#111;stroke-width:5}
      @media(prefers-reduced-motion:no-preference){
        @keyframes mapAppear{from{opacity:0}to{opacity:1}}
        .map-paper g,.map-paper path{animation:mapAppear .45s ease-out}
      }
    `}</style>
    <div className="map-row">{['Library','Tunnel Timeline'].map((name,i)=>
      <button key={name} className={'btn '+(mode===i?'btn-primary':'btn-secondary')} aria-pressed={mode===i}
        onClick={()=>{change(i);reveal(1);test(false);tell('');warn('');}}>{name}</button>)}</div>
    <h3>{title}</h3><p>{brief}</p>
    {!quiz && <div className="map-row">
      {['Central idea','Add main nodes','Show sub-nodes'].map((name,i)=>
        <button key={name} className={'btn '+(stage===i?'btn-primary':'btn-secondary')} aria-pressed={stage===i}
          onClick={()=>{reveal(i);tell('');}}>{i+1}. {name}</button>)}
      <label><input type="checkbox" checked={labels} onChange={e=>show(e.target.checked)}/> Show labels</label>
    </div>}
    {quiz ? <p><strong>Identify A, B and C. [3 marks]</strong> Choose one term for each. One term is spare.</p> :
      <p>{stage===0?'What is the whole map about?':stage===1?'Select a main node. Which idea does it connect to?':'Select a sub-node. Which main node does it develop?'}</p>}
    <div className="map-paper" tabIndex={0} role="region" aria-label="Mind map. Scroll sideways on smaller screens.">
      <svg viewBox="0 0 1080 536" aria-label={title}>
        {visible.slice(1).map(n=>{
          const p=items.find(a=>a.id===n.parent)!;
          const d=n.x<p.x?-1:1;
          const start=p.x+d*(p.k?86:116),end=n.x-d*86,mid=(start+end)/2;
          return <path key={'line'+n.id} d={`M${start} ${p.y} C${mid} ${p.y} ${mid} ${n.y} ${end} ${n.y}`} fill="none" stroke="#8294aa" strokeWidth="3"/>;
        })}
        {visible.map(n=>{
          const tagged=labels&&!quiz;
          const select=()=>tell(n.k===0?'Central idea — the whole map is about '+title+'.':
            (n.k===stage?'Correct. ':'Look again. ')+n.label+' is a '+roles[n.k].toLowerCase()+' connected to '+items.find(a=>a.id===n.parent)?.label+'.');
          return <g key={n.id} transform={`translate(${n.x} ${n.y})`} role={quiz?'img':'button'} aria-label={n.label}
            tabIndex={quiz?undefined:0} onClick={quiz?undefined:select} onKeyDown={e=>{if(!quiz&&(e.key==='Enter'||e.key===' ')){e.preventDefault();select();}}}>
            <rect x={n.k?-86:-116} y="-30" width={n.k?172:232} height="60" rx="14" fill={fills[n.k]} stroke={borders[n.k]} strokeWidth="2"/>
            <text textAnchor="middle" fill={n.k?'#163631':'white'} fontWeight="600" fontSize={n.k?18:16}>
              {tagged&&<tspan x="0" y="-8" fontSize="13">{roles[n.k]}</tspan>}
              <tspan x="0" y={tagged?15:6}>{n.label}</tspan>
            </text>
          </g>;
        })}
        {labels&&!quiz&&stage>0&&<text x="455" y="182" fill="#334155" fontSize="15">Linking line</text>}
        {quiz&&[['A',408,200],['B',96,82],['C',540,238]].map(([letter,x,y])=>
          <g key={letter}><circle cx={x} cy={y} r="16" fill="#172554"/><text x={x} y={y} dy="6" textAnchor="middle" fill="white" fontWeight="bold">{letter}</text></g>)}
      </svg>
    </div>
    <p aria-live="polite">{feedback}</p>
    {quiz && <div className="map-row">{answers.map((value,i)=><label key={i}>{'ABC'[i]} <select value={value} disabled={marked}
      onChange={e=>answer(answers.map((v,j)=>i===j?e.target.value:v))}><option value="">Choose…</option>
      {choices.map(c=><option key={c}>{c}</option>)}</select>{marked&&(value===correct[i]?' ✓':' → '+correct[i])}</label>)}
      <button className="btn btn-primary" disabled={answers.includes('')} onClick={()=>{if(marked)answer(['','','']);mark(!marked);}}>{marked?'Try again':'Check answers'}</button>
    </div>}
    {quiz&&marked&&<p role="status">{score}/3. A connects two ideas. B adds detail to {groups[0][0]}. C gives the whole map its focus.</p>}
    <div className="map-row">
      <button className="btn btn-secondary" onClick={()=>{test(!quiz);reveal(2);tell('');mark(false);answer(['','','']);}}>{quiz?'Back to example':'Check your understanding'}</button>
      {!quiz&&<button className="btn btn-primary" onClick={edit}>Open full copy in editor</button>}
    </div>
    {!quiz && <TypeRecall/>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}

function TypeRecall(){
  const [values,setValues]=useState(['','','']);
  const [checked,check]=useState(false);
  const types=['Library','Tunnel Timeline','Presentation'];
  const normal=(s:string)=>s.toLowerCase().replace(/mind[ -]?maps?/g,'').replace(/[ -]/g,'').trim();
  const hits=types.filter(t=>values.some(v=>normal(v)===normal(t)));
  return <details style={{marginTop:16}}><summary>Identify three types of mind map. [3 marks]</summary>
    <p>Enter one type in each box. Each distinct correct type earns one mark.</p>
    <div className="map-row">{values.map((v,i)=><input key={i} aria-label={'Type '+(i+1)} value={v}
      onChange={e=>{check(false);setValues(values.map((old,j)=>i===j?e.target.value:old));}}/>)}
      <button className="btn btn-secondary" onClick={()=>check(true)}>Mark my answers</button></div>
    {checked&&<p role="status">{hits.length}/3. {types.map(t=>(hits.includes(t)?'✓ ':'Missing — ')+t).join(' · ')}. A Library map organises information, a Tunnel Timeline explores solutions and a Presentation map plans what to present.</p>}
  </details>;
}
