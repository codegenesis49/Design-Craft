import type { Item } from './types';
// Original formative practice. Each row is one diagnostic, a second check and an applied response.
export type Check = [prompt:string, options:string[], correct:number, explanation:string];
export type CSUnit = {
  code:string; title:string; checks:Check[]; explain:string; points:[string,string]; lab?:[string,string];
};
export const papers = ['Computer systems','Computational thinking, algorithms and programming'];
export const units:CSUnit[] = [
 {code:'1.1',title:'Systems architecture',checks:[
 ['Which register holds the address of the next instruction to fetch?',['Accumulator','Program counter','Memory data register'],1,'The program counter tracks the next instruction address. The MDR holds data being transferred.'],
 ['Why can a larger CPU cache improve performance?',['It permanently saves more files','It increases the clock frequency','It can reduce slower accesses to RAM'],2,'Frequently used data and instructions can be retrieved from cache more quickly than from RAM.']],
 explain:'Explain how an embedded system is used in a washing machine.',points:['A processor inside the machine has a dedicated control function.','For example, it uses readings from a temperature sensor to stop heating the water when the selected temperature is reached.']},
 {code:'1.2',title:'Memory and storage',checks:[
 ['What is 00101101 in denary?',['45','53','41'],0,'The set bits represent 32 + 8 + 4 + 1 = 45.'],
 ['A bitmap is 100 × 80 pixels with 8 bits per pixel. Ignoring metadata, how many bytes does it need?',['64,000','8,000','1,000'],1,'100 × 80 × 8 gives 64,000 bits. Divide by eight to get 8,000 bytes.']],
 explain:'Explain why a pupil should save a document before switching off the computer.',points:['RAM is volatile, so its contents are lost when power is removed.','Saving writes the document to non-volatile storage so it can be opened after restarting.']},
 {code:'1.3',title:'Computer networks, connections and protocols',lab:['Open NetworkCraft','/networkcraft'],checks:[
 ['Which address does a switch normally use to forward a frame within a LAN?',['Website address','Destination IP address','Destination MAC address'],2,'A switch looks up the destination MAC address in its forwarding table to select a port.'],
 ['Which protocol lets a pupil keep their inbox synchronised across a phone and laptop?',['SMTP','IMAP','FTP'],1,'IMAP manages messages on the mail server. SMTP is used for sending email.']],
 explain:'Explain why a school might use a client-server network to manage pupil accounts.',points:['The school can manage user accounts and permissions centrally.','An administrator can change access once on the server instead of updating each workstation separately.']},
 {code:'1.4',title:'Network security',lab:['Open NetworkCraft','/networkcraft'],checks:[
 ['A message pretends to come from school and asks a pupil to sign in on a fake page. What is this?',['Phishing','Encryption','Compression'],0,'Phishing uses deceptive messages to trick a person into disclosing information or taking an unsafe action.'],
 ['Which measure limits a pupil to opening only files they are authorised to use?',['Backup','Compression','Access rights'],2,'Access rights control what a user may read or change. Backups support recovery.']],
 explain:'Explain why a school encrypts the data on staff laptops.',points:['Encryption converts readable data into ciphertext.','If a laptop is stolen, someone without the decryption key cannot readily read the pupil records.']},
 {code:'1.5',title:'Systems software',checks:[
 ['Which operating system function shares processor time between running applications?',['File compression','Process scheduling','Disk formatting'],1,'The scheduler decides which process gets CPU time next.'],
 ['What is the purpose of a device driver?',['To let the operating system communicate with hardware','To store backup files','To translate a whole program into machine code'],0,'A driver provides the interface between the operating system and a particular hardware device.']],
 explain:'Explain one benefit of file compression when sending a presentation by email.',points:['Compression reduces the number of bytes needed to store the presentation.','The attachment may then fit within the email size limit or transfer more quickly over the same connection.']},
 {code:'1.6',title:'Ethical, legal, cultural and environmental impacts of digital technology',checks:[
 ['Which change most directly reduces electronic waste?',['Upgrading a working laptop every year','Increasing screen brightness','Repairing a faulty component so the laptop lasts longer'],2,'Repair can extend the useful life of equipment and reduce the number of discarded devices.'],
 ['A club replaces all paper notices with an app. Which concern illustrates the digital divide?',['The app needs a logo','Some families lack a suitable device or internet access','A developer must select a font'],1,'Unequal access to technology could prevent some families from receiving notices.']],
 explain:'Explain an ethical concern about using facial recognition to record attendance.',points:['The system collects sensitive biometric information about pupils.','Pupils may have little practical choice about being monitored, reducing their control over their personal information.']},
 {code:'2.1',title:'Algorithms',lab:['Build a flowchart','/lab/flowchart'],checks:[
 ['What must be true before a standard binary search can be used on a list?',['The list must be sorted','The list must have an even length','All values must be positive'],0,'Binary search relies on order to discard the half that cannot contain the target.'],
 ['A left-to-right ascending bubble sort starts with [4, 1, 3, 2]. What is the list after one complete pass?',['[1, 2, 3, 4]','[1, 3, 2, 4]','[1, 4, 3, 2]'],1,'The 4 swaps with 1, then 3, then 2. One pass places the largest value at the end.']],
 explain:'Explain how decomposition helps a team develop a school booking program.',points:['The problem can be split into smaller tasks such as login, availability checks and booking.','Team members can develop and test different parts separately, making faults easier to locate.']},
 {code:'2.2',title:'Programming fundamentals',lab:['Practise SQL','/sqlcraft/j277/1'],checks:[
 ['What is the final value of total?\ntotal = 0\nfor n in range(1, 4):\n    total = total + n',['4','10','6'],2,'Python stops before 4, so the loop adds 1 + 2 + 3.'],
 ['Which SQL query returns just the titles of books stored with Genre equal to Sport?',['SELECT Title FROM Books WHERE Genre = \'Sport\'','SELECT Genre FROM Books WHERE Title = \'Sport\'','SELECT * FROM Books'],0,'SELECT chooses the field, FROM identifies the table and WHERE filters the records.']],
 explain:'Explain why a programmer might use a function to calculate the total price of a basket.',points:['The calculation can be written once and called wherever it is needed.','A change to the calculation can then be made in one place, reducing inconsistent results.']},
 {code:'2.3',title:'Producing robust programs',lab:['Test a form','/formcraft'],checks:[
 ['An input must be a whole number from 1 to 10 inclusive. Which is an invalid value just outside the upper boundary?',['9','11','10'],1,'10 is the largest valid input. 11 is the nearest invalid integer above it.'],
 ['Which error could let a program run but calculate the wrong ticket price?',['Missing closing quotation mark','Missing colon after a Python if condition','Adding a discount instead of subtracting it'],2,'The instruction is syntactically valid but implements the wrong calculation. This is a logic error.']],
 explain:'Explain why a range check alone cannot guarantee a pupil’s age is correct.',points:['A range check only tests whether a value is within the permitted limits.','If 11 to 18 is allowed, an incorrect entry of 15 instead of 14 still passes.']},
 {code:'2.4',title:'Boolean logic',checks:[
 ['A = 1 and B = 0. What is A AND (NOT B)?',['1','0','It depends on the previous output'],0,'NOT B is 1. Both inputs to AND are therefore 1.'],
 ['A lamp lights if either sensor detects movement, including when both do. Which gate is needed?',['AND','OR','NOT'],1,'OR outputs 1 when at least one input is 1, including when both are 1.']],
 explain:'A street light must switch on only when it is dark and movement is detected. Explain the logic using D for darkness and M for movement.',points:['Use D AND M, with 1 representing a detected condition.','The output is 1 only for D = 1 and M = 1, so movement in daylight leaves the lamp off.']},
 {code:'2.5',title:'Programming languages and integrated development environments',checks:[
 ['Which IDE tool pauses execution at a chosen line so a programmer can inspect variables?',['Code editor','Translator','Breakpoint in a debugger'],2,'A breakpoint stops execution at a selected point. The programmer can inspect values and step through the program.'],
 ['Which translator typically translates a whole high-level program before it is run?',['Compiler','Assembler','Interpreter'],0,'A compiler translates a program before execution. An interpreter normally translates and executes instructions as the program runs.']],
 explain:'Explain how an IDE’s syntax error diagnostics help a beginner correct a program.',points:['The IDE identifies a suspected syntax error and highlights its location.','A message about a missing bracket helps the pupil focus on the relevant line and fix the error more quickly.']},
];
export const csPath='/examprep/spec/j277';
type Recall = [prompt:string, accepted:string[], why:string];
const recall:Record<string,Recall[]> = {
 '1.1':[['Which part of the CPU performs arithmetic and logical operations?',['ALU','arithmetic logic unit','arithmetic and logic unit'],'The ALU performs operations such as addition and logical comparisons.']],
 '1.2':[
 ['Write 173 as an unsigned 8-bit binary value.',['10101101','1010 1101'],'128 + 32 + 8 + 4 + 1 = 173. Place a 1 in each of those columns.'],
 ['How many bits are in 5 bytes?',['40','40 bits'],'A byte holds 8 bits. Multiply 5 by 8.'],
 ['What is the largest unsigned denary number that can be stored in 7 bits?',['127'],'There are 128 possible patterns. Zero uses one, so the maximum is 127.'],
 ['Convert hexadecimal 3C to denary.',['60'],'3 × 16 + 12 = 60. C represents 12.'],
 ['A camera records 6 uncompressed images. Each has 320 × 200 pixels at 4 bits per pixel. Give the total in bytes, ignoring metadata.',['192000','192,000','192000 bytes','192,000 bytes'],'6 × 320 × 200 × 4 = 1,536,000 bits. Divide by 8 for bytes.'],
 ['A microphone samples a sound wave 8,000 times per second. What is the sample rate in Hz?',['8000','8,000','8000 Hz','8,000 Hz'],'Sample rate counts the number of samples taken per second. Sample resolution is the number of bits per sample.']],
 '1.3':[
 ['A theatre connects four tills and one printer to a central switch. No device has another network connection. Name the topology.',['star','star topology','star network'],'Every device has its own connection to the central switch.'],
 ['Name the protocol a browser uses to request an encrypted web page.',['HTTPS','Hypertext Transfer Protocol Secure'],'HTTPS uses TLS to protect data in transit.'],
 ['Which application-layer protocol sends outgoing email from a mail client?',['SMTP','Simple Mail Transfer Protocol'],'SMTP sends email. IMAP and POP retrieve messages.']],
 '1.4':[
 ['Malware copies itself between computers without attaching to another program. Name the malware.',['worm','a worm','computer worm'],'A worm can spread independently. A virus attaches to a host file or program.'],
 ['Which hardware or software component filters incoming and outgoing network traffic using rules?',['firewall','a firewall'],'A firewall checks traffic against rules. Anti-malware software looks for harmful software.']],
 '1.5':[['What type of utility reduces file sizes before the files are transferred?',['compression','file compression','compression utility','compression software','file compression software'],'Compression can reduce the number of bits needed to represent a file.']],
 '1.6':[['Which two-word term describes unequal access to digital technology and internet services?',['digital divide','the digital divide'],'Access may depend on affordability, location and the availability of suitable equipment.']],
 '2.1':[['A cinema charges £6 per ticket. The algorithm sets total = tickets * 6. It displays “Group” if total >= 30, otherwise “Standard”. What does it display for 5 tickets?',['Group'],'5 × 6 = 30. The comparison includes equality, so the Group branch runs.']],
 '2.2':[
 ['A table Tracks has fields Title, Artist and Plays. Write SQL to return only Title and Artist for tracks with more than 500 plays.',['SELECT Title, Artist FROM Tracks WHERE Plays > 500','SELECT Artist, Title FROM Tracks WHERE Plays > 500','SELECT Title, Artist FROM Tracks WHERE 500 < Plays','SELECT Artist, Title FROM Tracks WHERE 500 < Plays'],'SELECT lists the two required fields. FROM names Tracks. The strict comparison excludes tracks with exactly 500 plays.'],
 ['A text file contains Oslo, Lima and Accra on separate lines. What is printed?\nwith open("cities.txt", "r") as f:\n    first = f.readline()\n    print(f.readline().strip())',['Lima'],'The first read consumes Oslo. The next read returns Lima and strip removes the line break.'],
 ['What Python file mode opens an existing text file to add a line at the end without deleting previous entries? Give one letter.',['a'],'Append mode preserves existing entries. Write mode would truncate the file.']],
 '2.3':[['A program requires an integer from 10 to 25 inclusive. Give the smallest valid integer.',['10'],'The lower boundary is included. 9 would test rejection below the lower boundary.']],
 '2.4':[['A lamp uses (dark AND movement) OR override. With dark = 0, movement = 1 and override = 1, give the output as a binary digit.',['1'],'The AND gives 0, then 0 OR 1 gives 1.']],
 '2.5':[['Name the translator that converts assembly language into machine code.',['assembler','an assembler'],'An assembler translates assembly language instructions. A compiler normally translates a high-level language.']],
};
// Append items to preserve the identifiers used by earlier attempts.
recall['2.1'].push(
 ['A binary search looks for 35 in [4, 9, 15, 19, 27, 35, 41]. The first comparison is with 19. Which value is compared next?', ['35'], 'Keep [27, 35, 41]. Its middle value is 35.'],
 ['A sorting algorithm repeatedly divides a list in half until each part has one item, then combines parts in order. Name it.', ['merge sort','mergesort','merge'], 'Merge sort compares the first remaining values of two sorted parts and takes the smaller one each time.']);
