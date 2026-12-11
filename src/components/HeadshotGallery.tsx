import { originalHeadshots } from '../game/careerPortraits';

export function HeadshotGallery({ face, choose }: { face: number; choose: (face: number) => void }) {
  return <fieldset className="solo-faces"><legend>Choose your headshot</legend>
    {Array.from({ length: originalHeadshots }, (_, index) =>
      <button type="button" key={index} aria-label={'Headshot '+(index+1)} aria-pressed={face === index} onClick={() => choose(index)}>
        <img src={import.meta.env.BASE_URL+'art/portraits/rookies/compact/'+(index+1)+'.webp'} alt=""/>
      </button>)}
  </fieldset>;
}
