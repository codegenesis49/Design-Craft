import type { Item } from '../../../src/examprep/types';
import { compareTools, flowcharts, mindMaps, visualisations, wireframes } from './design-tools';
import { hci, testing } from './hci-testing';

export const questions: Item[] = [...mindMaps, ...flowcharts, ...visualisations, ...wireframes, ...compareTools, ...hci, ...testing];