recall['2.2'].push(
 ['What does this Python function call print?\ndef points(n):\n    return (n // 4) * 3 + n % 4\nprint(points(14))',['11'],'14 contains three full groups of four with two left over. The result is 3 × 3 + 2.'],
 ['A robot accepts only L or R. It reads X, S, L, R in order and stops at the first valid command. How many commands does it read?', ['3','three'],'It rejects X and S, accepts L and stops before reading R.']);
recall['2.3'].push(
 ['A program should calculate the mean of two scores. It runs the Python statement mean = a + b / 2. Name the type of error.', ['logic','logical','logic error','logical error'],'Division runs first. Use (a + b) / 2 so the sum is divided by two.'],
 ['A game accepts whole numbers from 3 to 12 inclusive. Give the smallest invalid integer above the upper limit.', ['13'],'12 is accepted. Testing 13 checks that the first value outside the range is rejected.']);
recall['2.4'].push(
 ['A gate opens when (pass OR staff) AND NOT locked. With pass = 1, staff = 0 and locked = 1, give the output as a binary digit.', ['0'],'The OR gives 1 but NOT locked gives 0, so the AND gives 0.'],
 ['An alarm must trigger when either or both of two sensors are active. Name the single logic gate required.', ['OR','OR gate'],'OR outputs 1 when at least one input is 1, including when both inputs are 1.']);
