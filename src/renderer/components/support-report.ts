import {api,selected,state} from '../ui';

export async function copySupportReport():Promise<string>{
 const item=selected();
 const lines=['筑梦启动器 · 问题排查报告','请补充：发生了什么？期望结果是什么？如何重现？',''];
 const collect=async(title:string,job:()=>Promise<string>)=>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return `【${title}】\n${await Promise.race([job(),new Promise<string>((_,reject)=>{timer=setTimeout(()=>reject(new Error('采集超过 15 秒，已跳过此项')),15000);})])}`;}
  catch(error){return `【${title}】\n采集未完成：${error instanceof Error?error.message:String(error)}`;}
  finally{clearTimeout(timer);}
 };
 const jobs=[collect('启动器与系统',()=>api('app.supportEnvironment',undefined))];
 jobs.push(collect('下载与任务',async()=>{
  const tasks=await api('tasks.list',undefined);
  return [`下载源 ${state.settings.downloadSource} · 并发 ${state.settings.downloadConcurrency}`,...tasks.filter(t=>t.status==='failed'||t.status==='running'||t.status==='queued').slice(-12).map(t=>`${t.label} · ${t.status} · ${Math.round(t.progress*100)}%${t.error?` · ${t.error}`:''}`)].join('\n');
 }));
 if(item){
  jobs.push(collect('当前游戏',async()=>[`名称 ${item.name}`,`Minecraft ${item.minecraft}`,`加载器 ${item.loader?`${item.loader.kind} ${item.loader.version}`:'原版'}`,`实例内存设置 ${item.memoryMb} MB`,`Java 模式 ${item.javaMode??'auto'} · ${item.javaPath?'实例手动指定':state.settings.javaPath?'全局手动指定':'自动选择'}`,`全局自动下载 Java ${state.settings.autoDownloadJava?'开启':'关闭'}`,`Mod 文件数 ${(await api('mods.preview',item.id)).length}`].join('\n')));
  jobs.push(collect('Java 检查',async()=>{
   const plan=await api('java.plan',{instanceId:item.id});
   return [`选择结果 ${plan.selected?`Java ${plan.selected.version} · ${plan.selected.arch}`:'没有可用 Java'}`,`选择方式 ${plan.mode}`,`自动下载 ${plan.autoDownload?'开启':'关闭'}`,`判定 ${plan.reason}`,...(plan.error?[`问题 ${plan.error}`]:[]),`检测到的 Java（${plan.detected.length} 个）`,...plan.detected.map(j=>`  Java ${j.version} · ${j.arch} · ${j.image??'未知发行类型'}`)].join('\n');
  }));
  jobs.push(collect('日志分析与建议',async()=>{
   const {report}=await api('diagnostics.collect',item.id);
   return [`读取日志 ${report.files.length} 份`,...report.findings.flatMap(f=>[`\n发现：${f.title}`,`建议：${f.suggestion}`,`证据：${f.evidence}`]),...(!report.findings.length?['未匹配到已知错误特征；这不表示运行正常。请提供复现步骤并检查下方启动日志。']:[]),...(report.omitted.length?[`未采集项：${report.omitted.join('；')}`]:[])].join('\n');
  }));
  jobs.push(collect('最近启动日志（本次启动器会话，最多 100 条）',async()=>{
   const logs=await api('launch.logs',item.id);
   return logs.length?logs.slice(-100).map(log=>`${new Date(log.time).toISOString()} ${log.type==='exit'?`退出码 ${log.code??'未知'} · 信号 ${log.signal??'无'}`:log.text??log.type}`).join('\n'):'本次启动器会话未记录此游戏启动，不能据此判断启动是否正常。';
  }));
 }else lines.push('尚未选择游戏，仅收集启动器与系统环境。');
 lines.push(...await Promise.all(jobs),'','【后续排查】','请先按“日志分析与建议”处理；若仍无法解决，提交此报告并补充复现步骤和截图。','此报告不会自动修复游戏。已处理常见账号、令牌和本地路径，分享前请检查内容。');
 return api('app.copySupportReport',lines.join('\n\n').slice(0,145000));
}
