// The LogicCraft challenge library: 58 progressive challenges, each with
// functional success criteria. Circuits are never marked by looking for
// particular gates: every combination of the challenge's inputs is run
// through the pupil's circuit and compared with the required behaviour, so
// any equivalent circuit passes unless a challenge explicitly limits gates.
import { register, sumCriteria, type ActivityDefinition, type MarkResult } from '../core/activity';
import { COMPONENTS, ENRICHMENT, evaluate, gateCount, outputsOf, varOf, type Circuit } from './model';
import { combinationsOf, equivalent, evalAst, fromCircuit, parse, toCircuit, toText, variables, type Ast, type InputSpec } from './expr';
import { ENVIRONMENTS, rowValues, type EnvId, type EnvVar } from './environments';
import { blameGate, validate } from './analyse';

export type Tier = 'beginner' | 'intermediate' | 'advanced' | 'mastery';
export type ChallengeKind = 'build' | 'table' | 'expression' | 'equivalence' | 'debug' | 'optimise';

export type Challenge = {
  n: number;
  id: string;
  tier: Tier;
  kind: ChallengeKind;
  title: string;
  /** The customer's story. Never contains the expression. */
  brief: string;
  env: EnvId;
  /** Environment variables used, in letter order (A, B, C, D). */
  vars: string[];
  /** Environment output that must behave correctly. */
  output: string;
  /** Required behaviour, written with the variable ids. Hidden from pupils in independent mode. */
  expected: string;
  /** Extra gates offered in the library. AND, OR and NOT are always offered. */
  gates?: string[];
  /** Optional restrictions. Only enforced when the challenge says so. */
  limit?: { maxGates?: number; only?: string[] };
  /** Faulty starting point for debugging and optimisation. */
  start?: { expression: string; tweak?: 'disconnect-output' | 'temperature-below' | 'light-for-dark' };
  /** Shown as the challenge's given information (truth table or expression). */
  given?: 'table' | 'expression';
  /** For equivalence questions. */
  options?: string[];
  answer?: number;
  hints: string[];
  objectives: string[];
  minutes: number;
  /** Raised when a challenge moves to a new scene, so that older saved work starts afresh. */
  rev?: number;
  /** An exit question written by an administrator, instead of the generated one. */
  exit?: { prompt: string; options: string[]; answer: number; explain: string };
};

export type ChallengeWork = {
  circuit: Circuit;
  /** Input combinations the circuit has been run under ("101"). */
  tested: string[];
  /** Truth-table answers by row key. */
  answers?: Record<string, boolean | null>;
  expression?: string;
  choice?: number;
  hintsUsed?: number;
};

const OBJ = { gates: 'j277-2.4.gates', combine: 'j277-2.4.combine', truth: 'j277-2.4.truth', ks3: 'ks3.logic.basic' };

const C = (c: Omit<Challenge, 'id' | 'minutes' | 'objectives'> & { minutes?: number; objectives?: string[] }): Challenge => ({
  ...c,
  id: `logic.c${String(c.n).padStart(2, '0')}`,
  minutes: c.minutes ?? (c.tier === 'beginner' ? 5 : c.tier === 'intermediate' ? 8 : 12),
  objectives: c.objectives ?? (c.tier === 'beginner' ? [OBJ.ks3, OBJ.gates] : c.kind === 'table' ? [OBJ.truth] : [OBJ.gates, OBJ.combine, OBJ.truth]),
});

