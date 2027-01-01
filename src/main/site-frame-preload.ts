import {ipcRenderer} from 'electron';

window.addEventListener('DOMContentLoaded',()=>{
  const button=(action:string)=>document.querySelector<HTMLButtonElement>('[data-action="'+action+'"]')!;
  document.querySelectorAll<HTMLButtonElement>('button').forEach(el=>{
    el.onclick=()=>ipcRenderer.send('site-control',el.dataset.action);
  });
  ipcRenderer.on('site-state',(_,data)=>{
    const {theme,site,host,pinned,maximized,back,failed}=data;
    for(const key of ['ink','surface','accent','line']){
      if(theme[key])document.documentElement.style.setProperty('--'+key,theme[key]);
    }
    document.querySelector('img')!.src='./assets/sites/'+site.logo;
    document.querySelector('strong')!.textContent=site.name;
    const domain=document.querySelector('small')!;
    domain.title=domain.textContent=host;
    button('pin').setAttribute('aria-pressed',String(pinned));
    button('pin').title=pinned?'取消置顶':'置顶';
    button('max').title=maximized?'还原':'最大化';
    button('back').disabled=!back;
    document.querySelector('#hint b')!.textContent=failed?'暂时无法加载网页':'正在加载网页…';
    document.querySelector('#hint span')!.textContent=failed?'请点击上方刷新重试，或在综合页选择浏览器打开。':'';
  });
});
