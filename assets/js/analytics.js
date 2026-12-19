/* Only load the verified GA4 stream after permission. Never forward form fields. */
(function () {
  'use strict';
  const key = 'ra-analytics-v1';
  let consent = null;
  try { consent = localStorage.getItem(key); } catch (_) {}
  let active = false;
  const layer = window.dataLayer = window.dataLayer || [];
  window.gtag=gtag;
  function gtag(){ layer.push(arguments); }
  function start(){
    if (active) return;
    active = true;
    gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    gtag('set',{page_location:location.origin+location.pathname,allow_google_signals:false,allow_ad_personalization_signals:false});
    gtag('js',new Date());
    gtag('config','G-9KBJG48FGD',{send_page_view:true});
    const s=document.createElement('script');
    s.async=true;
    s.src='https://www.googletagmanager.com/gtag/js?id=G-9KBJG48FGD';
    document.head.appendChild(s);
  }
  const panel=document.createElement('aside');
  panel.id='ra-choice';
  const fa=document.documentElement.dir==='rtl';
  panel.setAttribute('aria-label',fa?'انتخاب تحلیل بازدید':'Analytics preferences');
  panel.innerHTML=fa?'<p>برای بررسی بازدید صفحات و کلیک‌های تماس، اجازه استفاده از کوکی‌های گوگل آنالیتیکس را می‌دهید؟</p><button>قبول</button> <button>رد</button>':'<p>Allow Google Analytics cookies to measure page visits and contact clicks? You can change this in the footer. <a href="/#privacy">Privacy notice</a></p><button>Allow analytics</button> <button>Decline</button>';
  panel.hidden=consent==='yes'||consent==='no';
  document.body.appendChild(panel);
  const settings=document.createElement('button');
  settings.textContent=fa?'تنظیمات تحلیل بازدید':'Analytics settings';
  settings.id='ra-settings';
  document.querySelector('footer .wrap').appendChild(settings);
  settings.onclick=function(){panel.hidden=false;panel.querySelector('button').focus()};
  panel.querySelectorAll('button').forEach(function(button,i){
    button.onclick=function(){
      consent=i?'no':'yes';
      try {localStorage.setItem(key,consent)} catch (_) {}
      panel.hidden=true;
      if(!i) start();
      else if(active){
        active=false;
        gtag('consent','update',{analytics_storage:'denied'});
        location.reload();
      }
    };
  });
  if(consent==='yes') start();
  const channels=['phone','email','whatsapp','quote','meeting','chat','directory','booking_link','quote_link'];
  const events=['contact_click','generate_lead','email_draft','form_error','form_intent'];
  window.raTrack=function(name,channel){
    if(!active||!channels.includes(channel)||!events.includes(name))return;
    let source=location.pathname;
    if(['generate_lead','form_error','email_draft'].includes(name)){
      try {
        const [path,time]=JSON.parse(sessionStorage.getItem('ra-landing')||'[]');
        if(Date.now()-time<1800000 && /^[/a-z0-9-]+$/.test(path))source=path;
      } catch (_) {}
    }
    gtag('event',name,{contact_method:channel,source_path:source});
  };
  document.addEventListener('click',function(e){
    const a=e.target.closest('a[href]');
    if(!a)return;
    if(a.protocol==='tel:')window.raTrack('contact_click','phone');
    else if(a.protocol==='mailto:')window.raTrack('contact_click','email');
    else if(['wa.me','api.whatsapp.com'].includes(a.hostname))window.raTrack('contact_click','whatsapp');
    else if(a.origin===location.origin&&['#book','#contact'].includes(a.hash)){
      window.raTrack('form_intent',a.hash==='#book'?'booking_link':'quote_link');
      if(active)try {sessionStorage.setItem('ra-landing',JSON.stringify([location.pathname,Date.now()]))}catch(_){}
    }
    if(a.hash==='#privacy'&&document.getElementById('privacy'))document.getElementById('privacy').open=true;
  });
  if(location.hash==='#privacy'&&document.getElementById('privacy'))document.getElementById('privacy').open=true;
})();