export const CHALLENGES: Challenge[] = [
  // Beginner -----------------------------------------------------------------
  C({ n: 1, tier: 'beginner', kind: 'build', title: 'Switch on the light', env: 'bench', vars: ['A'], output: 'lamp', expected: 'A', brief: 'It is getting dark at home. When someone presses the wall switch the ceiling light must come on, and when they press it again it must go off.', hints: ['Put the wall switch and the ceiling light on the canvas.', 'Drag from the dot on the right of the switch to the dot on the left of the light.'] }),
  C({ n: 2, rev: 2, tier: 'beginner', kind: 'build', title: 'Corridor night-light', env: 'corridor', vars: ['motion'], output: 'led', expected: 'motion', brief: 'It is the middle of the night and the corridor is dark. The LED night-light must come on when the movement sensor notices someone walking past, and go off again when they have gone.', hints: ['Add the movement sensor and the LED night-light.', 'The sensor gives 1 when someone moves. One wire is enough: sensor to LED.'] }),
  C({ n: 3, tier: 'beginner', kind: 'build', title: 'Two switches, both needed (AND)', env: 'bench', vars: ['A', 'B'], output: 'lamp', expected: 'A AND B', brief: 'A safety rule at home: the ceiling light may only come on when wall switch A and wall switch B are both on.', hints: ['You need a gate between the switches and the bulb.', 'Which gate outputs 1 only when both of its inputs are 1?'] }),
  C({ n: 4, tier: 'beginner', kind: 'build', title: 'Switch from either door (OR)', env: 'bench', vars: ['A', 'B'], output: 'lamp', expected: 'A OR B', brief: 'The living room has a wall switch by each door. The ceiling light must come on when switch A or switch B is on, or both.', hints: ['Try each gate and watch the bulb.', 'Which gate outputs 1 when at least one input is 1?'] }),
  C({ n: 5, tier: 'beginner', kind: 'build', title: 'The upside-down switch (NOT)', env: 'bench', vars: ['A'], output: 'lamp', expected: 'NOT A', brief: 'Someone fitted the wall switch upside down. Make the ceiling light come on when switch A is off, and go off when switch A is on.', hints: ['The output is the opposite of the input.', 'A NOT gate has one input and flips it.'] }),
  C({ n: 51, tier: 'beginner', kind: 'build', title: 'Free Biscuit (AND)', env: 'castle', vars: ['stoneA', 'stoneB'], output: 'door', expected: 'stoneA AND stoneB', brief: 'Biscuit the dog is locked in the castle cage! The heavy gate only opens while Bella stands on stone A and Max stands on stone B. If either dog steps off, the gate drops again.', hints: ['One dog is not enough. Try it and see what the gate does.', 'Which gate gives 1 only when both of its inputs are 1?'] }),
  C({ n: 52, tier: 'beginner', kind: 'build', title: 'Zebra crossing lights (OR)', env: 'zebra', vars: ['left', 'right'], output: 'lights', expected: 'left OR right', brief: 'Drivers need to know when somebody wants to cross. The crossing lights must flash when someone waits on the left pad or the right pad, or both.', hints: ['It does not matter which side the person is on.', 'Which gate gives 1 when at least one input is 1?'] }),
  C({ n: 53, tier: 'beginner', kind: 'build', title: 'Train barrier (OR)', env: 'trainbarrier', vars: ['train', 'keeper'], output: 'barrier', expected: 'train OR keeper', brief: 'Keep the cars off the track. The barrier must come down when the sensor feels a train coming, or when the crossing keeper presses their switch.', hints: ['Either the train or the keeper can close the road.', 'Which gate gives 1 when at least one input is 1?'] }),
  C({ n: 54, tier: 'beginner', kind: 'build', title: 'Traffic light for ducks (NOT)', env: 'trafficlight', vars: ['ducks'], output: 'go', expected: 'NOT ducks', brief: 'A duck family is crossing the road! The traffic light must be green when there are no ducks on the crossing, and turn red while the ducks waddle across.', hints: ['The sensor gives 1 when it sees ducks, but then you need a 0 to show red.', 'Which gate turns a 1 into a 0?'] }),
  C({ n: 6, tier: 'beginner', kind: 'table', title: 'Complete the AND truth table', env: 'bench', vars: ['A', 'B'], output: 'lamp', expected: 'A AND B', given: 'expression', brief: 'Fill in the output Q for every row of Q = A AND B.', hints: ['AND is only 1 when every input is 1.', 'Only one row of an AND table has Q = 1.'] }),
  C({ n: 7, tier: 'beginner', kind: 'table', title: 'Complete the OR truth table', env: 'bench', vars: ['A', 'B'], output: 'lamp', expected: 'A OR B', given: 'expression', brief: 'Fill in the output Q for every row of Q = A OR B.', hints: ['OR is 1 when at least one input is 1.', 'Only one row of an OR table has Q = 0.'] }),
  C({ n: 8, tier: 'beginner', kind: 'table', title: 'Complete the NOT truth table', env: 'bench', vars: ['A'], output: 'lamp', expected: 'NOT A', given: 'expression', brief: 'Fill in the output Q for both rows of Q = NOT A.', hints: ['NOT flips its input.'] }),
  C({ n: 9, tier: 'beginner', kind: 'build', title: 'Pressure-operated light', env: 'bench', vars: ['weight'], output: 'lamp', expected: 'weight', brief: 'When someone comes in through the front door, the light should come on while they stand on the doormat pressure pad.', hints: ['The pressure pad gives 1 when someone stands on it.', 'No gate is needed.'] }),
  C({ n: 10, tier: 'beginner', kind: 'build', title: 'Lights on at dusk', env: 'bench', vars: ['bright'], output: 'lamp', expected: 'NOT bright', brief: 'The living room light should switch itself on when it is no longer bright outside, using the light sensor on the window. The light sensor gives 1 when it is bright.', hints: ['The sensor gives 1 in the light, but the lamp should be on in the dark.', 'Which gate turns a 1 into a 0?'] }),
  // Intermediate ---------------------------------------------------------------
  C({ n: 11, tier: 'intermediate', kind: 'build', title: 'Motion-activated streetlight', env: 'streetlight', vars: ['dark', 'motion'], output: 'streetlight', expected: 'dark AND motion', brief: 'The streetlight must switch on only when it is dark and movement is detected.', hints: ['There are two conditions and both must be true.', 'Test the daytime rows: the light must stay off even when the cat walks past.', 'Use a gate that outputs 1 only when both sensors give 1.'] }),
  C({ n: 12, tier: 'intermediate', kind: 'build', title: 'Automatic classroom lighting', env: 'classroom', vars: ['occupied', 'dark'], output: 'lights', expected: 'occupied AND dark', brief: 'Save energy: the lights come on only when people are in the room and it is dark.', hints: ['Two conditions must both be true.', 'An empty room should never be lit.'] }),
  C({ n: 55, tier: 'intermediate', kind: 'build', title: 'Smart traffic light', env: 'trafficlight', vars: ['car', 'ducks'], output: 'go', expected: 'car AND NOT ducks', brief: 'The light rests on red. It should turn green only when a car is waiting on the pad and there are no ducks on the crossing.', hints: ['Two things must be right: a car is there, and the ducks are not.', 'Turn the duck sensor upside down with a NOT gate, then combine it with the car pad.'] }),
  C({ n: 43, tier: 'intermediate', kind: 'build', title: 'Railway level crossing', env: 'railway', vars: ['left', 'right'], output: 'crossing', expected: 'left OR right', brief: 'Trains can come from either direction. The warning lights must flash and the barriers come down when a train approaches from the left or from the right.', hints: ['Either sensor on its own is enough.', 'Which gate gives 1 when at least one input is 1?'] }),
  C({ n: 44, tier: 'intermediate', kind: 'build', title: 'Stadium floodlights', env: 'stadium', vars: ['dark', 'match'], output: 'floodlights', expected: 'dark AND match', brief: 'Save energy at the football stadium: the floodlights come on only when it is dark and a match is in progress.', hints: ['Both conditions must be true.', 'Test an afternoon match and an evening with no match: the lights stay off.'] }),
  C({ n: 42, tier: 'intermediate', kind: 'build', title: 'Automatic pet feeder', env: 'petfeeder', vars: ['pet', 'empty'], output: 'feeder', expected: 'pet AND empty', brief: 'Feed the dog only when it comes to its bowl and the bowl is empty, so food is never wasted.', hints: ['Two conditions must both be true.', 'What should happen when the dog comes but there is still food?'] }),
  C({ n: 41, tier: 'intermediate', kind: 'build', title: 'Automatic supermarket door', env: 'supermarket', vars: ['motion', 'lock'], output: 'doors', expected: 'motion AND NOT lock', brief: 'Shoppers with heavy bags need the doors to open as they arrive. Open the doors when the motion sensor detects someone, but never while the entrance is locked.', hints: ['The lock must stop the doors opening.', 'Invert the lock before combining it with the motion sensor.'] }),
  C({ n: 47, tier: 'intermediate', kind: 'build', title: 'Restaurant automatic door', env: 'restaurant', vars: ['motion', 'open'], output: 'doors', expected: 'motion AND open', brief: 'Diners are arriving for dinner. The door should open when it notices movement and the restaurant is open. When the restaurant is closed it must stay shut.', hints: ['Movement on its own is not enough: think about closing time.', 'Both conditions must be 1 before the door opens.'] }),
  C({ n: 48, tier: 'intermediate', kind: 'build', title: 'School fire alarm', env: 'firealarm', vars: ['smoke', 'hot'], output: 'bell', expected: 'smoke OR hot', brief: 'Keep the food technology room safe. The fire alarm bell must ring when the smoke sensor detects smoke or the heat sensor detects a dangerous temperature.', hints: ['A fire can give smoke without much heat, or heat before much smoke.', 'Either sensor on its own must be enough to ring the bell.'] }),
  C({ n: 45, tier: 'intermediate', kind: 'build', title: 'School crossing', env: 'crossing', vars: ['button', 'stopped'], output: 'walk', expected: 'button AND stopped', brief: 'Outside the school, the green figure may only show when a pupil has pressed the button and the traffic has stopped.', hints: ['Pressing the button is not enough on its own.', 'Both conditions must be true before it is safe to cross.'] }),
  C({ n: 56, tier: 'intermediate', kind: 'build', title: 'Make way for the ambulance', env: 'zebra', vars: ['left', 'right', 'ambulance'], output: 'lights', expected: '(left OR right) AND NOT ambulance', brief: 'The crossing lights flash when someone waits on the left or the right. When the siren sensor hears an ambulance, the lights must stay off so it can drive straight through.', hints: ['Start with the two pads: either one is enough.', 'The ambulance must be able to stop the lights, so invert the siren sensor.', 'Join the two parts with an AND gate.'] }),
  C({ n: 57, tier: 'intermediate', kind: 'build', title: 'Do not wake the dragon', env: 'castle', vars: ['stoneA', 'stoneB', 'awake'], output: 'door', expected: 'stoneA AND stoneB AND NOT awake', brief: 'A dragon guards the cage. The gate may open only when Bella and Max are both on their stones and the dragon is not awake.', hints: ['All three things must be right at once.', 'The sensor gives 1 when the dragon is awake. You need the opposite.', 'Chain two AND gates: the first joins the stones, the second adds the dragon.'] }),
  C({ n: 58, tier: 'intermediate', kind: 'build', title: 'Traffic light sequence', env: 'lightsequence', vars: ['timerA', 'timerB'], output: 'green', expected: 'timerA AND NOT timerB', brief: 'A timer runs this traffic light in four steps: red, red and amber, green, amber. The red and amber lamps already work. Make the green lamp light only in step 3, when timer A is 1 and timer B is 0.', hints: ['Press Next step and watch A and B change. In which step should green light up?', 'Timer A is also 1 in step 4 (amber), so A on its own is not enough.', 'Invert timer B, then join it to timer A.'] }),
  C({ n: 50, tier: 'intermediate', kind: 'build', title: 'Wake-up alarm clock', env: 'bedroom', vars: ['time', 'snooze'], output: 'alarm', expected: 'time AND NOT snooze', brief: 'It is a school day. The alarm must ring once it is 7:00, but pressing snooze should give five more minutes of peace and quiet.', hints: ['The alarm must not ring in the middle of the night.', 'Snooze must stop the alarm, so invert it before combining it with the time.'] }),
  C({ n: 13, tier: 'intermediate', kind: 'build', title: 'Seat belt warning', env: 'car', vars: ['engine', 'belt'], output: 'warning', expected: 'engine AND NOT belt', brief: 'The warning light comes on when the engine is running and the driver is not wearing a seat belt.', hints: ['The seat belt sensor gives 1 when the belt is fastened.', 'You want the warning when the belt is NOT fastened.', 'Combine the engine with the opposite of the belt sensor.'] }),
  C({ n: 14, tier: 'intermediate', kind: 'build', title: 'Smart doorbell', env: 'alarm', vars: ['button', 'quiet'], output: 'chime', expected: 'button AND NOT quiet', brief: 'The door chime rings when the doorbell is pressed, unless quiet mode is switched on.', hints: ['Quiet mode must stop the chime.', 'Invert quiet mode before combining it with the button.'] }),
  C({ n: 15, tier: 'intermediate', kind: 'build', title: 'Security alarm', env: 'alarm', vars: ['armed', 'door', 'window'], output: 'siren', expected: 'armed AND (door OR window)', brief: 'The alarm should sound when the system is set and either the door or a window is opened.', hints: ['First decide when someone has got in: door or window.', 'Then the alarm also needs to be set.', 'Two gates: one for the entry points, one for the set switch.'] }),
  C({ n: 16, tier: 'intermediate', kind: 'build', title: 'Automatic fan', env: 'classroom', vars: ['occupied', 'hot'], output: 'fan', expected: 'occupied AND hot', brief: 'The fan should spin when the room is occupied and too warm.', hints: ['Both conditions must be true.'] }),
  C({ n: 17, tier: 'intermediate', kind: 'build', title: 'Smart window', env: 'smartroom', vars: ['hot', 'rain'], output: 'window', expected: 'hot AND NOT rain', brief: 'The smart window opens when the room is too hot, but it must stay shut when rain is detected.', hints: ['Rain should stop the window opening.', 'Invert the rain sensor.'] }),
  C({ n: 18, tier: 'intermediate', kind: 'build', title: 'Smart garden sprinkler', env: 'garden', vars: ['dry', 'rain'], output: 'sprinkler', expected: 'dry AND NOT rain', brief: 'Water the garden when the soil is dry, but not while it is raining.', hints: ['Do not waste water when it rains.', 'The sprinkler needs dry soil AND no rain.'] }),
  C({ n: 19, tier: 'intermediate', kind: 'build', title: 'Vending machine', env: 'vending', vars: ['selected', 'paid', 'stock'], output: 'dispenser', expected: 'selected AND paid AND stock', brief: 'Dispense a snack only when a product is selected, payment is accepted and it is in stock.', hints: ['All three conditions must be true.', 'Two-input gates can be chained: the output of one feeds the next.'] }),
  C({ n: 20, tier: 'intermediate', kind: 'build', title: 'Automatic supermarket door', env: 'supermarket', vars: ['shop', 'outside', 'inside', 'lock'], output: 'doors', expected: 'shop AND (outside OR inside) AND NOT lock', brief: 'The doors open when the shop is open, a customer approaches from either side, and the maintenance lock is not on.', hints: ['A customer from either side counts.', 'The maintenance lock must stop the doors.', 'You need OR for the two sides, NOT for the lock and AND to combine.'], minutes: 12 }),
  C({ n: 46, tier: 'intermediate', kind: 'build', title: 'Rollercoaster start check', env: 'themepark', vars: ['restraint', 'barrier', 'operator'], output: 'ride', expected: 'restraint AND barrier AND operator', brief: 'The rollercoaster may leave the station only when the restraints are locked, the station gate is closed and the operator presses start.', hints: ['All three conditions must be true.', 'Chain two AND gates: the output of the first feeds the second.'] }),
  // Advanced -------------------------------------------------------------------
  C({ n: 21, tier: 'advanced', kind: 'build', title: 'Streetlight with manual override', env: 'streetlight', vars: ['dark', 'motion', 'override'], output: 'streetlight', expected: '(dark AND motion) OR override', brief: 'As before, the light comes on when it is dark and something moves. Maintenance staff must also be able to switch it on manually, whatever the other conditions.', hints: ['The override works on its own.', 'Keep your dark-and-motion part, then add the override.', 'Which gate lets either part switch the light on?'] }),
  C({ n: 49, tier: 'advanced', kind: 'build', title: 'Fire alarm with test button', env: 'firealarm', vars: ['smoke', 'hot', 'test'], output: 'bell', expected: 'smoke OR hot OR test', brief: 'Every week the caretaker checks the bell works. The bell must ring for smoke or heat, and also whenever the test button is pressed.', hints: ['Any one of the three signals must ring the bell.', 'Two OR gates can combine three signals.'] }),
  C({ n: 22, tier: 'advanced', kind: 'build', title: 'Alarm with multiple entry points', env: 'alarm', vars: ['armed', 'door', 'window', 'motion'], output: 'siren', expected: 'armed AND (door OR window OR motion)', brief: 'When the alarm is set, opening the door, opening a window or movement inside must sound it.', hints: ['Group the three entry signals first.', 'Two OR gates can combine three signals.', 'Then require the alarm to be set.'] }),
  C({ n: 23, tier: 'advanced', kind: 'build', title: 'Smart greenhouse controller', env: 'greenhouse', vars: ['dry', 'water', 'rain'], output: 'sprinkler', expected: 'dry AND water AND NOT rain', brief: 'Water the plants when the soil is dry, there is enough water in the tank and it is not raining.', hints: ['Three conditions, one of them must be false.', 'Invert the rain sensor.'] }),
  C({ n: 24, tier: 'advanced', kind: 'build', title: 'Rollercoaster safety controller', env: 'themepark', vars: ['barrier', 'restraint', 'operator', 'estop'], output: 'ride', expected: 'barrier AND restraint AND operator AND NOT estop', brief: 'The rollercoaster may only start when the station gate is closed, every restraint is locked and the operator presses start. The emergency stop must always prevent it.', hints: ['Every safety condition must be met.', 'What must the emergency stop be for the ride to run?', 'Chain AND gates and put a NOT on the emergency stop.'] }),
  C({ n: 25, tier: 'advanced', kind: 'build', title: 'Smart classroom energy management', env: 'classroom', vars: ['occupied', 'lesson', 'teacher'], output: 'projector', expected: 'occupied AND (lesson OR teacher)', brief: 'The projector should be on when the room is occupied during lesson time, or when the teacher switches it on in an occupied room. It switches off when everyone leaves.', hints: ['An empty room never needs the projector.', 'Lesson time or the teacher switch: either is enough.'] }),
  C({ n: 26, tier: 'advanced', kind: 'build', title: 'Multi-input security system', env: 'alarm', vars: ['armed', 'door', 'window', 'smoke'], output: 'siren', expected: '(armed AND (door OR window)) OR smoke', brief: 'The siren sounds for intruders when the system is set and the door or a window opens. Smoke must always sound it, even when the alarm is not set.', hints: ['Smoke works on its own.', 'Build the intruder part first, then add smoke.'] }),
  C({ n: 27, tier: 'advanced', kind: 'build', given: 'table', title: 'Construct a circuit from a truth table', env: 'bench', vars: ['A', 'B', 'C'], output: 'lamp', expected: '(A OR B) AND NOT C', brief: 'Build a circuit that produces exactly the truth table shown.', hints: ['Look at the rows where C = 1. What is Q?', 'When C = 0, Q is 1 if A or B is 1.'] }),
  C({ n: 28, tier: 'advanced', kind: 'build', given: 'expression', title: 'Construct a circuit from an expression', env: 'bench', vars: ['A', 'B', 'C'], output: 'lamp', expected: '(A AND NOT B) OR C', brief: 'Build the circuit for the expression shown.', hints: ['Work from the brackets outwards.', 'NOT B feeds an AND gate with A.'] }),
  C({ n: 29, tier: 'advanced', kind: 'expression', title: 'Derive an expression from a scenario', env: 'streetlight', vars: ['dark', 'motion', 'sound'], output: 'streetlight', expected: 'dark AND (motion OR sound)', brief: 'The streetlight should switch on when it is dark and either movement or a sound is detected. Write the Boolean expression using A, B and C.', hints: ['Darkness must always be true.', 'Movement or sound: either will do.', 'Use brackets to group the OR part.'] }),
  C({ n: 30, tier: 'advanced', kind: 'equivalence', title: 'Identify equivalent circuits', env: 'bench', vars: ['A', 'B'], output: 'lamp', expected: 'NOT (A OR B)', options: ['NOT A OR NOT B', 'NOT A AND NOT B', 'NOT (A AND B)', 'A AND NOT B'], answer: 1, brief: 'Which circuit always gives the same output as Q = NOT (A OR B)? Compare their truth tables.', hints: ['Build or tabulate NOT (A OR B). How many rows are 1?', 'Only the row A = 0, B = 0 gives 1.'] }),
  // Debugging and mastery -------------------------------------------------------
  C({ n: 31, tier: 'mastery', kind: 'debug', title: 'The daytime streetlight', env: 'streetlight', vars: ['dark', 'motion'], output: 'streetlight', expected: 'dark AND motion', start: { expression: 'dark OR motion' }, brief: 'A streetlight is switching on during the day whenever somebody walks past. It should only operate at night. Investigate and repair the circuit.', hints: ['Make it daytime and walk the cat past. Which wire lights up?', 'The gate passes a 1 when only one sensor is 1.', 'Swap the gate for one that needs both inputs.'] }),
  C({ n: 32, tier: 'mastery', kind: 'debug', title: 'The silent seat belt warning', env: 'car', vars: ['engine', 'belt'], output: 'warning', expected: 'engine AND NOT belt', start: { expression: 'engine AND belt' }, brief: 'Drivers report the warning light comes on only after they fasten their seat belt. Repair it.', hints: ['Fasten the belt and watch the warning light.', 'The belt sensor gives 1 when the belt is fastened.', 'A gate is missing between the belt sensor and the AND gate.'] }),
  C({ n: 33, tier: 'mastery', kind: 'debug', title: 'The alarm that sounds when unset', env: 'alarm', vars: ['armed', 'door', 'window'], output: 'siren', expected: 'armed AND (door OR window)', start: { expression: '(armed AND door) OR window' }, brief: 'The family opened a window while the alarm was not set and the siren sounded. Find the incorrect wire and repair it.', hints: ['Unset the alarm, open the window and inspect each wire.', 'Which gate receives the window sensor?', 'The window and door should be grouped before the set switch is checked.'] }),
  C({ n: 34, tier: 'mastery', kind: 'debug', title: 'The sprinkler that never sprays', env: 'greenhouse', vars: ['dry', 'water', 'rain'], output: 'sprinkler', expected: 'dry AND water AND NOT rain', start: { expression: 'dry AND water AND NOT rain', tweak: 'disconnect-output' }, brief: 'The plants are wilting. The controller seems right but the sprinkler never sprays. Investigate.', hints: ['Use the probe on the sprinkler input.', 'Is the sprinkler connected to anything?'] }),
  C({ n: 35, tier: 'mastery', kind: 'debug', title: 'The fan that runs in winter', env: 'classroom', vars: ['occupied', 'hot'], output: 'fan', expected: 'occupied AND hot', start: { expression: 'occupied AND hot', tweak: 'temperature-below' }, brief: 'The classroom fan runs on cold days and stops when the room is warm. The gates are right. Find the fault.', hints: ['Select the temperature sensor and look at its settings.', 'The sensor gives 1 below its set value. Should it be above?'] }),
  C({ n: 36, tier: 'mastery', kind: 'debug', title: 'The back-to-front sensor', env: 'streetlight', vars: ['dark', 'motion'], output: 'streetlight', expected: 'dark AND motion', start: { expression: 'dark AND motion', tweak: 'light-for-dark' }, brief: 'This streetlight switches on in the daytime when something moves, and never at night. Investigate the meaning of each input and repair it.', hints: ['Read what a 1 means for each sensor.', 'The light sensor gives 1 when it is bright.', 'Replace it with a darkness sensor, or invert it.'] }),
  C({ n: 37, tier: 'mastery', kind: 'debug', title: 'The emergency stop that does nothing', env: 'themepark', vars: ['barrier', 'restraint', 'operator', 'estop'], output: 'ride', expected: 'barrier AND restraint AND operator AND NOT estop', start: { expression: 'barrier AND restraint AND operator' }, brief: 'During a safety test the ride kept running when the emergency stop was pressed. Repair the controller.', hints: ['Press the emergency stop while the ride runs.', 'The emergency stop is not connected to the logic.', 'Add it through a NOT gate and an extra AND gate.'] }),
  C({ n: 38, tier: 'mastery', kind: 'debug', title: 'The override that only works at night', env: 'streetlight', vars: ['dark', 'motion', 'override'], output: 'streetlight', expected: '(dark AND motion) OR override', start: { expression: 'dark AND (motion OR override)' }, brief: 'Maintenance staff say the manual override does nothing in the daytime. It should switch the light on at any time. The expression is grouped incorrectly.', hints: ['Turn on the override in daylight.', 'The override passes through the same AND gate as darkness.', 'Group dark AND motion first, then OR with the override.'] }),
  C({ n: 39, tier: 'mastery', kind: 'optimise', title: 'Optimise the controller', env: 'bench', vars: ['A', 'B'], output: 'lamp', expected: 'A OR B', start: { expression: 'NOT (NOT A AND NOT B)' }, limit: { maxGates: 1 }, brief: 'This circuit works but uses four gates. Rebuild it so it behaves the same with just one gate.', hints: ['Write out its truth table first.', 'Three rows give 1. Which single gate has that table?'] }),
  C({ n: 40, tier: 'mastery', kind: 'build', title: 'Independent design: smart headlights', env: 'car', vars: ['engine', 'dark', 'rain'], output: 'headlights', expected: 'engine AND (dark OR rain)', brief: 'A customer wants headlights that switch on automatically while the engine is running whenever it is dark or raining. Design, build and test it yourself.', hints: ['List the inputs and decide which must always be true.', 'Darkness or rain: either is enough.'], minutes: 15 }),
];

