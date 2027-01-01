(() => {
  // La piste vidéo et sa musique restent synchronisées par le navigateur.
  const film = document.querySelector('video[src="/videos/fanny-evolution-2027.mp4"]');
  if (!film) return;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  if (!ctx) return;
  const n = 720, m = 720, centre = n/2;
  canvas.width = canvas.height = n;
  canvas.style.cssText = 'display:block;width:100%;height:auto;cursor:pointer;margin:auto';
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',film.getAttribute('aria-label') || 'Évolution du logo Fanny');
  const angle = new Float32Array(n*n), rayon = new Float32Array(n*n);
  const contour = new Uint16Array(m), lisse = new Uint16Array(m);
  for(let i=0;i<n*n;i++){
    const x=i%n-centre,y=Math.floor(i/n)-centre;
    angle[i]=(Math.atan2(y,x)*m/(2*Math.PI)+m)%m;
    rayon[i]=Math.sqrt(x*x+y*y);
  }
  // Analyser le contour de chaque image, y compris les mèches sombres.
  function detourer(d){
    for(let j=0;j<m;j++){
      const a=j*2*Math.PI/m,dx=Math.cos(a),dy=Math.sin(a);
      let r=334, suite=0, rouge=0;
      for(;r>163;r--){
        const q=4*(Math.round(centre+dy*r)*n+Math.round(centre+dx*r));
        const l=16+.257*d[q]+.504*d[q+1]+.098*d[q+2];
        rouge=128+.439*d[q]-.368*d[q+1]-.071*d[q+2];
        const cheveux=dy<-.78 && (l<25||(l>54&&l<76&&rouge<144));
        suite=rouge>175||cheveux?suite+1:0;
        if(suite>=3)break;
      }
      contour[j]=r+(dy<-.78&&rouge<155?3:8);
    }
    const voisins=new Uint16Array(15);
    for(let j=0;j<m;j++){
      for(let k=0;k<15;k++)voisins[k]=contour[(j+m+k-7)%m];
      lisse[j]=voisins.sort()[7];
    }
    for(let j=0;j<m;j++)contour[j]=Math.round((lisse[(j+m-1)%m]+2*lisse[j]+lisse[(j+1)%m])/4);
    // Lisser la courbe, sans diffuser les couleurs sur le fond.
    const courbe=new Float32Array(m);
    for(let j=0;j<m;j++){
      for(let k=-10;k<=10;k++)courbe[j]+=(11-Math.abs(k))*contour[(j+k+m)%m]/121;
    }
    // Garder les éclats et les arcs rouges semi-transparents hors du médaillon.
    for(let i=0;i<n*n;i++){
      const j=Math.floor(angle[i])%m, fraction=angle[i]%1;
      const delta=courbe[j]*(1-fraction)+courbe[(j+1)%m]*fraction-rayon[i];
      const cheveux=Math.min(1,Math.max(0,(71-Math.abs(j-540))/10));
      if(delta>=1.5)continue;
      const q=4*i,a=Math.min(1,Math.max(0,.5+delta+cheveux*2.13));
      const l=16+.257*d[q]+.504*d[q+1]+.098*d[q+2];
      const v=.439*d[q]-.368*d[q+1]-.071*d[q+2];
      const b=Math.min(1,Math.max(0,(v-9)/50,(l-51)/105))*(1-a)*Math.max(0,Math.min(1,(-delta-3.33)/2.67));
      // Restaurer le filet noir du dessin au sommet des cheveux.
      const trait=cheveux*Math.max(0,Math.min(1,1-delta/.74));
      for(let k=0;k<3;k++)d[q+k]=d[q+k]*(1-trait)+6*trait;
      const alpha=a+b;
      d[q+3]=255*alpha;
      if(!alpha)continue;
      d[q]=(d[q]*a+246*b)/alpha;
      d[q+1]=(d[q+1]*a+29*b)/alpha;
      d[q+2]=(d[q+2]*a+53*b)/alpha;
    }
  }
  const bloc=document.createElement('div'), barre=document.createElement('div');
  bloc.style.cssText='max-width:540px;margin:1.5rem auto;position:relative';
  barre.style.cssText='display:flex;align-items:center;gap:12px;justify-content:center;flex-wrap:wrap';
  const bouton=document.createElement('button'),son=document.createElement('button');
  const curseur=document.createElement('input');
  curseur.type='range';curseur.min='0';curseur.step='0.01';curseur.value='0';
  curseur.style.cssText='width:36%;accent-color:var(--accent,#e2041b)';
  curseur.setAttribute('aria-label','Position de lecture');
  bouton.type=son.type='button';bouton.className=son.className='button';
  bouton.textContent='▶ Lire';son.textContent='Couper le son';
  barre.append(bouton,curseur,son);bloc.append(canvas,barre);
  const style=film.style.cssText;
  let actif=false,attente=false,echec=false;
  function afficher(){
    if(echec||film.readyState<2)return;
    try{
      ctx.drawImage(film,0,0,n,n);
      const image=ctx.getImageData(0,0,n,n);
      detourer(image.data);ctx.putImageData(image,0,0);
      if(!actif){
        actif=true;film.after(bloc);film.controls=false;
        film.style.cssText='position:absolute;width:1px;height:1px;opacity:0;pointer-events:none';
      }
      curseur.max=String(film.duration);curseur.value=String(film.currentTime);
    }catch{
      // Rétablir le lecteur natif si le navigateur interdit le traitement.
      echec=true;bloc.remove();film.style.cssText=style;film.controls=true;
    }
  }
  function suite(){
    if(attente||film.paused||film.ended||echec)return;
    attente=true;
    const suivant=()=>{attente=false;afficher();suite()};
    if(film.requestVideoFrameCallback)film.requestVideoFrameCallback(suivant);
    else requestAnimationFrame(suivant);
  }
  bouton.onclick=canvas.onclick=()=>film.paused?film.play().catch(()=>{bouton.textContent='▶ Réessayer'}):film.pause();
  son.onclick=()=>{film.muted=!film.muted;son.textContent=film.muted?'Activer le son':'Couper le son'};
  curseur.oninput=()=>{film.currentTime=Number(curseur.value)};
  film.addEventListener('playing',()=>{bouton.textContent='Ⅱ Pause';suite()});
  film.addEventListener('pause',()=>{bouton.textContent='▶ Lire';afficher()});
  film.addEventListener('ended',()=>{bouton.textContent='↻ Revoir';afficher()});
  for(const evt of ['loadeddata','seeked','canplay'])film.addEventListener(evt,afficher);
  film.preload='auto';afficher();
})();
