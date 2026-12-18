import { useWorkspace } from '../data/workspace';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AttemptResult } from '../types';
import { prepareQuiz, scoreQuiz } from '../logic/quiz';
import { finalBank, PracticeQuestion, practiceBanks } from '../content/examPractice';
import { ProjectTool, toolNames, downloadJSON } from '../data/projects';
import { GlossaryText } from './Glossary';
interface Progress { version:1; draft:Record<string,string>; attempts:AttemptResult[]; reviewing:boolean; }
export function ExamPractice({tool,final=false}:{tool:ProjectTool;final?:boolean}) {
  const { storage: localStorage } = useWorkspace();
  const key=`designcraft.practice.v1.${final?'final':tool}`;
  const [error,setError]=useState('');
  const [corrupt,setCorrupt]=useState(false);
  const [progress,setProgress]=useState<Progress>(()=>{try{const raw=localStorage.getItem(key);if(!raw)return {version:1,draft:{},attempts:[],reviewing:false};const p=JSON.parse(raw);if(p.version!==1||!p.draft||!Array.isArray(p.attempts))throw Error();return p;}catch{setCorrupt(true);return {version:1,draft:{},attempts:[],reviewing:false};}});
  const bank:PracticeQuestion[]=final?finalBank:practiceBanks[tool];
  const questions=useMemo(()=>prepareQuiz(bank,2300+progress.attempts.length),[bank,progress.attempts.length]);
  const complete=bank.every(q=>q.options.includes(progress.draft[q.id]));
  const latest=progress.attempts[progress.attempts.length-1];
  const review=progress.reviewing&&latest;
  function save(next:Progress){setProgress(next);if(corrupt){setError('An older result could not be read. It has not been overwritten. Download this attempt to keep it.');return;}try{localStorage.setItem(key,JSON.stringify(next));setError('');}catch{setError('Results are only in this open page: browser storage is unavailable or full. Download them before leaving.');}}
  return <section className="exam-practice card card-pad"><div className="eyebrow">{final?'End-of-module assessment':'R050 exam-style practice'}</div><h2>{final?'Design tools: final check':`${toolNames[tool]}: five MCQs`}</h2><p className="small muted">Direct questions, no scenarios. Original MCQ adaptations of the supplied OCR R050 papers, with supplementary practice where needed. Not an official OCR paper or grade.</p>
    {(error||corrupt)&&<p role="alert" className="feedback bad">{error||'Existing practice data could not be read. It is being preserved.'}</p>}
    {review?<><p className="note"><strong>Latest: {latest.score}/{latest.total}</strong> · First: {progress.attempts[0].score}/{progress.attempts[0].total} · Attempts: {progress.attempts.length}</p>{bank.map(q=><div className="review-q" key={q.id}><strong>{q.prompt}</strong><p>Your answer: {latest.answers[q.id] || 'No answer'} · {latest.answers[q.id]===q.options[q.answer]?'Correct':'Incorrect'}</p><p>Correct answer: {q.options[q.answer]}</p><p><GlossaryText text={q.explanation}/></p><small className="muted">{q.source}</small></div>)}<Link className="btn btn-secondary" to={`/resources?tool=${tool}`}>Review visual examples</Link><button className="btn btn-primary" onClick={()=>save({...progress,draft:{},reviewing:false})}>Try again</button></>:<><p>{bank.length} questions. Answers are revealed after submission. Your selections save on this browser.</p>{questions.map((q,i)=><fieldset className="practice-question" key={q.id}><legend>{i+1}. {q.prompt}</legend>{q.shuffledOptions.map(o=><label key={o} className={`option-row ${progress.draft[q.id]===o?'selected':''}`}><input type="radio" name={`${key}-${q.id}`} checked={progress.draft[q.id]===o} onChange={()=>save({...progress,draft:{...progress.draft,[q.id]:o}})}/>{o}</label>)}</fieldset>)}<button className="btn btn-primary" disabled={!complete} onClick={()=>save({...progress,attempts:[...progress.attempts,scoreQuiz(bank,progress.draft)],reviewing:true})}>Submit MCQs</button></>}
    {progress.attempts.length>0&&<details className="read-more"><summary>Attempt history</summary><ol>{progress.attempts.map((a,i)=><li key={`${a.at}-${i}`}>{new Date(a.at).toLocaleString('en-GB')} — {a.score}/{a.total}</li>)}</ol></details>}
    <button className="btn btn-ghost" onClick={()=>downloadJSON({format:'designcraft-practice-results',tool:final?'final':tool,...progress},`DesignCraft-${final?'final':tool}-results.json`)}>Download results and selections</button>
  </section>;
}
export default function AssessmentPage(){return <div className="page"><details id="tools-paper" className="read-more"><summary>J836 · R050 full practice paper — 70 marks</summary><ToolLibraryPaper/></details><ExamPractice tool="mindmap" final/></div>;}