/** The challenges written in code. CHALLENGES can also hold database ones (see remote.ts). */
export const BUILT_IN: readonly Challenge[] = [...CHALLENGES];
/** Builds a numbered challenge (used for rows from the database). */
export const makeNumbered = C;

export const challengeById = (id: string) => CHALLENGES.find((c) => c.id === id || String(c.n) === id);

/** The next challenge in the learning order (the list is ordered by difficulty, not by number). */
export const nextChallenge = (c: Challenge) => CHALLENGES[CHALLENGES.findIndex((x) => x.id === c.id) + 1];

export const letters = (c: Challenge) => Object.fromEntries(c.vars.map((v, i) => [v, String.fromCharCode(65 + i)]));

export function varDefs(c: Challenge): EnvVar[] {
  return c.vars.map((id) => ENVIRONMENTS[c.env].vars.find((v) => v.id === id)!);
}
export const outputDef = (c: Challenge) => ENVIRONMENTS[c.env].outputs.find((o) => o.id === c.output)!;

const astCache = new Map<string, Ast>();
export function expectedAst(c: Challenge) {
  let a = astCache.get(c.expected);
  if (!a) {
    const p = parse(c.expected);
    if (!p.ok) throw new Error(`Bad challenge expression ${c.id}: ${p.error}`);
    a = p.ast;
    astCache.set(c.expected, a);
  }
  return a;
}

