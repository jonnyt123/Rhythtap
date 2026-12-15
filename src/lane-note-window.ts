type TimedNote = { id: number; time: number };

function lowerBound<T extends TimedNote>(notes: readonly T[], time: number): number {
  let low = 0, high = notes.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (notes[middle].time < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

// Preserve chronological judgement and inclusive timing boundaries. Stop
// after the first eligible note instead of allocating a candidate array.
export function firstEligibleNote<T extends TimedNote>(
  notes: readonly T[], hitTime: number, windowMs: number, judged: ReadonlySet<number>,
): T | undefined {
  const end = hitTime + windowMs;
  for (let i = lowerBound(notes, hitTime - windowMs); i < notes.length; i++) {
    const note = notes[i];
    if (note.time > end) break;
    if (!judged.has(note.id)) return note;
  }
  return undefined;
}

// The rolling window tracks note heads. A held note must remain mounted at
// its receptor after its head has left that window, until release/completion.
export function visibleLaneNotes<T extends TimedNote>(
  notes: readonly T[], start: number, end: number, active?: T,
): T[] {
  const visible = notes.slice(lowerBound(notes, start), lowerBound(notes, end));
  if (!active) return visible;
  if (active.time < start) visible.unshift(active);
  else if (active.time >= end) visible.push(active);
  else if (!visible.some(note => note.id === active.id)) visible.push(active);
  return visible;
}

// V6 has tap-only notes and strictly increasing IDs/times. Prefer the closest eligible
// note, preserving the earlier note on equal distances and all inclusive boundaries.
export function nearestEligibleNote<T extends TimedNote>(notes:readonly T[],time:number,windowMs:number,judged:ReadonlySet<number>):T|undefined{
 let best:T|undefined, distance=Infinity;
 for(let i=lowerBound(notes,time-windowMs);i<notes.length;i++){
  const note=notes[i];if(note.time>time+windowMs)break;
  if(judged.has(note.id))continue;const delta=Math.abs(note.time-time);
  if(delta<distance){best=note;distance=delta}
 }
 return best;
}