const sections = [
  ['Planning a screen',[
    ['Which plan shows where controls sit before colours and fonts are chosen?', 'Wireframe','Flowchart','Mind map','A wireframe lays out the screen.'],
    ['Which flowchart symbol represents a yes/no choice?', 'Diamond','Rectangle','Oval','A decision splits the route.'],
    ['Which mind map explores routes towards solving a problem?', 'Tunnel Timeline','Presentation','Library','Each branch can develop a possible solution.'],
    ['A designer needs to show the intended appearance of a poster. Which plan fits?', 'Visualisation diagram','Flowchart','Test plan','The designer can show colours, images and lettering.']
  ]],
  ['Using an interface',[
    ['Which action uses gesture input?', 'Pinching to zoom','Speaking a command','Typing a code','The device interprets the movement of two fingers.'],
    ['Which adjustment helps distinguish text from its background?', 'Increase contrast','Reduce spacing','Hide labels','Contrast makes the characters stand out.'],
    ['Which test gives direct evidence that new visitors can find Help?', 'Observe first-time users','Check file sizes','Check broken links','Watch how people complete the task.'],
    ['A button works on a tablet but disappears on a phone. What should be checked first?', 'Screen dimensions','Storage capacity','Speaker volume','The layout may exceed the smaller display.']
  ]],
  ['Data and checks',[
    ['Which type preserves the first zero in locker code 0048?', 'Text','Integer','Boolean','A code is an identifier. All four characters matter.'],
    ['Which type suits a value restricted to true or false?', 'Boolean','Real','Date','There are only two possible states.'],
    ['Which check rejects 12 when the permitted values run from 1 to 10?', 'Range','Presence','Length','The value exceeds the upper limit.'],
    ['Which is secondary research for a new project?', 'Reading a published study','Running interviews','Observing customers','Someone else already collected the information.']
  ]],
  ['Protecting information',[
    ['An email impersonates a supplier to trick staff into revealing passwords. Name the threat.', 'Phishing','Packet loss','Hardware failure','The message uses deception to obtain information.'],
    ['Which measure helps recover files after deletion?', 'A tested backup','A screen lock','A privacy filter','A separate copy allows restoration.'],
    ['Which is a physical security measure?', 'Locked cabinet','Encryption','Access permissions','A lock physically restricts access.'],
    ['Which control lets assistants view records without changing them?', 'Read-only permissions','Automatic updates','Compression','Permissions restrict the actions a user can perform.']
  ]],
  ['Connections and connected devices',[
    ['Which connection suits a nearby wireless headset without a router?', 'Bluetooth','Ethernet','HDMI','Bluetooth links nearby devices wirelessly.'],
    ['Which connects a desktop to a switch using a cable?', 'Ethernet','Wi-Fi','NFC','Ethernet supports wired local connections.'],
    ['Which component measures the temperature in a connected greenhouse?', 'Sensor','Motor','Speaker','A sensor collects readings from the environment.'],
    ['Which action is machine-to-machine communication?', 'A sensor sends a reading to a controller','A gardener reads a display','Two gardeners exchange messages','Devices exchange data without a person passing it on.']
  ]]
] as const;

