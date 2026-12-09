import './intro.css';

const dragon = `<svg class="dragon" viewBox="0 0 420 210" role="img" aria-label="Dragon with flapping wings">
  <defs>
    <path id="dragon-wing" d="M204 108 Q167 70 122 44 Q93 29 47 20 Q78 41 81 74 Q105 63 125 91 Q150 76 181 118 L204 108Z M128 48l-3 43m35-23 21 50"/>
  </defs>
  <g class="dragon-wings"><use href="#dragon-wing"/><use href="#dragon-wing" transform="translate(420) scale(-1 1)"/></g>
  <path class="dragon-body" d="M210 70l-9-15 11 5 10-13-2 17 15 13-2 11-15 7-5 19 11 18-4 12-18-5-9 15-12-1 8-17 6-13-3-17 8-18-4-8 5-10z M216 137c12 21 19 33 7 46-10 11-30 9-38 2 20 1 28-8 26-20l-7-20 M204 129l-23-5-11 8m50-7 22-8 12 8 M223 77l3 1"/>
</svg>`;

const founders=[
  ['Magnus','m4 20 12-12m-2-4V2m6 8h2m-5-4 3-3m-9 9-3 3'],
  ['Solitaire','M12 22c-4 0-7-3-7-7 0-3 2-5 4-7 0 4 2 4 2 4 2-3 2-7 1-10 5 4 7 8 7 13 0 4-3 7-7 7Z'],
  ['Wallace','M18 18A8 8 0 1 1 11 4a7 7 0 0 0 7 14Zm1-11v4m-2-2h4'],
  ['Scorpio','m14 14 7-11-11 7m4 4-4-4m-3 0 7 7m-5-4-5 5 2 2 5-5'],
  ['Pesus','M5 12V7a2 2 0 0 1 4 0v3-5a2 2 0 0 1 4 0v5-4a2 2 0 0 1 4 0v5-2a2 2 0 0 1 4 0v5c0 3-2 4-3 5v2H8v-2l-4-4a2 2 0 0 1 1-3Z'],
  ['Mog','m13 14 7-7 1-4-4 1-7 7m-3 0 7 7m-5-5-5 5 2 2 5-5']
];
const founderList=founders.map(([name,path])=>`<li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${name}</li>`).join('');

export function showIntro(root, helmet, done) {
  const layer=document.createElement('div');
  layer.className='arrival';
  layer.innerHTML=`
    <div class="blast" aria-hidden="true"></div>
    <div class="embers" aria-hidden="true"></div>
    ${dragon}
    <h1 class="arrival-title">Dungeons <span>&amp;</span> Disasters</h1>
    <div class="arrival-prompt" hidden>
      <button class="arrival-start" type="button">
        <img src="${helmet}" alt="">
        <span>Press to start<br>Playing N Bitching</span>
      </button>
      <section class="founders" aria-labelledby="founders-heading">
        <h2 id="founders-heading">Founding Adventures</h2>
        <ul>${founderList}</ul>
      </section>
    </div>
    <svg class="arrival-arrow" viewBox="0 0 120 24" aria-hidden="true"><path d="M3 12h99M8 5l10 7-10 7M19 5l10 7-10 7" fill="none" stroke="currentColor" stroke-width="3"/><path class="arrow-tip" d="m99 5 16 7-16 7z" fill="currentColor"/></svg>
    <button class="arrival-skip" type="button">Skip intro</button>`;
  const start=layer.querySelector('.arrival-start'), skip=layer.querySelector('.arrival-skip');
  const prompt=layer.querySelector('.arrival-prompt'), arrow=layer.querySelector('.arrival-arrow');
  const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let finished=false, launchTimer, impactTimer;
  const finish=()=>{
    if(finished)return;
    finished=true;
    clearTimeout(revealTimer);clearTimeout(launchTimer);clearTimeout(impactTimer);
    layer.remove();
    void done();
  };
  for(let count=0;count<32;count++){
    const spark=document.createElement('i'), angle=count*Math.PI*2/32;
    const distance=110+(count*37)%170;
    spark.style.setProperty('--x',Math.cos(angle)*distance+'px');
    spark.style.setProperty('--y',Math.sin(angle)*distance+'px');
    spark.style.setProperty('--delay',count%5*34+'ms');
    layer.querySelector('.embers').append(spark);
  }
  root.append(layer);
  const reveal=()=>{
    if(!prompt.hidden)return;
    prompt.hidden=false;
    layer.classList.add('ready');
    start.focus();
  };
  layer.querySelector('.arrival-title').addEventListener('animationend',reveal,{once:true});
  const revealTimer=setTimeout(reveal,quiet?0:7000);
  function impact(){
    if(layer.classList.contains('impact'))return;
    clearTimeout(launchTimer);
    layer.classList.add('impact');
    impactTimer=setTimeout(finish,720);
  }
  start.onclick=()=>{
    if(quiet){finish();return;}
    const bounds=layer.getBoundingClientRect(), helm=start.querySelector('img').getBoundingClientRect();
    const x=helm.left-bounds.left+helm.width*.15, y=helm.top-bounds.top+helm.height*.49;
    arrow.style.left=x-110*115/120+'px';
    arrow.style.top=y-11+'px';
    arrow.style.setProperty('--flight-start',-x+'px');
    start.disabled=true;
    arrow.addEventListener('animationend',impact,{once:true});
    layer.classList.add('struck');
    launchTimer=setTimeout(impact,840);
  };
  skip.onclick=finish;
  layer.addEventListener('keydown',event=>{if(event.key==='Escape')finish();});
  skip.focus();
  return finish;
}
