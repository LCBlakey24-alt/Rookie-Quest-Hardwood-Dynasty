import { facilities, facilityKeys, type Arena } from '../game/arenaOperations';

export function ArenaInterior({ levels }: { levels: Arena['levels'] }) {
  return <details className="arena-interior"><summary>Inside the arena</summary>
    <div>{facilityKeys.map(key => {
      const tier = levels[key];
      return <figure key={key}>
        <img src={import.meta.env.BASE_URL+'art/arena-interior/'+key+'-'+tier+'.webp'} loading="lazy" alt=""/>
        <figcaption><small>{facilities[key].name} · LV {tier}</small><strong>{facilities[key].tiers[tier-1]}</strong></figcaption>
      </figure>;
    })}</div></details>;
}