const longTasks = [
  ['Research',4,'Volunteers want to know why residents abandon reservations. Explain one benefit and one limitation of interviewing people at the collection desk.',
   'Award one mark per point and one per linked consequence. A volunteer can ask follow-up questions (1) to locate the precise step visitors found confusing (1). Desk visitors have reached collection (1), so residents who abandoned a booking at home may be missed (1).'],
  ['Screen design',4,'Residents reserve equipment outdoors on small phones. Explain two changes that would make the booking screen easier to use.',
   'Two distinct pairs. High contrast (1) makes dates readable in bright sunlight (1). Large, spaced buttons (1) reduce accidental selection of the wrong tool on a narrow screen (1).'],
  ['Testing',4,'The team must check that unavailable tools cannot be booked and that a new visitor can reserve a drill. Describe one technical test and one user test. Give an expected result for each.',
   'Try reserving an already booked drill for the same slot (1). The system should refuse the second booking (1). Ask a first-time visitor to reserve an available drill without guidance (1). They should reach confirmation with the right date and tool unaided (1).'],
  ['Choosing data types',4,'Each reservation stores a tool reference such as TL-007 and the number of whole days requested. Identify a suitable data type for each and justify both choices.',
   'Text or string (1) preserves letters, punctuation and zeros in TL-007 (1). Integer (1) represents whole days without fractions (1).'],
  ['Validation',4,'Loan duration is compulsory and must be between 1 and 7 days inclusive. Explain how two different checks handle a blank entry and an entry of 9.',
   'A presence check (1) rejects a missing duration so the booking cannot proceed with a blank field (1). A range check (1) rejects 9 because it exceeds 7 (1). A valid value can still be the wrong choice for the resident.'],
  ['Security',4,'A volunteer tablet containing borrower details goes missing. Explain two controls that could have been configured beforehand to protect those details.',
   'Two control–effect pairs. Automatic locking (1) prevents someone opening the unattended session without authentication (1). Device encryption (1) makes extracted records unreadable without the key (1). Backups alone do not prevent disclosure.'],
  ['Connectivity',4,'Volunteers move between shelves with tablets. Explain one advantage and one limitation of using Wi-Fi in the store.',
   'Mobility (1) lets staff update loans beside the shelves without a cable (1). Metal shelving can weaken the signal (1), delaying stock updates and leaving an item appearing available (1).'],
  ['Connected lockers',5,'Residents can collect tools from smart lockers. Identify a sensor that detects whether a door is closed. Explain how the system could alert a volunteer if a door stays open, and why that alert would be useful.',
   'Door contact sensor (1). The controller checks how long the open signal lasts (1) and sends a message with the locker number after a set delay (1). A volunteer can locate and close that locker (1), reducing the risk of someone taking the reserved tool (1).'],
  ['Design task',8,'Create a Library mind map planning the tool reservation screen. Show how a resident chooses equipment, checks availability, selects a collection point and confirms a request. Develop each branch with screen details.',
   'Content, up to 4. Award one per developed area, for example equipment → drill image, availability → open dates, collection → locker list, confirmation → booking reference. Organisation, up to 4. A relevant central idea, distinct main branches, clear parent–child links and readable placement without ambiguous overlaps each earn one mark. Accept equivalent designs.'],
  ['Extended response',9,'The library is considering replacing staffed collection with smart lockers. Discuss the effect on residents and volunteers. Consider convenience, accessibility and reliability. Recommend what the library should do and justify your decision.',
   '0 for no relevant content. 1–3 for relevant points with limited development. 4–6 for linked consequences applied to the library with some consideration of different users. 7–9 for sustained discussion of trade-offs for both groups and a supported judgement. Choose within the band by depth and accuracy. Example: Evening collection helps shift workers and reduces desk queues. A failed code could leave a resident stranded when no volunteer is present. Some users may need help lifting tools or reading the display. I would keep a staffed weekly session and offer lockers for smaller items, with a contact number for failed collections.']
] as const;

