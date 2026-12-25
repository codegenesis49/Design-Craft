// Outlines of the shapes a slide can hold, as fractions of its box. Unusual
// PowerPoint shapes are drawn as their nearest relative.
type P = [number, number];
export const isRound = (g: string) => /^(ellipse|donut|flowChartConnector|cloud|smileyFace|sun)/.test(g);
/** How round the corners are, as a share of the shorter side. */
export const cornerOf = (g: string, rad?: number) => (/round|Terminator|AlternateProcess|wedgeRound|can$/i.test(g) ? rad ?? (/Terminator/.test(g) ? 0.5 : 0.1667) : 0);
export function pointsOf(g: string): P[] | undefined {
  if (/^(diamond|flowChartDecision)/.test(g)) return [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
  if (g === 'triangle' || g === 'isosTriangle') return [[0.5, 0], [1, 1], [0, 1]];
  if (g === 'rtTriangle') return [[0, 0], [1, 1], [0, 1]];
  if (/^(parallelogram|flowChartInputOutput)/.test(g)) return [[0.2, 0], [1, 0], [0.8, 1], [0, 1]];
  if (/^(hexagon|flowChartPreparation)/.test(g)) return [[0.2, 0], [0.8, 0], [1, 0.5], [0.8, 1], [0.2, 1], [0, 0.5]];
  if (/^chevron/.test(g)) return [[0, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0, 1], [0.25, 0.5]];
  if (/^homePlate/.test(g)) return [[0, 0], [0.8, 0], [1, 0.5], [0.8, 1], [0, 1]];
  if (/^(rightArrow|notchedRightArrow|stripedRightArrow)/.test(g)) return [[0, 0.25], [0.7, 0.25], [0.7, 0], [1, 0.5], [0.7, 1], [0.7, 0.75], [0, 0.75]];
  if (g === 'leftArrow') return [[1, 0.25], [0.3, 0.25], [0.3, 0], [0, 0.5], [0.3, 1], [0.3, 0.75], [1, 0.75]];
  if (g === 'upArrow') return [[0.25, 1], [0.25, 0.3], [0, 0.3], [0.5, 0], [1, 0.3], [0.75, 0.3], [0.75, 1]];
  if (g === 'downArrow') return [[0.25, 0], [0.25, 0.7], [0, 0.7], [0.5, 1], [1, 0.7], [0.75, 0.7], [0.75, 0]];
  if (g === 'leftRightArrow') return [[0, 0.5], [0.2, 0], [0.2, 0.25], [0.8, 0.25], [0.8, 0], [1, 0.5], [0.8, 1], [0.8, 0.75], [0.2, 0.75], [0.2, 1]];
  if (/^star/.test(g)) return Array.from({ length: 10 }, (_, i): P => [0.5 + Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.2 : 0.5), 0.5 - Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.2 : 0.5)]);
  return undefined;
}
/** Shapes that are drawn as they are, rather than as a relative. */
export const exact = (g: string) => /^(rect|roundRect|ellipse|line|straightConnector1|bentConnector3|diamond|triangle|rtTriangle|parallelogram|hexagon|chevron|homePlate|rightArrow|leftArrow|upArrow|downArrow|leftRightArrow|star5|flowChart(Process|Decision|Terminator|InputOutput|Connector|AlternateProcess|Preparation))$/.test(g);
