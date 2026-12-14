import {buildCanonicalChart as buildV3,validateAgainstChart,type CanonicalChart,type Difficulty} from './validator-v3.ts';
import {buildCanonicalChart as buildV4} from './validator-v4.ts';
import {buildCanonicalChart as buildV5} from './validator-v5.ts';
import {buildCanonicalChart as buildV6} from './validator-v6.ts';

export type ChartVersion=3|4|5|6;
export const normalizeChartVersion=(value:unknown):ChartVersion=>Number(value)===6?6:Number(value)===5?5:Number(value)===4?4:3;
export const buildCanonicalChart=(songId:string,difficulty:Difficulty,onsetSource?:string,chartVersion:ChartVersion=3):CanonicalChart=>chartVersion===6?buildV6(songId,difficulty):chartVersion===5?buildV5(songId,difficulty,onsetSource):chartVersion===4?buildV4(songId,difficulty,onsetSource):buildV3(songId,difficulty,onsetSource);
export {validateAgainstChart};
export type {CanonicalChart,Difficulty};