type PaperDraft = {responses:Record<string,string>; project?:string; review?:boolean};
function ToolLibraryPaper(){
  const {storage,projects}=useWorkspace();
  const key='designcraft.r050.tools.v1';
  const [issue,setIssue]=useState('');
  const [draft,setDraft]=useState<PaperDraft|null>(()=>{
    try{
      const raw=storage.getItem(key);
      if(!raw)return {responses:{}};
      const d=JSON.parse(raw);
      return d?.responses && typeof d.responses==='object' ? d : null;
    }catch{return null;}
  });
  if(!draft)return <p role="alert">Practice draft unavailable. Check browser storage before continuing.</p>;
  const {responses,review,project}=draft;
  function save(next:PaperDraft){
    setDraft(next);
    try{storage.setItem(key,JSON.stringify(next));setIssue('');}
    catch{setIssue('Draft could not be saved. Download your work before leaving.');}
  }
  const write=(id:string,value:string)=>save({...draft,responses:{...responses,[id]:value}});
  const score=sections.reduce((sum,[,rows],i)=>sum+rows.filter((row,j)=>responses['a'+(4*i+j)]===row[1]).length,0);
  function startMap(){
    try{
      const p=projects.create('Tool reservation screen','mindmap',longTasks[8][2]);
      save({...draft,project:p.id});
    }catch{setIssue('Could not create a project. Check browser storage.');}
  }
  function download(){
    try{
      const drawing=project?projects.get(project)?.record.artifactData:undefined;
      downloadJSON({paper:key,...draft,drawing,sectionA:review?score:undefined},'ITCraftLab-R050-tools.json');
      if(project&&!drawing)setIssue('Drawing unavailable. Only written responses were exported.');
    }catch{setIssue('Export failed. Check the saved drawing in My Projects.');}
  }
  return <section className="card card-pad">
    <h2>R050 exam practice · The tool library</h2>
    <p>Original ITCraft Lab practice • 70 marks • Suggested time 90 minutes</p>
    <p>Answer all questions. Your draft saves in this browser. Open the drawing in a new tab and return here when finished. Check your answers at the end.</p>
    {review&&<p role="status"><strong>Section A: {score}/20.</strong> Use the guidance below to assess Section B out of 50 separately. Other well-supported answers can earn credit.</p>}
    {issue&&<p role="alert">{issue}</p>}
    <h3>Section A · Short questions [20]</h3>
    {sections.map(([title,rows],i)=><fieldset key={title} style={{marginBlock:18,minWidth:0}}>
      <legend><strong>{title} [4]</strong></legend>
      {rows.map(([q,right,x,y,why],j)=>{
        const n=i*4+j,id='a'+n;
        const options:string[]=[x,y];
        options.splice([1,0,2,2,0,1,2,1,0,2,1,0,0,2,1,1,0,2,0,1][n],0,right);
        return <div key={id} style={{marginBlock:16}}>
          <label>{n+1}. {q} [1]
            <select className="text-input" style={{display:'block',maxWidth:'100%'}} value={responses[id]||''} disabled={review} onChange={e=>write(id,e.target.value)}>
              <option value="">Select an answer</option>{options.map(o=><option key={o}>{o}</option>)}
            </select>
          </label>
          {review&&<p>{responses[id]===right?'Correct.':'Answer: '+right+'.'} {why}</p>}
        </div>;
      })}
    </fieldset>)}
    <h3>Section B · Apply your knowledge [50]</h3>
    <p className="note">A community tool library lends equipment to residents. They reserve tools online and collect them from volunteers or secure lockers. Use this situation throughout your answers.</p>
    {longTasks.map(([name,marks,prompt,rubric],i)=>{
      const id='b'+i;
      return <article key={id} style={{marginBlock:28}}>
        <h4>{21+i}. {name} [{marks} marks]</h4>
        <p id={'prompt-'+id}>{prompt}</p>
        {i===8 ? project?<Link className="btn btn-secondary" target="_blank" rel="noopener" to={'/projects/'+project}>Open my drawing ↗</Link>:
          !review?<button className="btn btn-secondary" onClick={startMap}>Create drawing project</button>:<p>No drawing attached.</p>:
          <textarea className="text-input" style={{width:'100%',height:'auto'}} rows={marks===9?12:5} aria-labelledby={'prompt-'+id}
            value={responses[id]||''} readOnly={review} onChange={e=>write(id,e.target.value)}/>}
        {review&&<p className="note"><strong>Marking guidance. </strong>{rubric}</p>}
      </article>;
    })}
    <button className="btn btn-primary" onClick={()=>{
      if(!review&&!window.confirm('Reveal answers and marking guidance? Unanswered items earn no marks.'))return;
      save({...draft,review:!review});
      document.getElementById('tools-paper')?.scrollIntoView();
    }}>{review?'Return to editing':'Finish and review answers'}</button>
    <button className="btn btn-ghost" onClick={download}>Download responses</button>
    {issue&&<p role="alert">{issue}</p>}
  </section>;
}
