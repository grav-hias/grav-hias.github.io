/* Research page: panels cross-fade as the visitor scrolls. Works on first load and after
   the in-page scroll transition swaps the page content (scroll.js fires "contentswap"). */
(function(){
  // Set to true to honour the visitor's OS "reduce motion" setting (panels then stack with no fade).
  var RESPECT_REDUCED_MOTION=false;
  var off=null;
  function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
  function init(){
    if(off){off();off=null;}
    var track=document.getElementById('research');
    if(!track)return;
    var stage=document.getElementById('rstage'),cue=document.getElementById('rcue'),
        dotsBox=document.getElementById('rdots'),
        panels=[].slice.call(track.querySelectorAll('.panel')),
        dots=[].slice.call(dotsBox.querySelectorAll('button')),
        N=panels.length,ticking=false,near=0;
    if(RESPECT_REDUCED_MOTION && matchMedia('(prefers-reduced-motion: reduce)').matches){
      track.classList.add('flat');cue.style.display='none';dotsBox.style.display='none';return;}
    function span(){return Math.max(1,track.offsetHeight-stage.offsetHeight);}
    function top(){return track.getBoundingClientRect().top+window.scrollY;}
    function update(){
      ticking=false;
      var p=clamp((window.scrollY-top())/span(),0,1)*(N-1);near=Math.round(p);
      panels.forEach(function(el,i){
        var d=p-i,o=clamp(1.35-2.4*Math.abs(d),0,1);
        el.style.opacity=o;
        el.style.transform='translate3d(0,'+(-d*36).toFixed(1)+'px,0)';
        el.classList.toggle('active',i===near);
      });
      dots.forEach(function(b,i){b.classList.toggle('on',i===near);});
      var last=near===N-1;
      cue.classList.toggle('up',last);
      cue.firstChild.textContent=last?'Back to top':'Scroll for more';
      var r=track.getBoundingClientRect(),show=r.top<innerHeight&&r.bottom>innerHeight*0.9;
      cue.classList.toggle('hide',!show);dotsBox.classList.toggle('hide',!(r.top<innerHeight*0.5&&r.bottom>innerHeight*0.5));
    }
    function req(){if(!ticking){ticking=true;requestAnimationFrame(update);}}
    function go(i){scrollTo({top:top()+span()*i/(N-1),behavior:'smooth'});}
    function cueClick(){if(near===N-1)scrollTo({top:0,behavior:'smooth'});else go(near+1);}
    var dh=dots.map(function(b,i){var f=function(){go(i);};b.addEventListener('click',f);return f;});
    addEventListener('scroll',req,{passive:true});addEventListener('resize',req);
    cue.addEventListener('click',cueClick);
    update();
    off=function(){removeEventListener('scroll',req);removeEventListener('resize',req);};
  }
  document.addEventListener('contentswap',init);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
