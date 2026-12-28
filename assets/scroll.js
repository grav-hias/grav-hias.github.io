(function(){
  // Set to true to honour the visitor's OS "reduce motion" setting.
  var RESPECT_REDUCED_MOTION=false;
  var DUR=1100, FADE=450, EASE='cubic-bezier(.45,.05,.35,1)';
  var MAX_WAIT=15000;           // give up waiting for the network after this long
  var root=document.documentElement;
  var reduce=RESPECT_REDUCED_MOTION && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canAnimate=typeof root.animate==='function' && !reduce;
  // In-page navigation (no full reload) needs http(s); file:// falls back to normal page loads.
  var spa=canAnimate && /^https?:$/.test(location.protocol) && window.fetch && window.DOMParser && history.pushState;

  var cache={};   // url -> Promise<{html, title, h1, content}>
  var busy=false;

  /* ---------- helpers ---------- */
  function norm(u){var a=document.createElement('a');a.href=u;var p=a.pathname.replace(/\/$/,'/index.html');return a.origin+p;}
  function setFlag(){try{sessionStorage.setItem('scrollNav','1');}catch(e){} window.name='scrollNav';}
  function takeFlag(){var f=false;
    try{if(sessionStorage.getItem('scrollNav')){f=true;sessionStorage.removeItem('scrollNav');}}catch(e){}
    if(window.name==='scrollNav'){f=true;window.name='';}return f;}
  function frame(){return new Promise(function(r){requestAnimationFrame(function(){requestAnimationFrame(r);});});}
  function wait(ms){return new Promise(function(r){setTimeout(r,ms);});}
  function decode(src){var i=new Image();i.src=src;
    return (i.decode?i.decode():new Promise(function(r){i.onload=r;})).catch(function(){});}
  function windowLoaded(){return new Promise(function(r){
    if(document.readyState==='complete')r();else{addEventListener('load',r);setTimeout(r,MAX_WAIT);}});}
  function make(banner,cls){var s=document.createElement('div');s.className='scroll '+cls;
    s.innerHTML='<div class="rod"></div>';banner.appendChild(s);return s;}
  function anim(el,kf,delay,dur,easing){return el.animate(kf,{duration:dur,delay:delay||0,easing:easing||EASE,fill:'both'}).finished
    .catch(function(){});}
  // Assets the scroll itself needs: have them decoded before any animation starts.
  var assets=Promise.all([decode(new URL('lattice.svg',document.currentScript?document.currentScript.src:location.href).href)]);

  /* ---------- fetching the next page ahead of time ---------- */
  function load(url){
    url=norm(url);
    if(cache[url])return cache[url];
    cache[url]=fetch(url,{credentials:'same-origin'}).then(function(r){
      if(!r.ok)throw new Error(r.status);return r.text();
    }).then(function(html){
      var d=new DOMParser().parseFromString(html,'text/html');
      var h=d.querySelector('.banner h1'),c=d.querySelector('.content');
      if(!h||!c)throw new Error('unexpected page');
      var base=new URL(url);
      // make sure every image in the new content is downloaded and decoded before we show it
      var imgs=[].slice.call(c.querySelectorAll('img[src]')).map(function(i){return decode(new URL(i.getAttribute('src'),base).href);});
      return Promise.all(imgs).then(function(){return {title:d.title,h1:h.textContent,content:c.innerHTML};});
    });
    cache[url].catch(function(){delete cache[url];});
    return cache[url];
  }
  function prefetchAll(){
    var c=navigator.connection;if(c&&c.saveData)return;
    var urls=[].slice.call(document.querySelectorAll('nav a[data-scroll]')).map(function(a){return a.href;});
    (function next(){var u=urls.shift();if(!u)return;
      load(u).catch(function(){}).then(function(){
        (window.requestIdleCallback||function(f){setTimeout(f,200);})(next);});})();
  }

  /* ---------- reveal on arrival (used by both modes) ---------- */
  function reveal(banner,content){
    var b=banner.querySelector('.scroll.open')||make(banner,'open');
    return frame().then(function(){
      if(content){content.style.opacity='0';}
      var p=anim(b,[{transform:'translateX(0)'},{transform:'translateX(calc(100% + 40px))'}],0,DUR);
      if(content)setTimeout(function(){content.style.opacity='';anim(content,[{opacity:0},{opacity:1}],0,FADE,'ease');},DUR-300);
      return p;
    }).then(function(){b.remove();if(content)content.style.opacity='';});
  }

  /* ---------- full-reload fallback: arriving page ---------- */
  var arriving=canAnimate && !spa && takeFlag();
  if(arriving)root.classList.add('arriving');
  document.addEventListener('DOMContentLoaded',function(){
    var banner=document.querySelector('.banner'),content=document.querySelector('.content');
    if(spa){window.addEventListener('load',function(){setTimeout(prefetchAll,300);});}
    if(!arriving)return;
    if(!banner){root.classList.remove('arriving');return;}
    var b=make(banner,'open');root.classList.remove('arriving');
    if(content)content.style.opacity='0';
    // wait for everything (stylesheet, images, fonts) so the roll-up is never choppy
    Promise.all([windowLoaded(),assets]).then(function(){return reveal(banner,content);});
  });

  /* ---------- leaving / in-page navigation ---------- */
  function go(url,push){
    var banner=document.querySelector('.banner'),content=document.querySelector('.content');
    if(busy||!banner)return;
    busy=true;
    if(window.scrollY>0)window.scrollTo(0,0);
    var next=spa?load(url):null;            // start downloading immediately
    if(spa)next.catch(function(){});
    var cover;
    assets.then(function(){
      var b=make(banner,'close');
      if(content)anim(content,[{opacity:1},{opacity:0}],0,Math.min(400,DUR),'ease');
      return frame().then(function(){return anim(b,[{transform:'translateX(calc(-100% - 40px))'},{transform:'translateX(0)'}],0,DUR);})
        .then(function(){b.style.transform='translateX(0)';return b;});
    }).then(function(b){
      if(!spa){setFlag();location.href=url;return;}
      // banner is fully covered; wait (as long as needed) for the next page to be completely ready
      return Promise.race([next,wait(MAX_WAIT).then(function(){throw new Error('timeout');})]).then(function(pg){
        document.title=pg.title;
        banner.querySelector('h1').textContent=pg.h1;
        content.innerHTML=pg.content;
        document.dispatchEvent(new Event('contentswap'));
        content.getAnimations().forEach(function(a){a.cancel();});
        var key=norm(url);
        [].forEach.call(document.querySelectorAll('nav a'),function(a){a.classList.toggle('active',norm(a.href)===key);});
        if(push)history.pushState({},'',url);
        b.remove();var o=make(banner,'open');       // same pixels, rod now on the opening side
        return reveal(banner,content).then(function(){busy=false;});
      }).catch(function(){setFlag();location.href=url;});   // anything went wrong: normal page load
    });
  }

  document.addEventListener('click',function(e){
    var l=e.target.closest&&e.target.closest('a[data-scroll]');
    if(!l||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;
    if(norm(l.href)===norm(location.href))return;
    if(!canAnimate||!document.querySelector('.banner'))return;
    e.preventDefault();go(l.href,true);
  });
  // warm the cache as soon as the visitor shows intent
  ['mouseover','touchstart','focusin'].forEach(function(t){document.addEventListener(t,function(e){
    var l=spa&&e.target.closest&&e.target.closest('a[data-scroll]');if(l)load(l.href).catch(function(){});},{passive:true});});

  addEventListener('popstate',function(){if(spa)go(location.href,false);});
  addEventListener('pageshow',function(e){if(e.persisted){busy=false;root.classList.remove('arriving');
    document.querySelectorAll('.scroll').forEach(function(n){n.remove();});
    var c=document.querySelector('.content');if(c){c.getAnimations().forEach(function(x){x.cancel();});c.style.opacity='';}}});
})();