recall['2.5'].push(
 ['A pupil wants execution to pause automatically on a chosen line before a total changes. What should they set in the IDE?', ['breakpoint','a breakpoint','break point','a break point'],'At a breakpoint the debugger pauses so that the pupil can inspect the current total.'],
 ['A developer wants a translator that produces a complete executable before the user runs the high-level program. Name this translator.', ['compiler','a compiler'],'A compiler can translate the program ahead of time so that the executable can be run repeatedly.']);
export function correctRecall(input:string,accepted:string[]) {
  const normal = (value:string)=>value.trim().toLowerCase().replace(/;$/,'').replace(/\s+/g,' ').replace(/\s*([,<>])\s*/g,'$1');
  return accepted.some(a=>normal(a)===normal(input));
}

/** Official sub-topic for each question; only the exceptions to the default are listed. */
const SPEC:Record<string,[string,Record<string,string>?]>={
 '1.1':['1.1.1',{'1.1-1':'1.1.2','1.1-ex':'1.1.3'}],
 '1.2':['1.2.4',{'1.2-short-1':'1.2.3','1.2-ex':'1.2.1'}],
 '1.3':['1.3.2',{'1.3-short-0':'1.3.1','1.3-ex':'1.3.1'}],
 '1.4':['1.4.2',{'1.4-0':'1.4.1','1.4-short-0':'1.4.1'}],
 '1.5':['1.5.2',{'1.5-0':'1.5.1','1.5-1':'1.5.1'}],
 '1.6':['1.6.1'],
 '2.1':['2.1.3',{'2.1-short-0':'2.1.2','2.1-ex':'2.1.1'}],
 '2.2':['2.2.3',{'2.2-0':'2.2.1','2.2-short-4':'2.2.1'}],
 '2.3':['2.3.2',{'2.3-ex':'2.3.1'}],
 '2.4':['2.4.1'],
 '2.5':['2.5.1',{'2.5-0':'2.5.2','2.5-short-1':'2.5.2','2.5-ex':'2.5.2'}],
};
const base=(id:string,u:CSUnit)=>{
 const spec=SPEC[u.code][1]?.[id]??SPEC[u.code][0];
 return {id,qualification:'j277',topic:u.code,subtopic:spec,spec,source:'ITCraft Lab original'};
};
/** The J277 questions as bank items, with the ids pupils' progress already uses. */
export const bundledCsItems:Item[]=units.flatMap((u):Item[]=>[
 ...u.checks.map(([prompt,options,answer,why],i):Item=>({...base(u.code+'-'+i,u),kind:'choice',style:'knowledge',marks:1,difficulty:1,prompt,options,answer,why})),
 ...recall[u.code].map(([prompt,accepted,why],i):Item=>({...base(u.code+'-short-'+i,u),kind:'short',style:'independent',marks:1,difficulty:2,prompt,answers:1,accept:[accepted],strict:true,why})),
 {...base(u.code+'-ex',u),kind:'written',style:'exam',command:'explain',marks:2,difficulty:2,lines:5,prompt:u.explain,
  points:u.points.map((text,i)=>({id:'p'+(i+1),text})),model:u.points.join(' ')},
]);

