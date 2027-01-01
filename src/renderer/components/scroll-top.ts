import arrow from 'lucide-static/icons/arrow-up-to-line.svg?raw';
import {button} from '../ui';

export function installScrollTop(main:HTMLElement){
  const top=button('',()=>{
    const reduced=document.documentElement.dataset.motion==='reduced'||matchMedia('(prefers-reduced-motion: reduce)').matches;
    main.scrollTo({top:0,behavior:reduced?'instant':'smooth'});
    main.focus({preventScroll:true});
  },'page-scroll-top');
  main.tabIndex=-1;
  top.title='回到顶部';
  top.setAttribute('aria-label',top.title);
  top.innerHTML=arrow;
  top.hidden=true;
  main.after(top);
  function update(){
    top.hidden=main.scrollTop<Math.min(260,main.clientHeight*.45);
  }
  main.addEventListener('scroll',update,{passive:true});
  new ResizeObserver(update).observe(main);
  return update;
}