/** The expected expression written with letters, for given information and teacher views. */
export const expectedText = (c: Challenge, notation: 'words' | 'math' = 'words') => toText(expectedAst(c), notation, letters(c));

export function inputSpecs(c: Challenge): Record<string, InputSpec> {
  return Object.fromEntries(varDefs(c).map((v) => [v.id, { type: v.sensor, label: v.label, var: v.id }]));
}

/** Starting circuit: empty, or the faulty circuit for debugging. */
export function startCircuit(c: Challenge): Circuit {
  if (!c.start) return { nodes: [], wires: [] };
  const p = parse(c.start.expression);
  if (!p.ok) throw new Error(p.error);
  const out = outputDef(c);
  const built = toCircuit(p.ast, { inputs: inputSpecs(c), output: { type: out.type, label: out.label }, origin: { x: 40, y: 60 } });
  let circuit = built.circuit;
  // Inputs that the faulty expression leaves out are still on the bench.
  const present = new Set(variables(p.ast));
  const missing = varDefs(c).filter((v) => !present.has(v.id));
  missing.forEach((v, i) =>
    circuit.nodes.push({ id: `in_${v.id}`, type: v.sensor, x: 40, y: 60 + (present.size + i) * 80, label: v.label, props: { var: v.id } }),
  );
  if (c.start.tweak === 'disconnect-output') circuit = { ...circuit, wires: circuit.wires.filter((w) => w.to.node !== built.output) };
  if (c.start.tweak === 'temperature-below')
    circuit = { ...circuit, nodes: circuit.nodes.map((n) => (n.type === 'thermo' ? { ...n, props: { ...n.props, above: false } } : n)) };
  if (c.start.tweak === 'light-for-dark')
    circuit = { ...circuit, nodes: circuit.nodes.map((n) => (n.type === 'ldr' ? { ...n, type: 'light', label: 'Light sensor', props: { ...n.props, var: 'bright' } } : n)) };
  return circuit;
}

