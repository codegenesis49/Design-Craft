import { ArtifactData, CheckResult, ModuleId } from '../types';
import { unmatchedNotes } from './annotations';

/**
 * `ownBrief`: the design is for a task with its own brief, so the checks that
 * belong to the hospital project (input fields, two buttons) become
 * suggestions or are left out.
 */
export function validateLayout(data: ArtifactData, moduleId: Extract<ModuleId,'visualisation'|'wireframe'>, ownBrief = false): CheckResult[] {
  const kinds = data.nodes.map(n => String(n.data.kind ?? n.type));
  const labels = data.nodes.map(n => String(n.data.label ?? '')).filter(Boolean);
  const count = (k:string) => kinds.filter(x => x === k).length;
  const notes = count('annotation'), loose = unmatchedNotes(data).length;
  const matched: CheckResult[] = notes ? [{id:'matched',label:'Annotations matched',status:loose?'warn':'pass',message:loose?`${loose===1?'One annotation is':`${loose} annotations are`} not matched to an element yet.`:'Every annotation points to an element.'}] : [];
  const hasText = labels.some(x => x.trim().length > 2);
  if (moduleId === 'visualisation') return [
    {id:'content',label:'Content',status:hasText?'pass':'fail',message:hasText?'The design contains meaningful text.':'Add meaningful text showing the product content.'},
    {id:'image',label:'Images or graphics',status:count('image')>0?'pass':'fail',message:count('image')>0?'An image area is included.':'Add at least one image or graphic area.'},
    {id:'layout',label:'Layout',status:data.nodes.length>=5?'pass':'fail',message:data.nodes.length>=5?'Several elements show a planned layout.':'Add at least five elements to show the full layout.'},
    {id:'annotation',label:'Annotations',status:count('annotation')>=2?'pass':'fail',message:count('annotation')>=2?'Design choices are annotated.':'Add at least two annotations about size, position, font, colour or style.'},
    ...matched,
    {id:'theme',label:'Visual theme',status:count('colour')>0?'pass':'warn',message:count('colour')>0?'A colour/theme swatch is shown.':'Add a colour or theme swatch to communicate the intended style.'},
  ];
  if (ownBrief) return [
    {id:'content',label:'Required content',status:hasText?'pass':'fail',message:hasText?'Elements have clear labels.':'Label each placeholder so its purpose is clear.'},
    {id:'structure',label:'Screen structure',status:data.nodes.length>=6?'pass':'fail',message:data.nodes.length>=6?'The screen has a developed layout.':'Add at least six screen elements.'},
    {id:'action',label:'Actions',status:count('button')>0?'pass':'warn',message:count('button')>0?'The main actions are shown as buttons.':'Add a labelled button for each action in the brief.'},
    {id:'image',label:'Image placeholder',status:count('image')>0?'pass':'warn',message:count('image')>0?'An image or logo area is planned.':'Show where the logo or pictures go.'},
    {id:'annotation',label:'Annotations',status:notes>=2?'pass':'warn',message:notes>=2?'Design choices are annotated.':'Add at least two annotations that explain your choices.'},
    ...matched,
  ];
  const fields = count('input')+count('search')+count('dropdown')+count('radio')+count('checkbox');
  return [
    {id:'content',label:'Required content',status:hasText?'pass':'fail',message:hasText?'Elements have clear labels.':'Label each placeholder so its purpose is clear.'},
    {id:'structure',label:'Screen structure',status:data.nodes.length>=6?'pass':'fail',message:data.nodes.length>=6?'The screen has a developed layout.':'Add at least six screen elements.'},
    {id:'input',label:'Input fields',status:fields>=2?'pass':'fail',message:fields>=2?'Two or more input fields are planned.':'Add fields for appointment reference and date of birth.'},
    {id:'action',label:'Actions',status:count('button')>=2?'pass':'fail',message:count('button')>=2?'Primary and secondary actions are shown.':'Add at least two clearly labelled buttons.'},
    {id:'navigation',label:'Navigation or help',status:count('nav')+count('breadcrumb')>0?'pass':'warn',message:count('nav')+count('breadcrumb')>0?'Navigation/help is included.':'Add a Home, Back or Help control.'},
    {id:'image',label:'Image placeholder',status:count('image')>0?'pass':'warn',message:count('image')>0?'An image/logo area is planned.':'Consider adding a labelled logo or image placeholder.'},
    ...matched,
  ];
}
export const layoutChecklistPassed = (r:CheckResult[]) => r.every(x => x.status !== 'fail');
