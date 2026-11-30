import {matches} from './model.mjs?v=fde3ff7986f9';

// Each facet shows its result count with the other active filters applied.
export function facetCount(theaters,filters,key,value,day) {
  const candidate={...filters,[key]:value};
  return theaters.reduce((count,t)=>count+Number(matches(t,candidate,day)),0);
}