/** Library items for a challenge: its sensors, core gates, extras and its output. */
export function palette(c: Challenge) {
  const gates = ['and', 'or', 'not', ...(c.gates ?? [])];
  const items: { type: string; var?: string; label?: string }[] = [
    ...varDefs(c).map((v) => ({ type: v.sensor, var: v.id, label: v.label })),
    ...gates.map((type) => ({ type })),
    { type: outputDef(c).type, label: outputDef(c).label },
  ];
  // Debugging the back-to-front sensor: offer both light sensors.
  if (c.start?.tweak === 'light-for-dark') items.splice(1, 0, { type: 'light', var: 'bright', label: 'Light sensor' });
  return items;
}

export const rowKey = (vars: string[], row: Record<string, boolean>) => vars.map((v) => (row[v] ? '1' : '0')).join('');

export type DiagnosticRow = { key: string; inputs: Record<string, boolean>; expected: boolean; actual: boolean | null; correct: boolean };

/** Runs the circuit against every combination of the challenge's inputs. */
export function diagnose(c: Challenge, circuit: Circuit): { rows: DiagnosticRow[]; target?: string } {
  const exp = expectedAst(c);
  const out = outputDef(c);
  const target = outputsOf(circuit).find((n) => n.type === out.type);
  const rows = combinationsOf(c.vars).map((inputs) => {
    const expected = evalAst(exp, inputs);
    const actual = target ? !!evaluate(circuit, rowValues(c.env, inputs)).out[target.id] : null;
    return { key: rowKey(c.vars, inputs), inputs, expected, actual, correct: actual === expected };
  });
  return { rows, target: target?.id };
}

