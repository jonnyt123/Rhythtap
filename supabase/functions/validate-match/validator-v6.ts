import {makeFireFlamesChart} from '../_shared/fire-flames-chart-v6.ts';
import type {CanonicalChart,Difficulty} from './validator.ts';
export function buildCanonicalChart(songId:string,difficulty:Difficulty):CanonicalChart{
 if(songId!=='through-fire-flames')throw new Error('Chart version 6 is only available for Through the Fire and Flames');
 const notes=makeFireFlamesChart(difficulty);
 if(!notes.length)throw new Error('Authoritative chart is empty');
 return{songId,difficulty,notes,endMs:notes.at(-1)!.time+2200};
}
