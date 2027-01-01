import {api,button,e,notify,selected,state} from '../ui';
import {feedback,failureAdvice} from './toast';
import {diagnosticsPanel} from './diagnostics';

export function errorReports(){
  const node=document.createElement('details');
  node.className='about-updates error-reports';
  const summary=e('summary','about-update-summary');
  summary.append(e('strong','','错误分析报告'),e('span','muted','启动器错误与游戏日志'),e('span','about-expand','⌄'));
  const body=e('div','stack'),list=e('div','stack'),game=e('div','stack');
  body.style.cssText='padding:0 22px 22px;overflow-wrap:anywhere';
  const picker=document.createElement('select');
  picker.setAttribute('aria-label','选择诊断实例');
  for(const item of state.instances)picker.add(new Option(item.name,item.id));
  picker.value=selected()?.id??'';
  picker.hidden=!picker.options.length;
  const actions=e('div','row wrap');
  function renderErrors(){
    const errors=feedback.records.filter(x=>x.kind==='error');
    list.replaceChildren();
    if(!errors.length)list.append(e('p','muted','本次运行的最近通知中没有启动器错误。'));
    const lines:string[]=[];
    for(const error of errors){
      const entry=document.createElement('details');
      const title=new Date(error.at).toLocaleTimeString()+' · '+error.title;
      const advice=failureAdvice(error.message);
      entry.className='settings-advanced';
      entry.append(e('summary','',title),e('pre','logs',error.message),e('p','',advice));
      list.append(entry);
      lines.push(title,error.message,advice,'');
    }
    if(errors.length)list.append(button('复制启动器错误摘要',async()=>{
      await api('app.copySupportReport',lines.join('\n'));
      notify('已复制脱敏摘要，分享前请检查内容。');
    },'quiet'));
  }
  function analyze(){
    const {body,refresh}=diagnosticsPanel(picker.value);
    game.replaceChildren(body);
    void refresh().catch(()=>body.append(e('p','error','无法读取实例日志，请检查游戏目录或导入日志。')));
  }
  picker.onchange=analyze;
  actions.append(e('strong','','启动器 · 本次运行'),button('刷新记录',renderErrors,'quiet'));
  body.append(actions,list,e('strong','','游戏日志分析'),picker,game);
  node.append(summary,body);
  node.ontoggle=()=>{if(node.open){renderErrors();if(!game.childElementCount)analyze();}};
  return node;
}