export const clauses = (c: Challenge, row: Record<string, boolean>) => {
  const words = varDefs(c).map((v) => (row[v.id] ? v.on : v.off));
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0];
};

/** "switches on" → "switch on", "stays off" → "stay off". */
export const base = (phrase: string) => {
  const [w, ...rest] = phrase.split(' ');
  const b = /(ch|sh)es$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) ? w.slice(0, -1) : w;
  return [b, ...rest].join(' ');
};

/** "Your streetlight switches on when it is daylight and movement is detected, but it should stay off." */
export function rowFeedback(c: Challenge, r: DiagnosticRow) {
  const out = outputDef(c);
  const verb = r.actual ? out.on : out.off;
  return `Your ${out.label.toLowerCase()} ${verb} when ${clauses(c, r.inputs)}, but it should ${base(r.expected ? out.on : out.off)}.`;
}

/** A light sensor and a darkness sensor measure the same thing; either may be used (with NOT). */
const SAME_QUANTITY: Record<string, string[]> = { dark: ['bright'], bright: ['dark'] };

/** Whether the circuit reads an input variable (or a sensor of the same quantity). */
function readsVar(circuit: Circuit, id: string) {
  const ids = [id, ...(SAME_QUANTITY[id] ?? [])];
  return circuit.nodes.some((n) => COMPONENTS[n.type]?.inputs.length === 0 && ids.includes(varOf(n)));
}

/** A question that makes the pupil think about the mistake, without giving the circuit away. */
const REFLECT: Record<string, string> = {
  'and-or-confusion': 'Which gate only gives 1 when both of its inputs are 1?',
  'missing-not': 'Which gate turns a 1 into a 0, so that the output reacts to something NOT happening?',
  'output-always-on': 'Which input should be able to switch it off?',
  'output-never-on': 'Is the output wired to the gate, and can every input reach it?',
  'incorrect-logic': 'Read the requirement again: which situations should make the output 1?',
};

export type ChallengeResult = MarkResult & { rows: DiagnosticRow[]; summary: string };

