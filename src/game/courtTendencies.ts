import type { Player } from '../types/basketball';
export const tendencyLabels={structure:'Plan commitment',creativity:'Improvisation',teamFirst:'Team-first decisions'} as const;
export type TendencyKey=keyof typeof tendencyLabels;
export type CourtTendencies=Record<TendencyKey,number>;
// Stable independent tendencies, not skill ratings. No age, overall or nationality bias.
function value(id:string,salt:string){let h=2166136261;for(const c of salt+':'+id)h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;return 25+((h>>>0)%71);}
export function courtTendencies(player:Pick<Player,'id'>):CourtTendencies{
 return {structure:value(player.id,'structure'),creativity:value(player.id,'creativity'),teamFirst:value(player.id,'teamwork')};
}
/** High commitment favours the initial script; creative players see more value in improvising,
 * but IQ and the actual defensive read still govern whether that choice pays off. */
export function tendencyChoiceWeight(t:CourtTendencies|undefined,first:boolean,improvised:boolean,selfShot:boolean){
 if(!t)return 1;
 const structure=first?1+(t.structure-55)*.009:improvised?1+(55-t.structure)*.008:1;
 const creative=improvised?1+(t.creativity-55)*.012:1;
 const team=selfShot?1+(55-t.teamFirst)*.012:1+(t.teamFirst-55)*.008;
 return structure*creative*team;
}
