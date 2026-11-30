import {matches} from './model.mjs?v=07cbe47b98a3';

// Each facet shows its result count with the other active filters applied.
export function facetCount(theaters,filters,key,value,day) {
  const candidate={...filters,[key]:value};
  return theaters.reduce((count,t)=>count+Number(matches(t,candidate,day)),0);
}