export function markChallenge(c: Challenge, w: ChallengeWork): ChallengeResult {
  const def = activities.get(c.id) ?? registerChallenge(c);
  if (c.kind === 'table') {
    const exp = expectedAst(c);
    const rows = combinationsOf(c.vars).map((inputs) => {
      const key = rowKey(c.vars, inputs);
      const expected = evalAst(exp, inputs);
      const a = w.answers?.[key];
      return { key, inputs, expected, actual: a ?? null, correct: a === expected };
    });
    const wrong = rows.filter((r) => !r.correct);
    const blank = rows.filter((r) => r.actual === null).length;
    const res = sumCriteria(def.criteria, {
      complete: blank ? { met: false, feedback: `${blank} row${blank === 1 ? ' is' : 's are'} still empty.`, hint: 'Click each Q cell to choose 0 or 1.' } : { met: true, feedback: 'Every row has an answer.' },
      table: !wrong.length
        ? { met: true, feedback: 'Every output is correct.' }
        : {
            met: false,
            feedback: `Check the row${wrong.length > 1 ? 's' : ''} ${wrong.map((r) => c.vars.map((v, i) => `${String.fromCharCode(65 + i)}=${r.inputs[v] ? 1 : 0}`).join(' ')).join('; ')}.`,
            hint: c.hints[0],
            misconception: c.expected.includes('AND') ? 'and-or-confusion' : 'incorrect-logic',
          },
    });
    return { ...res, rows, summary: wrong.length ? `${rows.length - wrong.length} of ${rows.length} rows correct.` : 'All rows correct.' };
  }
  if (c.kind === 'expression') {
    const p = parse(w.expression ?? '');
    const names = letters(c);
    const back = Object.fromEntries(Object.entries(names).map(([k, l]) => [l, k]));
    let ast: Ast | null = null;
    if (p.ok) {
      const rename = (a: Ast): Ast =>
        a.kind === 'var' ? { ...a, name: back[a.name.toUpperCase()] ?? a.name } : a.kind === 'not' ? { ...a, arg: rename(a.arg) } : a.kind === 'bin' ? { ...a, left: rename(a.left), right: rename(a.right) } : a;
      ast = rename(p.ast);
    }
    const unknown = ast ? variables(ast).filter((v) => !c.vars.includes(v)) : [];
    const ok = !!ast && !unknown.length && equivalent(ast, expectedAst(c), c.vars);
    const rows = combinationsOf(c.vars).map((inputs) => {
      const expected = evalAst(expectedAst(c), inputs);
      const actual = ast && !unknown.length ? evalAst(ast, inputs) : null;
      return { key: rowKey(c.vars, inputs), inputs, expected, actual, correct: actual === expected };
    });
    const res = sumCriteria(def.criteria, {
      valid: p.ok && !unknown.length
        ? { met: true, feedback: 'The expression is written correctly.' }
        : { met: false, feedback: p.ok ? `Use only the letters ${c.vars.map((_, i) => String.fromCharCode(65 + i)).join(', ')}. ${unknown.join(', ')} is not one of them.` : p.error, hint: 'Write it like: A AND (B OR C).' },
      logic: ok
        ? { met: true, feedback: 'Your expression gives the right output for every combination.' }
        : { met: false, feedback: ast ? rowFeedback(c, rows.find((r) => !r.correct) ?? rows[0]) : 'Fix the expression first.', hint: c.hints[Math.min(w.hintsUsed ?? 0, c.hints.length - 1)], misconception: 'scenario-to-expression' },
    });
    return { ...res, rows, summary: ok ? 'Equivalent to the required behaviour.' : 'Not equivalent yet.' };
  }
  if (c.kind === 'equivalence') {
    const ok = w.choice === c.answer;
    const res = sumCriteria(def.criteria, {
      choice: w.choice === undefined
        ? { met: false, feedback: 'Choose an option.' }
        : ok
          ? { met: true, feedback: 'Correct. Both have the same truth table (De Morgan’s law, enrichment).' }
          : { met: false, feedback: `${c.options![w.choice]} gives a different output on at least one row.`, hint: c.hints[0], misconception: 'de-morgan' },
    });
    return { ...res, rows: [], summary: ok ? 'Correct.' : 'Not correct yet.' };
  }

  // Circuit challenges.
  const { rows, target } = diagnose(c, w.circuit);
  const wrong = rows.filter((r) => !r.correct);
  const missing = varDefs(c).filter((v) => !readsVar(w.circuit, v.id));
  const issues = validate(w.circuit).filter((i) => i.level === 'error');
  const keys = rows.map((r) => r.key);
  const untested = keys.filter((k) => !w.tested.includes(k)).length;
  const gates = gateCount(w.circuit);
  const used = new Set(w.circuit.nodes.filter((n) => COMPONENTS[n.type]?.kind === 'gate').map((n) => n.type));
  const out = outputDef(c);
  let misconception: string | undefined;
  if (target && wrong.length) {
    const actual = rows.map((r) => r.actual);
    const asOr = rows.every((r, i) => actual[i] === c.vars.some((v) => r.inputs[v]));
    const always = actual.every(Boolean);
    const never = actual.every((x) => !x);
    misconception = always ? 'output-always-on' : never ? 'output-never-on' : asOr && c.expected.includes('AND') ? 'and-or-confusion' : c.expected.includes('NOT') && !used.has('not') ? 'missing-not' : 'incorrect-logic';
  }
  const firstWrong = wrong[0];
  const blame = firstWrong && target ? blameGate(w.circuit, target, rowValues(c.env, firstWrong.inputs) as Record<string, boolean>) : null;
  const hintLadder = [...c.hints, blame && firstWrong ? `Select row ${firstWrong.key} in the truth table: ${blame.label} outputs ${blame.value ? 1 : 0} there.` : ''].filter(Boolean);
  const checks: Parameters<typeof sumCriteria>[1] = {
    inputs:
      target && !missing.length && !issues.length
        ? { met: true, feedback: `Every required input is placed and the ${out.label.toLowerCase()} is connected.` }
        : {
            met: false,
            feedback: issues.length
              ? issues[0].message
              : !target
                ? `There is no ${out.label.toLowerCase()} in the circuit yet.`
                : `The circuit does not use: ${missing.map((m) => m.label).join(', ')}.`,
            hint: 'Drag each sensor from the library and wire it to a gate.',
            misconception: 'input-not-connected',
          },
    logic: target && !wrong.length
      ? { met: true, feedback: `The ${out.label.toLowerCase()} behaves correctly in all ${rows.length} situations.` }
      : {
          met: false,
          feedback: target ? `${rowFeedback(c, firstWrong)} ${wrong.length > 1 ? `${wrong.length} of ${rows.length} situations are wrong.` : ''} ${REFLECT[misconception ?? ''] ?? 'Review the condition that decides when it should operate.'}`.replace(/\s+/g, ' ').trim() : 'Connect the output first.',
          hint: hintLadder[Math.min(w.hintsUsed ?? 0, hintLadder.length - 1)],
          misconception,
        },
    tested: !untested
      ? { met: true, feedback: `You tested all ${rows.length} combinations.` }
      : { met: false, feedback: `${untested} of ${rows.length} combinations have not been tried in the simulation yet.`, hint: 'Use the scene controls or click each truth-table row.' },
  };
  if (c.limit) {
    const okMax = c.limit.maxGates === undefined || gates <= c.limit.maxGates;
    const okOnly = !c.limit.only || [...used].every((g) => c.limit!.only!.includes(g));
    checks.limit = okMax && okOnly
      ? { met: true, feedback: `Uses ${gates} gate${gates === 1 ? '' : 's'}.` }
      : { met: false, feedback: okMax ? `Only ${c.limit.only!.join(', ').toUpperCase()} gates are allowed.` : `Uses ${gates} gates; the target is ${c.limit.maxGates}.`, hint: 'Write out the truth table and look for a single gate with the same pattern.', misconception: 'not-simplified' };
  }
  const res = sumCriteria(def.criteria, checks);
  return { ...res, rows, summary: wrong.length ? `${rows.length - wrong.length} of ${rows.length} situations correct.` : `All ${rows.length} situations correct.` };
}