/**
 * One J277 question. `check` and `recall` are the two quick formats the page
 * draws itself, `explain` is self-marked against its points, and any other
 * question type is shown with the shared ExamPrep components.
 */
export type CSItem={id:string;unit:CSUnit;marks:number;item:Item;check?:Check;recall?:Recall;explain?:{prompt:string;points:string[]}};
export function toCsItem(item:Item):CSItem|null{
 const unit=units.find(u=>u.code===item.topic);
 if(!unit) return null;
 const q:CSItem={id:item.id,unit,marks:item.marks,item};
 const plain=!item.figure&&!item.images&&!item.context;
 if(plain&&item.kind==='choice'&&item.marks===1) q.check=[item.prompt,item.options,item.answer,item.why];
 else if(plain&&item.kind==='short'&&item.marks===1&&item.answers===1&&item.accept.length===1) q.recall=[item.prompt,item.accept[0],item.why];
 else if(plain&&item.kind==='written'&&!item.parts&&!item.levels&&item.points?.length===item.marks) q.explain={prompt:item.prompt,points:item.points.map(p=>p.text)};
 return q;
}
const build=(items:Item[])=>items.map(toCsItem).filter((q):q is CSItem=>!!q)
 .sort((a,b)=>units.indexOf(a.unit)-units.indexOf(b.unit));
export let csQuestions:CSItem[]=build(bundledCsItems);
/** Swap in the published database questions, or the bundled ones. */
export function setCsItems(items:Item[]=bundledCsItems){csQuestions=build(items)}
export type CSHistory = Record<string,{score:number; max:number; at:string; attempts:number}>;
export function csStats(history:CSHistory,code='') {
  const questions=csQuestions.filter(q=>q.unit.code.startsWith(code));
  const marked=questions.filter(q=>history[q.id]);
  return {total:questions.length, done:marked.length, marks:marked.reduce((n,q)=>n+history[q.id].score,0),
    max:marked.reduce((n,q)=>n+history[q.id].max,0)};
}
