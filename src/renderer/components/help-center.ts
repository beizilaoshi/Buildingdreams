import {HELP_ARTICLES,searchHelp} from '../../shared/help';
import {e,button,input,api,notify,go,heading} from '../ui';
import {copySupportReport} from './support-report';
export function showHelp():void{go('help');}
export function helpCenter():HTMLElement{
 const body=e('div','help-page');
 const header=e('header','help-header');header.append(button('← 关于',()=>go('about'),'quiet'),heading('帮助与支持','从安装游戏到排查问题，在这里找到答案。'));
 const search=input('','搜索帮助，例如 Java、崩溃、整合包');search.type='search';search.setAttribute('aria-label','搜索帮助');
 const categories=e('nav','help-categories');categories.setAttribute('aria-label','帮助分类');let category='全部';
 const results=e('div','help-results'),detail=e('article','glass help-article');detail.hidden=true;
 const counter=e('p','muted help-count');
 const render=()=>{
  detail.hidden=true;results.hidden=false;results.replaceChildren();
  const found=searchHelp(search.value,category);counter.textContent=`${found.length} 篇帮助`;
  for(const tab of Array.from(categories.querySelectorAll<HTMLButtonElement>('button'))){const active=tab.dataset.category===category;tab.classList.toggle('active',active);tab.setAttribute('aria-pressed',String(active));}
  if(!found.length)results.append(e('p','help-empty muted','没有找到相关帮助，试试“Java”“登录”或“整合包”。'));
  for(const article of found){
   const card=button('',()=>{
    results.hidden=true;detail.hidden=false;counter.textContent=article.category;
    const tags=e('div','help-tags');for(const tag of article.tags)tags.append(e('span','',tag));
    const paragraphs=e('div','help-article-body');for(const paragraph of article.paragraphs)paragraphs.append(e('p','',paragraph));
    detail.replaceChildren(button('← 返回帮助列表',render,'quiet'),e('span','help-category-label',article.category),e('h2','',article.title),tags,paragraphs);
    detail.scrollIntoView({block:'nearest'});
   },'glass help-result');
   card.append(e('span','help-category-label',article.category),e('h2','',article.title),e('p','muted',article.paragraphs[0]),e('span','help-result-link','阅读帮助 →'));results.append(card);
  }
 };
 for(const name of ['全部',...new Set(HELP_ARTICLES.map(a=>a.category))]){const tab=button(name,()=>{category=name;render();},'quiet');tab.dataset.category=name;categories.append(tab);}
 search.oninput=render;
 const toolbar=e('section','help-toolbar');toolbar.append(search,categories,counter);
 const support=e('section','glass help-support'),supportText=e('div','help-support-text'),actions=e('div','help-support-actions');
 supportText.append(e('h2','','仍然需要帮助？'),e('p','muted','生成包含系统、当前游戏、Java 检查、启动日志与排查建议的报告，复制后可提交问题。'));
 const reportPreview=document.createElement('details');reportPreview.className='help-report-preview';reportPreview.hidden=true;
 const reportText=e('pre','help-report-text');reportPreview.append(e('summary','','查看已复制的排查报告'),reportText);
 const generate=button('生成并复制排查报告',async()=>{
  generate.disabled=true;generate.textContent='正在采集与分析…';
  try{reportText.textContent=await copySupportReport();reportPreview.hidden=false;reportPreview.open=true;notify('排查报告已复制，可在页面下方检查内容',{kind:'success'});}
  finally{generate.disabled=false;generate.textContent='重新生成并复制报告';}
 },'quiet');
 actions.append(generate,button('提交问题 ↗',()=>api('app.openFeedback',undefined),'primary'));
 support.append(supportText,actions);body.append(header,toolbar,results,detail,support,reportPreview);render();return body;
}