// Register every challenge so it can be used in assignments and missions.
const activities = new Map<string, ActivityDefinition<ChallengeWork>>();
const registered = new Map<string, Challenge>();
/** Registers a challenge again when the database changed it. */
export const reRegister = (c: Challenge) => registerChallenge(c, true);

/** Registers a challenge (library or generated by a lab) and returns its activity. */
export function registerChallenge(c: Challenge, replace = false) {
  const existing = activities.get(c.id);
  if (existing && (!replace || registered.get(c.id) === c)) return existing;
  registered.set(c.id, c);
  const out = outputDef(c);
  const criteria =
    c.kind === 'table'
      ? [
          { id: 'complete', label: 'Every row of the table is filled in', marks: 1, objective: c.objectives[0] },
          { id: 'table', label: 'Every output value is correct', marks: 2, objective: c.objectives[0] },
        ]
      : c.kind === 'expression'
        ? [
            { id: 'valid', label: 'The expression is written correctly', marks: 1, objective: OBJ.combine },
            { id: 'logic', label: 'The expression matches the scenario in every case', marks: 2, objective: OBJ.combine },
          ]
        : c.kind === 'equivalence'
          ? [{ id: 'choice', label: 'The equivalent circuit is identified', marks: 2, objective: OBJ.truth }]
          : [
              { id: 'inputs', label: `Every required input is used and the ${out.label.toLowerCase()} is connected`, marks: 1, objective: c.objectives[0] },
              { id: 'logic', label: `The ${out.label.toLowerCase()} behaves correctly in every combination`, marks: c.vars.length >= 3 ? 3 : 2, objective: c.objectives[1] ?? c.objectives[0] },
              { id: 'tested', label: 'Every combination was tried in the simulation', marks: 1, objective: c.objectives[2] ?? c.objectives[0] },
              ...(c.limit ? [{ id: 'limit', label: c.limit.maxGates !== undefined ? `Uses at most ${c.limit.maxGates} gate${c.limit.maxGates === 1 ? '' : 's'}` : 'Uses only the allowed gates', marks: 1, objective: OBJ.combine }] : []),
            ];
  const def = register<ChallengeWork>({
    id: c.id,
    version: 1,
    lab: 'logiccraft',
    title: c.id.startsWith('logic.c') ? `${c.n}. ${c.title}` : c.title,
    summary: c.brief,
    requirements: [c.brief, ...(c.kind === 'build' || c.kind === 'debug' || c.kind === 'optimise' ? ['Test every combination of the inputs in the simulation.'] : [])],
    objectives: c.objectives,
    allowed: palette(c).map((p) => p.label ?? COMPONENTS[p.type]?.label ?? p.type),
    criteria,
    defaultMode: c.tier === 'mastery' ? 'independent' : 'guided',
    defaultFeedback: 'full',
    initial: () => ({ circuit: startCircuit(c), tested: [], hintsUsed: 0 }),
    mark: (a) => markChallenge(c, a),
    route: c.id.startsWith('logic.c') ? `/systemscraft/logic/challenge/${c.n}` : '/systemscraft/logic',
    estimatedMinutes: c.minutes,
  });
  activities.set(c.id, def);
  return def;
}
for (const c of CHALLENGES) registerChallenge(c);

/** A challenge made by a lab (for example a Truth Table Lab construct task). */
export function makeChallenge(id: string, c: Omit<Challenge, 'id' | 'minutes' | 'objectives' | 'n'> & { minutes?: number }): Challenge {
  const ch: Challenge = { ...C({ ...c, n: 0 }), id };
  registerChallenge(ch);
  return ch;
}

export const challengeActivity = (c: Challenge) => activities.get(c.id) ?? registerChallenge(c);

/** Gates beyond GCSE that a pupil used, for an enrichment note. */
export const enrichmentUsed = (circuit: Circuit) => [...new Set(circuit.nodes.map((n) => n.type).filter((t) => ENRICHMENT.has(t)))];

/** Circuit to expression with letters, used by the studio and the Expression Lab. */
export function circuitExpression(c: Challenge | null, circuit: Circuit, outputId?: string) {
  const out = outputId ?? outputsOf(circuit)[0]?.id;
  if (!out) return null;
  const names = c ? letters(c) : undefined;
  const ast = fromCircuit(circuit, out, (n) => {
    const v = varOf(n);
    return names?.[v] ?? n.label ?? v;
  });
  return ast;
}
